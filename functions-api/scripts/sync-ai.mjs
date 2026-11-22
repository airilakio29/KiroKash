// Copies the shared AI handlers from functions/src/ai into this codebase before
// deploy. A functions codebase can only upload its own folder, so it cannot
// import ../functions directly. The copy is git-ignored; edit functions/src/ai.
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, '..', '..', 'functions', 'src', 'ai');
const to = join(here, '..', 'src', 'ai');

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true, filter: (src) => !src.endsWith('.md') });
console.log(`[sync-ai] copied ${from} -> ${to}`);
