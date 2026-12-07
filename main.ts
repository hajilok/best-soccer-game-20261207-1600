// Solaria Night Cup — make.fun program/v1 entrypoint (Node 22 standard library only).
// Copies static game/ files and real browser screenshots/ into the output directory
// and emits a deterministic dossier.json via the unchanged vendored makefun-game library.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const SCORER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyStaticDirectory(srcDir: string, dstDir: string, required: boolean): void {
  if (!existsSync(srcDir)) {
    if (required) {
      throw new Error(`Required directory missing: ${srcDir}`);
    }
    mkdirSync(dstDir, { recursive: true });
    return;
  }
  mkdirSync(dstDir, { recursive: true });
  const entries = readdirSync(srcDir).sort();
  for (const name of entries) {
    const srcPath = join(srcDir, name);
    const dstPath = join(dstDir, name);
    const stat = lstatSync(srcPath);
    if (stat.isDirectory()) {
      copyStaticDirectory(srcPath, dstPath, true);
    } else if (stat.isFile()) {
      cpSync(srcPath, dstPath);
    }
  }
}

function packageSoccerEntry(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyStaticDirectory(join(REPO_ROOT, 'game'), join(OUTPUT_DIR, 'game'), true);
  copyStaticDirectory(join(REPO_ROOT, 'screenshots'), join(OUTPUT_DIR, 'screenshots'), false);

  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, SCORER_CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Solaria Night Cup dossier build refused (${err.limit ?? 'rule'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageSoccerEntry();
