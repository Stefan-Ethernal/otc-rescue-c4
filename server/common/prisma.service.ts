import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from '../config.js';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';

/** What the services need of the client, inside a transaction or outside. */
export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: config.databaseUrl, max: 20 }),
      // Requests for the same desk wait for each other. A rush must make them slow, not fail.
      transactionOptions: { maxWait: 15_000, timeout: 20_000 },
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}

/** Makes transactions that use the same name wait for each other, until the end of the transaction. */
export async function lockName(tx: Db, name: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${name}, 0))`;
}
