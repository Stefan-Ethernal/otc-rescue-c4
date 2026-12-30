import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import pg from 'pg';
import { resetData } from '../../prisma/seed-data';

/**
 * Tests never touch the database of `DATABASE_URL`. They use databases next to it, `<name>_test_<purpose>`, which are
 * created when they are missing. The user therefore needs the right to create databases.
 */
export function testDatabaseUrl(purpose: string): string {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  const url = new URL(process.env.DATABASE_URL);
  url.pathname += `_test_${purpose}`;
  return url.toString();
}

/** Starts the built server on a fresh test database with the test clock on. Returns how to stop it. */
export async function startTestServer(purpose: string, port: number): Promise<() => void> {
  if (!existsSync('dist/server/main.js')) throw new Error('Run `pnpm build` first.');
  const databaseUrl = testDatabaseUrl(purpose);
  await createDatabase(databaseUrl);
  const env = { ...process.env, DATABASE_URL: databaseUrl, PORT: String(port), TEST_CLOCK: '1' };
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], { env, stdio: 'pipe' });
  await resetData(databaseUrl);

  const server = spawn('node', ['dist/server/main.js'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await waitUntilHealthy(port, () => server.exitCode !== null);
  return () => server.kill();
}

async function createDatabase(databaseUrl: string): Promise<void> {
  const name = new URL(databaseUrl).pathname.slice(1);
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
  } finally {
    await client.end();
  }
}

async function waitUntilHealthy(port: number, hasExited: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (hasExited()) throw new Error('The server stopped while starting.');
    const response = await fetch(`http://localhost:${port}/api/health`).catch(() => null);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The server did not answer within 10 seconds.');
}
