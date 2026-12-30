export interface Config {
  databaseUrl: string;
  port: number;
  /** Whether the header `X-As-Of` sets the time of a request. Only ever for tests. */
  testClock: boolean;
}

function readConfig(env: NodeJS.ProcessEnv): Config {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT is not a port: ${env.PORT}`);
  }
  return { databaseUrl: env.DATABASE_URL, port, testClock: env.TEST_CLOCK === '1' };
}

export const config = readConfig(process.env);
