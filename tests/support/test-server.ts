import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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

/** Brings a database up to date, as someone who installs a new version does. */
export function migrate(databaseUrl: string): void {
  execFileSync('pnpm', ['db:migrate'], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
  });
}

/** Starts the built server on a fresh test database with the test clock on. Returns how to stop it. */
export async function startTestServer(purpose: string, port: number): Promise<() => void> {
  const databaseUrl = testDatabaseUrl(purpose);
  await createDatabase(databaseUrl);
  migrate(databaseUrl);
  await resetData(databaseUrl);
  return serve(databaseUrl, port);
}

/** Makes the test database anew from a file of SQL that `pg_dump --inserts` wrote. */
export async function restoreDatabase(purpose: string, file: string): Promise<string> {
  const databaseUrl = testDatabaseUrl(purpose);
  await createDatabase(databaseUrl, { anew: true });
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(readFileSync(file, 'utf8'));
  } finally {
    await client.end();
  }
  return databaseUrl;
}

/** Starts the built server on a database that is ready, with the test clock on. Returns how to stop it. */
export async function serve(databaseUrl: string, port: number): Promise<() => void> {
  if (!existsSync('dist/server/main.js')) throw new Error('Run `pnpm build` first.');
  const env = { ...process.env, DATABASE_URL: databaseUrl, PORT: String(port), TEST_CLOCK: '1' };
  const server = spawn('node', ['dist/server/main.js'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await waitUntilHealthy(port, () => server.exitCode !== null);
  return () => server.kill();
}

async function createDatabase(databaseUrl: string, { anew = false } = {}): Promise<void> {
  const name = new URL(databaseUrl).pathname.slice(1);
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    if (anew) {
      await client.query(`DROP DATABASE IF EXISTS ${client.escapeIdentifier(name)} WITH (FORCE)`);
    }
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
