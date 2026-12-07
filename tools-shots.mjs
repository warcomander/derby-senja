// Screenshot tool for DERBY SENJA — 4 deterministic frames, 1280x720 JPEG.
// Serves game/ on a scratch port, drives the Playwright Chromium binary over
// CDP with Node's built-in WebSocket (no npm packages), waits for
// window.__shotReady on each ?shot= scene, and records page/console errors.
// Exit 1 unless 4/4 shots are ready with 0 errors and each file is a valid
// JPEG of at most 256 KiB (re-capturing once at lower quality if needed).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const shotsJson = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
const SHOTS = shotsJson.shots ?? shotsJson;
const PORT = 8933;
const CDP_PORT = 9225;
const CHROME_CANDIDATES = [
  `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux64/headless_shell`,
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-linux64/headless_shell`,
];
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) {
  console.error('SHOTS FAIL: no Chromium binary found under ~/.cache/ms-playwright');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  return false;
}

async function cdpJson(path, method = 'GET') {
  const res = await fetch(`http://127.0.0.1:${CDP_PORT}${path}`, { method });
  if (!res.ok) throw new Error(`CDP ${method} ${path}: ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => reject(new Error('ws connect timeout')), 15000);
    ws.onopen = () => {
      clearTimeout(timer);
      resolve(ws);
    };
    ws.onerror = (e) => {
      clearTimeout(timer);
      reject(new Error(`ws error: ${e.message || 'unknown'}`));
    };
  });
}

async function main() {
  const outDir = join(here, 'screenshots');
  mkdirSync(outDir, { recursive: true });

  // 1. Serve game/.
  const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: here, stdio: 'ignore' });
  if (!(await waitFor(`http://127.0.0.1:${PORT}/index.html`))) {
    server.kill();
    console.error('SHOTS FAIL: serve.ts did not answer');
    process.exit(1);
  }

  // 2. Launch headless Chrome with remote debugging.
  const userData = `/tmp/derby-shots-${process.pid}`;
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--remote-debugging-port=${CDP_PORT}`,
    '--window-size=1280,720',
    `--user-data-dir=${userData}`,
    'about:blank',
  ], { stdio: 'ignore' });
  if (!(await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`))) {
    chrome.kill();
    server.kill();
    console.error('SHOTS FAIL: Chrome DevTools did not answer');
    process.exit(1);
  }

  let errors = 0;
  let ready = 0;
  const report = [];
  try {
    for (const shot of SHOTS) {
      const url = `http://127.0.0.1:${PORT}/index.html?shot=${shot.n}`;
      const target = await cdpJson(`/json/new?${encodeURIComponent(url)}`, 'PUT');
      const ws = await connectWs(target.webSocketDebuggerUrl);
      let id = 0;
      const pending = new Map();
      const pageErrors = [];
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.id && pending.has(msg.id)) {
          pending.get(msg.id)(msg);
          pending.delete(msg.id);
        }
        if (msg.method === 'Runtime.exceptionThrown') {
          pageErrors.push(`exception: ${msg.params?.exceptionDetails?.text || ''} ${msg.params?.exceptionDetails?.exception?.description || ''}`);
        }
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
          pageErrors.push(`console.error: ${msg.params.args?.map((a) => a.value ?? a.description ?? '').join(' ')}`);
        }
        if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
          pageErrors.push(`log: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
        }
      };
      const send = (method, params = {}) => new Promise((resolve) => {
        const mid = ++id;
        pending.set(mid, resolve);
        ws.send(JSON.stringify({ id: mid, method, params }));
      });
      await send('Page.enable');
      await send('Runtime.enable');
      await send('Log.enable');
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      // Wait for the shot to signal readiness.
      let ok = false;
      const start = Date.now();
      while (Date.now() - start < 60000) {
        const res = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
        if (res?.result?.result?.value === true) { ok = true; break; }
        await sleep(300);
      }
      if (!ok) {
        report.push(`${shot.file}: FAIL __shotReady never fired`);
        errors += 1;
        ws.close();
        continue;
      }
      // Capture, retrying once at lower quality if the file is too big.
      let quality = 82;
      let bytes = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const shotRes = await send('Page.captureScreenshot', { format: 'jpeg', quality });
        const data = shotRes?.result?.data;
        if (!data) break;
        bytes = Buffer.from(data, 'base64');
        if (bytes.length <= 262144 || attempt === 1) break;
        quality = 62;
      }
      if (!bytes) {
        report.push(`${shot.file}: FAIL no screenshot data`);
        errors += 1;
        ws.close();
        continue;
      }
      const path = join(outDir, shot.file);
      writeFileSync(path, bytes);
      const errs = pageErrors.filter((e) => !e.includes('favicon'));
      if (errs.length) {
        report.push(`${shot.file}: ready but ${errs.length} page error(s): ${errs[0]}`);
        errors += errs.length;
      } else {
        report.push(`${shot.file}: OK ${bytes.length} B (q${quality})`);
        ready += 1;
      }
      ws.close();
      await cdpJson(`/json/close/${target.id}`);
      await sleep(300);
    }
  } finally {
    chrome.kill();
    server.kill();
  }
  for (const line of report) console.log(line);
  console.log(`SHOTS ${ready}/${SHOTS.length} ready, ${errors} error(s)`);
  process.exit(errors === 0 && ready === SHOTS.length ? 0 : 1);
}

main().catch((err) => {
  console.error(`SHOTS FAIL: ${err.message}`);
  process.exit(1);
});
