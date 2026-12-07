// DERBY SENJA — entrypoint (Node 22+, standard library only).
// Stages game/ and screenshots/ beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json,
// the summary the judge reads. It never runs the game, never opens a socket,
// never reads the clock: the same input always writes the same bytes.
//
// Fail-fast: the game is worthless without its entry page, so a repository
// that lost game/index.html refuses loudly here instead of handing the
// grader an empty dossier.
import { cpSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const entryPage = join(here, 'game', 'index.html');
if (!existsSync(entryPage)) {
  throw new Error('DERBY SENJA: game/index.html is missing — the entry has no playable game');
}
if (statSync(entryPage).size > INDEX_HTML_MAX_BYTES) {
  throw new Error(`DERBY SENJA: game/index.html is over the ${INDEX_HTML_MAX_BYTES} byte cap`);
}

// Stage the game exactly as it sits in the repo: every file, byte-identical.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: text shapes the dossier bytes; the rest refuse an
// entry the scorer would refuse — more than 4 screenshots or one over
// 256 KiB, more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: DOSSIER_MAX_IMAGES, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

try {
  const dossier = buildDossier(out, caps);
  if (dossier.length > DOSSIER_MAX_BYTES) {
    throw new Error(`dossier is ${dossier.length} bytes, over the ${DOSSIER_MAX_BYTES} cap`);
  }
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`DERBY SENJA: staged game + screenshots, dossier ${dossier.length} bytes`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`DERBY SENJA: dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
