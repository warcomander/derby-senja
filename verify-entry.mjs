// Derby Senja v3 — entry verifier (Node 22 stdlib only).
// Usage: node verify-entry.mjs
// Exit 0 only when every check passes; prints "N passed, 0 failed".

import { readFileSync, existsSync, readdirSync, statSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
let passed = 0, failed = 0;
const failures = [];
function check(name, ok, extra) {
  if (ok) { passed += 1; console.log('PASS ' + name); }
  else { failed += 1; failures.push(name); console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); }
}
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// 1: file inventory (§9 of the design brief).
{
  const need = [
    'main.ts', 'LICENSE', 'README.md', 'serve.ts', 'shots.json',
    'game/index.html', 'game/src/logic.js', 'game/src/render.js',
    'game/src/audio.js', 'game/src/main.js', 'vendor/makefun-game.ts',
    'tools-shots.mjs', 'tools-wintest.mjs', 'verify-entry.mjs',
  ];
  const missing = need.filter((f) => !existsSync(join(root, f)));
  check('inventory: all 14 brief files exist', missing.length === 0, missing.join(', '));
}

// 2: no network in game code or main.ts (comments stripped).
{
  const files = ['game/index.html', 'game/src/logic.js', 'game/src/render.js', 'game/src/audio.js', 'game/src/main.js', 'main.ts'];
  const bad = [];
  for (const f of files) {
    const src = stripComments(readFileSync(join(root, f), 'utf8'));
    if (/fetch\s*\(|XMLHttpRequest|WebSocket|https?:\/\/|\/\/cdn|import\s*\(/.test(src)) bad.push(f);
  }
  check('network: game code + main.ts make no network calls', bad.length === 0, bad.join(', '));
}

// 3: no unseeded randomness / wall clock / eval in game sources.
{
  const files = ['game/src/logic.js', 'game/src/render.js', 'game/src/audio.js', 'game/src/main.js'];
  const bad = [];
  for (const f of files) {
    const src = stripComments(readFileSync(join(root, f), 'utf8'));
    if (/Math\.random|Date\.now|performance\.now|eval\s*\(|new Function/.test(src)) bad.push(f);
  }
  check('purity: game sources have no Math.random / Date.now / performance.now / eval', bad.length === 0, bad.join(', '));
}

// 4: config numbers.
{
  const logic = readFileSync(join(root, 'game/src/logic.js'), 'utf8');
  const ok = /MATCH_SECONDS = 120/.test(logic) && /W = 1280/.test(logic) && /H = 720/.test(logic) &&
    /x: 40, y: 118, w: 1200, h: 540/.test(logic);
  check('config: 120s match, 1280x720 canvas, pitch 1200x540', ok);
}

// 5: screenshots: 4 JPEGs, each <= 256 KiB, JPEG magic bytes.
{
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  let ok = shots.length === 4;
  const bad = [];
  for (const s of shots) {
    const p = join(root, 'screenshots', s.file);
    if (!existsSync(p)) { ok = false; bad.push(s.file + ' missing'); continue; }
    const buf = readFileSync(p);
    if (buf.length > 262144) { ok = false; bad.push(s.file + ' ' + buf.length + ' bytes'); }
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) { ok = false; bad.push(s.file + ' not JPEG'); }
  }
  check('screenshots: 4 JPEGs, each <= 256 KiB', ok, bad.join(', '));
}

// 6: shots.json: 4 entries with distinct descs and matching files.
{
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  const descs = new Set(shots.map((s) => s.desc));
  const ok = shots.length === 4 && descs.size === 4 && shots.every((s) => s.n >= 1 && s.n <= 4 && typeof s.file === 'string');
  check('shots.json: 4 distinct entries (n, file, desc)', ok);
}

// 7: vendor lib byte-identical to the kit's copy (sha pinned from kit CLI).
{
  const vendor = readFileSync(join(root, 'vendor/makefun-game.ts'));
  const want = 'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129';
  check('vendor: makefun-game.ts byte-identical to kit', sha256(vendor) === want);
}

// 8: LICENSE byte-identical to the kit starter LICENSE.
{
  const kitLicense = '/home/hatch/workspace/make-fun-news-image-20261126/kit-fresh/news-image-20261126-kit/starter/LICENSE';
  const ok = existsSync(kitLicense) && sha256(readFileSync(join(root, 'LICENSE'))) === sha256(readFileSync(kitLicense));
  check('LICENSE: byte-identical to kit starter', ok);
}

// 9: README carries the kit template fields.
{
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const ok = /warcomander/.test(readme) && /derby-senja/.test(readme) &&
    /Derby Senja — Floodlight Night/.test(readme) && /t8eh7z42/.test(readme) &&
    /open game\/index\.html in desktop Chrome/.test(readme);
  check('README: owner/repo/description/run/referral filled in', ok);
}

// 10: dossier builds clean via node main.ts into a scratch dir.
{
  const tmp = join(root, '.verify-out');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  let ok = false, extra = '';
  try {
    execFileSync('node', ['main.ts'], { cwd: root, env: { ...process.env, MAKEFUN_OUTPUT_DIR: tmp }, stdio: 'pipe', timeout: 60000 });
    const dossierPath = join(tmp, 'dossier.json');
    const dossier = JSON.parse(readFileSync(dossierPath, 'utf8'));
    const bytes = statSync(dossierPath).size;
    ok = dossier.schema === 'makefun/dossier/v1' && bytes <= 1572864 && existsSync(join(tmp, 'game', 'index.html'));
    if (!ok) extra = 'schema=' + dossier.schema + ' bytes=' + bytes;
  } catch (e) {
    extra = String(e.message).slice(0, 200);
  }
  rmSync(tmp, { recursive: true, force: true });
  check('dossier: node main.ts builds clean, schema v1, <= 1.5 MiB', ok, extra);
}

// 11: game/index.html loads only relative local scripts.
{
  const html = readFileSync(join(root, 'game/index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  const ok = scripts.length === 1 && scripts[0] === './src/main.js' && !/src="https?:/.test(html) && !/<link/.test(html);
  check('index.html: single relative module script, no external refs', ok, scripts.join(','));
}

// 12: tools syntax-check clean.
{
  let ok = true;
  const bad = [];
  for (const f of ['tools-shots.mjs', 'tools-wintest.mjs', 'verify-entry.mjs', 'game/src/logic.js', 'game/src/render.js', 'game/src/audio.js', 'game/src/main.js']) {
    try { execFileSync('node', ['--check', f], { cwd: root, stdio: 'pipe', timeout: 30000 }); }
    catch (e) { ok = false; bad.push(f); }
  }
  check('syntax: node --check clean for all tools + game sources', ok, bad.join(', '));
}

// 13: no leftover v2/prototype files inside the entry tree.
{
  const leftovers = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/final-v2|prototype|v2-/.test(p)) leftovers.push(p);
    }
  };
  walk(join(root, 'game'));
  check('clean: no v2/prototype leftovers under game/', leftovers.length === 0, leftovers.join(', '));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) { console.log('failures: ' + failures.join(', ')); process.exit(1); }
