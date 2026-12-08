// Derby Senja v3 — screenshot tool (Node 22 stdlib only).
// Serves game/ on a scratch port, drives the Playwright headless Chromium
// binary via CDP + the built-in WebSocket, and captures the 4 shots from
// shots.json as 1280x720 JPEGs (<=256 KiB each) into screenshots/.
// Usage: node tools-shots.mjs
// Exit 1 unless 4/4 shots are ready with 0 page/console errors.

import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const outDir = join(root, 'screenshots');
mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

function serve() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent((req.url || '/').split('?')[0]);
      const file = join(root, 'game', path === '/' ? 'index.html' : path);
      if (!file.startsWith(join(root, 'game')) || !existsSync(file)) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (e) { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('CDP endpoint never came up: ' + url);
}

function findChrome() {
  const base = process.env.HOME + '/.cache/ms-playwright';
  const cands = [
    base + '/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
    base + '/chromium-1255/chrome-linux64/chrome',
    base + '/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',
    base + '/chromium-1248/chrome-linux64/chrome',
  ];
  for (const c of cands) if (existsSync(c)) return c;
  throw new Error('no headless Chromium binary found under ' + base);
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    };
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  close() { try { this.ws.close(); } catch (e) { /* ignore */ } }
}

async function captureShot(cdp, port, shot) {
  const url = 'http://127.0.0.1:' + port + '/index.html?shot=' + shot.n;
  const before = cdp.events.length;
  await cdp.send('Page.navigate', { url });
  // Wait for window.__shotReady.
  let ready = false;
  for (let i = 0; i < 150; i++) {
    await sleep(100);
    const r = await cdp.send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    if (r && r.result && r.result.value === true) { ready = true; break; }
  }
  if (!ready) throw new Error('shot ' + shot.n + ' never became ready');
  // Give the canvas one more paint, then screenshot.
  await sleep(250);
  let quality = 88;
  let buf = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const shot2 = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width: 1280, height: 720, scale: 1 } });
    buf = Buffer.from(shot2.data, 'base64');
    if (buf.length <= 262144) break;
    quality -= 12;
  }
  const newEvents = cdp.events.slice(before);
  const errors = newEvents.filter((e) =>
    (e.method === 'Runtime.exceptionThrown') ||
    (e.method === 'Runtime.consoleAPICalled' && e.params && e.params.type === 'error') ||
    (e.method === 'Log.entryAdded' && e.params && e.params.entry && e.params.entry.level === 'error'));
  return { buf, errors };
}

async function main() {
  const { server, port } = await serve();
  const chrome = findChrome();
  const debugPort = 9333;
  const proc = spawn(chrome, [
    '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1280,720', '--remote-debugging-port=' + debugPort, 'about:blank',
  ], { stdio: 'ignore' });
  let ok = 0;
  const problems = [];
  try {
    const targets = await getJson('http://127.0.0.1:' + debugPort + '/json/list');
    const page = targets.find((t) => t.type === 'page');
    if (!page) throw new Error('no page target in CDP list');
    const cdp = new Cdp(page.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    for (const shot of shots) {
      try {
        const { buf, errors } = await captureShot(cdp, port, shot);
        if (errors.length > 0) {
          problems.push('shot ' + shot.n + ': ' + errors.length + ' page/console error(s): ' + JSON.stringify(errors.slice(0, 2)));
          continue;
        }
        if (!buf || buf.length > 262144) {
          problems.push('shot ' + shot.n + ': JPEG ' + (buf ? buf.length : 0) + ' bytes exceeds 256 KiB');
          continue;
        }
        writeFileSync(join(outDir, shot.file), buf);
        console.log('shot ' + shot.n + ' OK: ' + shot.file + ' (' + buf.length + ' bytes)');
        ok += 1;
      } catch (e) {
        problems.push('shot ' + shot.n + ': ' + e.message);
      }
    }
    cdp.close();
  } finally {
    try { proc.kill('SIGKILL'); } catch (e) { /* ignore */ }
    server.close();
  }
  console.log('\n' + ok + '/4 shots ready, ' + problems.length + ' problem(s)');
  if (problems.length > 0) { for (const p of problems) console.log('PROBLEM ' + p); process.exit(1); }
  if (ok !== 4) process.exit(1);
}

main().catch((e) => { console.error('FATAL ' + e.message); process.exit(1); });
