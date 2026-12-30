import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from '../server/auth/password.js';
import { PrismaClient } from '../server/generated/prisma/client.js';
import type { ClientDto, DeskDto, TeamDto, UserDto } from '../shared/contract.js';

interface Seed {
  teams: TeamDto[];
  users: (UserDto & { password: string })[];
  desks: DeskDto[];
  clients: Omit<ClientDto, 'consentValid'>[];
}

/** Hashing is slow on purpose, and the tests load the seed many times in one process. */
let hashedUsers: ReturnType<typeof hashUsers> | undefined;

function hashUsers(users: Seed['users']) {
  return Promise.all(
    users.map(async ({ password, ...user }) => ({
      ...user,
      email: user.email.toLowerCase(),
      passwordHash: await hashPassword(password),
    })),
  );
}

/** Empties every table and loads `spec/seed.json`, all or nothing. */
export async function resetData(databaseUrl: string): Promise<void> {
  const seed = JSON.parse(
    readFileSync(new URL('../spec/seed.json', import.meta.url), 'utf8'),
  ) as Seed;
  const users = await (hashedUsers ??= hashUsers(seed.users));

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
    // The tests load the seed on machines that are busy with other tests. That must make it slow, not fail.
    transactionOptions: { maxWait: 15_000, timeout: 20_000 },
  });
  try {
    await prisma.$transaction(async (tx) => {
      const tables = await tx.$queryRaw<{ name: string }[]>`
        SELECT quote_ident(tablename) AS name FROM pg_tables
        WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
      await tx.$executeRawUnsafe(
        `TRUNCATE ${tables.map((t) => t.name).join(', ')} RESTART IDENTITY CASCADE`,
      );
      await tx.team.createMany({ data: seed.teams });
      await tx.user.createMany({ data: users });
      for (const { feeTiers, ...desk } of seed.desks) {
        await tx.desk.create({ data: { ...desk, feeTiers: { create: feeTiers } } });
      }
      await tx.client.createMany({
        data: seed.clients.map((c) => ({ ...c, consentExpiresOn: new Date(c.consentExpiresOn) })),
      });
    });
  } finally {
    await prisma.$disconnect();
  }
}
