// Everything that has to be right before a change is merged. The build comes first; the rest runs side by side.
import { run } from './run.mjs';

await run('pnpm', ['run', 'build']);
await Promise.all([
  run('pnpm', ['run', 'format:check']),
  run('pnpm', ['run', 'lint']),
  run('pnpm', ['run', 'typecheck']),
  run('pnpm', ['run', 'test:unit']),
  run('pnpm', ['exec', 'vitest', 'run', '--project', 'api']),
  run('pnpm', ['exec', 'playwright', 'test']),
]);
