// Builds the server and the user interface side by side into dist/.
import { run } from './run.mjs';

await Promise.all([run('pnpm', ['run', 'build:server']), run('pnpm', ['run', 'build:web'])]);
