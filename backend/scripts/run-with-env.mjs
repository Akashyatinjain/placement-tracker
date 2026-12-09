import { spawnSync } from 'node:child_process';
import { loadWorkspaceEnv } from '../../scripts/load-workspace-env.mjs';

loadWorkspaceEnv();

const [, , cmd, ...args] = process.argv;
if (!cmd) {
  console.error('Usage: node scripts/run-with-env.mjs <command> [...args]');
  process.exit(1);
}

const result = spawnSync(cmd, args, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: process.env,
});
process.exit(result.status ?? 1);
