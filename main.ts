// Emberfall Reliquary hand-in (Node 22, standard library only): the game is this directory's
// game/ folder — plain static files a desktop browser loads offline (game/index.html plus its ES
// modules under game/src/ and game/styles.css, no library and no network request). Before copying
// anything, this program pre-flights the deliverable it is about to hand in: the vendored dossier
// library must be present, game/index.html must exist and be non-empty, the game tree must hold
// only plain files, and screenshots/ must hold 3 or 4 PNG/JPEG images inside the size cap (the
// first by name is the cover). An incomplete deliverable is refused up front with every problem
// named, instead of failing later inside the dossier builder. A complete one is copied — game/
// and screenshots/ — to /output, dossier.json is written there with the vendored make.fun
// library, and a short hand-in summary is printed.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Pre-flight first, copy second: a deliverable that is missing its page, its dossier library or
// a usable set of screenshots is refused here with every problem listed, and nothing is copied,
// so a failed run never leaves a half-handed-in /output behind.
const deliverable = inspectDeliverable(here, caps);
if (deliverable.problems.length > 0) {
  console.error(`Emberfall Reliquary hand-in refused: the deliverable beside main.ts is incomplete (${deliverable.problems.length} problem${deliverable.problems.length === 1 ? '' : 's'}):`);
  for (const problem of deliverable.problems) console.error(`  - ${problem}`);
  console.error('Fix the above and run again; nothing was copied to the output directory.');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(handInSummary(deliverable, dossier.length, out));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- Emberfall Reliquary pre-flight: validate the deliverable before handing it in ----

/** One screenshot that passed pre-flight: its file name (name order makes the first the cover) and size. */
interface ScreenshotFact {
  name: string;
  bytes: number;
}

/** What inspectDeliverable found beside main.ts: the counts the summary prints, plus every problem. */
interface DeliverableReport {
  gameFiles: number;
  gameBytes: number;
  screenshots: ScreenshotFact[];
  problems: string[];
}

/** A byte count as a short human size, e.g. 458 B, 95.3 KiB, 1.2 MiB. */
function humanBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/**
 * Inspect the deliverable rooted at `root` (the directory holding main.ts) without copying or
 * writing anything. Checks, collecting every problem rather than stopping at the first:
 *   - vendor/makefun-game.ts exists and is a non-empty plain file (the dossier library);
 *   - game/ exists, game/index.html is a non-empty plain file within the page size cap, and the
 *     whole game tree holds only plain files and directories (no links or special files);
 *   - screenshots/ holds 3 to caps.screenshots.max images, each a non-empty PNG or JPEG (checked
 *     by magic bytes, not by extension) of at most caps.screenshots.max_bytes bytes.
 * The game file/byte totals and the screenshot list are returned for the hand-in summary; a
 * non-empty `problems` list means the caller must refuse the hand-in.
 */
function inspectDeliverable(root: string, caps: DossierCaps): DeliverableReport {
  const problems: string[] = [];
  const statOrNull = (path: string) => {
    try {
      return lstatSync(path);
    } catch {
      return null;
    }
  };

  const vendor = statOrNull(join(root, 'vendor', 'makefun-game.ts'));
  if (vendor === null || !vendor.isFile()) {
    problems.push('vendor/makefun-game.ts is missing or not a plain file (the vendored dossier library main.ts imports)');
  } else if (vendor.size === 0) {
    problems.push('vendor/makefun-game.ts is empty (the vendored dossier library cannot build dossier.json)');
  }

  let gameFiles = 0;
  let gameBytes = 0;
  const gameDir = join(root, 'game');
  const gameStat = statOrNull(gameDir);
  if (gameStat === null || !gameStat.isDirectory()) {
    problems.push('game/ is missing or not a directory (the playable static game, its index.html at its root)');
  } else {
    const index = statOrNull(join(gameDir, 'index.html'));
    if (index === null || !index.isFile()) {
      problems.push('game/index.html is missing or not a plain file (the page a browser opens first)');
    } else if (index.size === 0) {
      problems.push('game/index.html is empty (the page a browser opens first must hold the game shell)');
    } else if (index.size > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html is ${humanBytes(index.size)}, over the ${humanBytes(INDEX_HTML_MAX_BYTES)} a page may be`);
    }
    // Walk the tree in name order so counts and problem order are the same on every run.
    const walk = (rel: string): void => {
      const entries = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      for (const entry of entries) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const st = statOrNull(join(gameDir, path));
        if (st === null) problems.push(`game/${path} cannot be read`);
        else if (st.isDirectory()) walk(path);
        else if (st.isFile()) {
          gameFiles++;
          gameBytes += st.size;
        } else problems.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    };
    walk('');
    if (gameFiles === 0) problems.push('game/ holds no files at all (there is no game to hand in)');
  }

  const screenshots: ScreenshotFact[] = [];
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  const shotsDir = join(root, 'screenshots');
  const shotsStat = statOrNull(shotsDir);
  if (shotsStat === null || !shotsStat.isDirectory()) {
    problems.push('screenshots/ is missing or not a directory (it holds 3 or 4 PNG/JPEG renders, the first by name the cover)');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of names) {
      if (entry.name.startsWith('.')) continue;
      const st = statOrNull(join(shotsDir, entry.name));
      if (st === null || !st.isFile()) {
        problems.push(`screenshots/${entry.name} is not a plain file (screenshots/ holds only the images)`);
        continue;
      }
      screenshots.push({ name: entry.name, bytes: st.size });
      if (st.size === 0) problems.push(`screenshots/${entry.name} is empty (a screenshot must be a real PNG or JPEG render)`);
      else if (st.size > maxShotBytes) problems.push(`screenshots/${entry.name} is ${humanBytes(st.size)}, over the ${humanBytes(maxShotBytes)} per-screenshot cap`);
      const head = Buffer.alloc(8);
      const fd = openSync(join(shotsDir, entry.name), 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (st.size > 0 && !isPng && !isJpeg) problems.push(`screenshots/${entry.name} is neither a PNG nor a JPEG (checked by magic bytes, not extension)`);
    }
    if (screenshots.length < 3) problems.push(`screenshots/ holds ${screenshots.length} image${screenshots.length === 1 ? '' : 's'} (the hand-in needs 3 or ${maxShots})`);
    if (screenshots.length > maxShots) problems.push(`screenshots/ holds ${screenshots.length} images (the hand-in allows at most ${maxShots}): ${screenshots.map((s) => s.name).join(', ')}`);
  }

  return { gameFiles, gameBytes, screenshots, problems };
}

/** The summary printed after a successful hand-in: what was copied, the cover, and the dossier size. */
function handInSummary(report: DeliverableReport, dossierBytes: number, outDir: string): string {
  const shots = report.screenshots.map((s) => `${s.name} (${humanBytes(s.bytes)})`).join(', ');
  return [
    `Emberfall Reliquary handed in to ${outDir}:`,
    `  game/: ${report.gameFiles} files, ${humanBytes(report.gameBytes)} total (index.html at its root)`,
    `  screenshots/: ${report.screenshots.length} images, cover ${report.screenshots[0]?.name ?? '(none)'} — ${shots}`,
    `  dossier.json: ${humanBytes(dossierBytes)} (${dossierBytes} bytes), built by vendor/makefun-game.ts`,
  ].join('\n');
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
