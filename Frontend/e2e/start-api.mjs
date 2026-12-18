// Starts the API for the end-to-end run: drops and recreates the e2e database, applies the
// migrations and runs the API, which seeds the demo data and the e2e admin at startup.
// Playwright starts it (see playwright.config.ts) with the environment it needs.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const backend = fileURLToPath(new URL('../../Backend/', import.meta.url));
const connection = process.env.ConnectionStrings__Default ?? '';

// Never drop any other database, such as the development one.
if (!/(^|;)\s*Database=citadent_e2e\s*(;|$)/i.test(connection)) {
  console.error('start-api: ConnectionStrings__Default must point to the citadent_e2e database.');
  process.exit(1);
}

function ef(...args) {
  const result = spawnSync(
    'dotnet',
    ['ef', 'database', ...args, '--project', 'Infrastructure', '--startup-project', 'WebApiRest'],
    { cwd: backend, stdio: 'inherit', env: process.env },
  );
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

ef('drop', '--force');
ef('update');

const api = spawn('dotnet', ['run', '--project', 'WebApiRest', '--no-launch-profile'], {
  cwd: backend,
  stdio: 'inherit',
  env: process.env,
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => api.kill(signal));
}
api.on('exit', (code) => process.exit(code ?? 0));
