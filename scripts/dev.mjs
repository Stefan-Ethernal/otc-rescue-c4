// Development: the server restarts and the page reloads when a file changes. Open http://localhost:5173.
import { run } from './run.mjs';

await run('pnpm', ['run', 'build:server']);
await run('pnpm', ['run', 'db:migrate']);
await Promise.all([
  run('pnpm', ['exec', 'tsc', '-p', 'server/tsconfig.json', '--watch', '--preserveWatchOutput']),
  run('node', ['--watch', 'dist/server/main.js']),
  run('pnpm', ['exec', 'vite', 'web']),
]);
