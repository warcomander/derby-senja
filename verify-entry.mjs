// Self-test for DERBY SENJA: file inventory, no network, no unseeded
// random, config numbers, JPEG caps, dossier schema, HUD/tooling checks.
// Exit 1 unless all 12 checks pass. Runs `node main.ts` first so the
// dossier under out/ is fresh (deterministic: same input, same bytes).
import { execSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name} ${detail}`); }
}
const read = (p) => readFileSync(join(here, p), 'utf8');
const stripComments = (text) => {
  text = text.replace(/\/\*[\s\S]*?\*\//g, '');
  return text.split('\n').map((line) => line.split('//')[0]).join('\n');
};

// Build the dossier first (deterministic staging).
try {
  execSync('node main.ts', { cwd: here, env: { ...process.env, MAKEFUN_OUTPUT_DIR: join(here, 'out') }, stdio: 'pipe' });
} catch (e) {
  console.log(`FAIL dossier build (node main.ts): ${e.stdout?.toString() ?? ''}${e.stderr?.toString() ?? e.message}`);
  failed++;
}

// 1. File inventory.
const REQUIRED = [
  'main.ts', 'LICENSE', 'README.md', 'serve.ts', 'shots.json',
  'game/index.html',
  'game/src/logic.js', 'game/src/render.js', 'game/src/audio.js', 'game/src/main.js',
  'vendor/makefun-game.ts',
  'tools-shots.mjs', 'tools-wintest.mjs', 'verify-entry.mjs',
];
check('file inventory', REQUIRED.every((f) => existsSync(join(here, f))),
  REQUIRED.filter((f) => !existsSync(join(here, f))).join(', ') || `${REQUIRED.length} files`);

// 2. No network in game code or main.ts (comments stripped first).
const GAME_FILES = [
  'game/src/logic.js', 'game/src/render.js', 'game/src/audio.js', 'game/src/main.js',
  'main.ts', 'game/index.html',
];
let netOk = true;
let netBad = '';
for (const f of GAME_FILES) {
  const text = stripComments(read(f));
  for (const pat of [/fetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /https?:\/\//]) {
    if (pat.test(text)) { netOk = false; netBad = `${pat} in ${f}`; }
  }
}
check('no network in game code', netOk, netBad);

// 3. No unseeded random / wall clock / eval in the simulation pipeline.
let rndOk = true;
let rndBad = '';
for (const f of GAME_FILES) {
  const text = stripComments(read(f));
  if (text.includes('Math.random')) { rndOk = false; rndBad = `Math.random in ${f}`; }
  if (text.includes('Date.now')) { rndOk = false; rndBad = `Date.now in ${f}`; }
  if (/\beval\s*\(|new Function/.test(text)) { rndOk = false; rndBad = `eval in ${f}`; }
}
check('no Math.random / Date.now / eval', rndOk, rndBad);

// 4. Config numbers the game claims: 2-minute match, 5v5, keeper dive.
const logic = read('game/src/logic.js');
check('config numbers (120s match, 5v5, keeper dive)',
  logic.includes('MATCH_SECONDS = 120')
  && (logic.match(/name: 'Gatot'/g) ?? []).length === 1
  && logic.includes('gkDiveSpeed')
  && logic.includes('shotRange'), 'see logic.js');

// 5. shots.json lists 4 shots.
const shots = JSON.parse(read('shots.json'));
const shotList = shots.shots ?? shots;
check('shots.json lists 4 shots', shotList.length === 4, `n=${shotList.length}`);

// 6. Screenshots: 4 JPEGs, each <= 256 KiB, 1280x720.
function jpegDims(data) {
  let i = 2;
  while (i < data.length - 9) {
    if (data[i] !== 0xFF) { i++; continue; }
    const m = data[i + 1];
    if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
      return { h: data.readUInt16BE(i + 5), w: data.readUInt16BE(i + 7) };
    }
    const seg = data.readUInt16BE(i + 2);
    i += 2 + seg;
  }
  return null;
}
let shotsOk = true;
let shotsBad = '';
for (const s of shotList) {
  const p = join(here, 'screenshots', s.file);
  if (!existsSync(p)) { shotsOk = false; shotsBad = `missing ${s.file}`; continue; }
  const data = readFileSync(p);
  const dims = jpegDims(data);
  if (data[0] !== 0xFF || data[1] !== 0xD8 || data[2] !== 0xFF) { shotsOk = false; shotsBad = `${s.file} not JPEG`; }
  else if (data.length > 262144) { shotsOk = false; shotsBad = `${s.file} ${data.length} B`; }
  else if (!dims || dims.w !== 1280 || dims.h !== 720) { shotsOk = false; shotsBad = `${s.file} ${dims ? `${dims.w}x${dims.h}` : 'no SOF'}`; }
}
check('4 screenshots: JPEG, <=256 KiB, 1280x720', shotsOk, shotsBad);

// 7. Dossier (after `node main.ts`): schema + size caps.
const dossierP = join(here, 'out', 'dossier.json');
let dossierOk = false;
let dossierBad = 'missing out/dossier.json (run node main.ts first)';
if (existsSync(dossierP)) {
  const d = JSON.parse(readFileSync(dossierP, 'utf8'));
  const textBytes = Buffer.byteLength(d.text ?? '', 'utf8');
  dossierOk = d.schema === 'makefun/dossier/v1'
    && statSync(dossierP).size <= 4 * 1024 * 1024
    && (d.images ?? []).length === 4
    && textBytes <= 163840;
  dossierBad = `schema=${d.schema} size=${statSync(dossierP).size} images=${(d.images ?? []).length} text=${textBytes} B`;
}
check('dossier schema + caps', dossierOk, dossierBad);

// 8. index.html: one canvas + module script, loads nothing external.
const index = read('game/index.html');
check('index.html: one canvas + module script, nothing external',
  index.includes('<canvas id="game"') && index.includes('src="./src/main.js"')
  && !index.includes('http://') && !index.includes('https://'),
  'see game/index.html');

// 9. main.ts stages game/ + screenshots/ + buildDossier, reads no clock.
const mainTs = read('main.ts');
check('main.ts stages + buildDossier, no clock/random',
  mainTs.includes('buildDossier') && mainTs.includes('cpSync')
  && !mainTs.includes('Date.now') && !mainTs.includes('Math.random'),
  'see main.ts');

// 10. README: badges for this competition, names the game, how to run.
const readme = read('README.md');
check('README: badges + name + how to run',
  readme.includes('best-soccer-game-20261207-1600')
  && readme.includes('DERBY SENJA') && readme.includes('node serve.ts'),
  'see README.md');

// 11. LICENSE is MIT.
check('LICENSE is MIT', read('LICENSE').includes('MIT License'));

// 12. Vendor is the kit copy (known sha) and no symlink hides under game/.
const vendorSha = createHash('sha256').update(readFileSync(join(here, 'vendor/makefun-game.ts'))).digest('hex');
let symlink = false;
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (lstatSync(p).isSymbolicLink()) symlink = true;
    else if (e.isDirectory()) walk(p);
  }
})(join(here, 'game'));
check('vendor sha + no symlink under game/',
  vendorSha === 'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129' && !symlink,
  `sha=${vendorSha.slice(0, 12)} symlink=${symlink}`);

console.log(`VERIFY ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
