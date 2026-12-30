import { startTestServer } from './test-server';

const stop = await startTestServer('e2e', Number(process.env.E2E_PORT));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stop();
    process.exit(0);
  });
}
