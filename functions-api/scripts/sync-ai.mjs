// Copies the shared AI handlers from functions/src/ai into this codebase before
// deploy. A functions codebase can only upload its own folder, so it cannot
// import ../functions directly. The copy is git-ignored; edit functions/src/ai.
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fromAi = join(here, '..', '..', 'functions', 'src', 'ai');
const toAi = join(here, '..', 'src', 'ai');
const fromAuth = join(here, '..', '..', 'functions', 'src', 'auth');
const toAuth = join(here, '..', 'src', 'auth');

rmSync(toAi, { recursive: true, force: true });
cpSync(fromAi, toAi, { recursive: true, filter: (src) => !src.endsWith('.md') });
rmSync(toAuth, { recursive: true, force: true });
cpSync(fromAuth, toAuth, { recursive: true, filter: (src) => !src.endsWith('.md') });
console.log(`[sync-ai] copied ${fromAi} -> ${toAi} and ${fromAuth} -> ${toAuth}`);
