import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function loadWorkspaceEnv() {
  let contents;
  try {
    contents = readFileSync(new URL('../.env', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  // A UTF-8 BOM can prevent Node from recognizing the first variable name.
  for (const [name, value] of Object.entries(parseEnv(contents.replace(/^\uFEFF/, '')))) {
    process.env[name] ??= value;
  }
}
