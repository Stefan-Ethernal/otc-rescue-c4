import { Injectable } from '@nestjs/common';
import type { DeskDto } from '../../shared/contract.js';
import { ApiError } from '../common/api-error.js';
import { type Db, PrismaService } from '../common/prisma.service.js';
import { byName } from '../domain/eligibility.js';
import { hundredths } from '../domain/money.js';
import type { Prisma } from '../generated/prisma/client.js';

const withTiers = { feeTiers: { orderBy: { upTo: 'asc' } } } satisfies Prisma.DeskInclude;
type DeskRow = Prisma.DeskGetPayload<{ include: typeof withTiers }>;

@Injectable()
export class DesksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<DeskDto[]> {
    const desks = await this.prisma.desk.findMany({ include: withTiers });
    return desks.map(toDeskDto).sort((a, b) => byName(a.name, b.name));
  }

  async get(db: Db, id: string): Promise<DeskDto> {
    const desk = await db.desk.findUnique({ where: { id }, include: withTiers });
    if (!desk) throw new ApiError('NOT_FOUND', 'There is no such desk.');
    return toDeskDto(desk);
  }

  /** What is not settled yet of the open cases of both teams in a currency, in cents, per desk. */
  async openCents(db: Db, currency: string, exceptCaseId?: string): Promise<Map<string, bigint>> {
    const sums = await db.case.groupBy({
      by: ['deskId'],
      where: {
        currency,
        status: { in: ['PENDING', 'APPROVED', 'PARTIALLY_SETTLED'] },
        ...(exceptCaseId ? { id: { not: exceptCaseId } } : {}),
      },
      _sum: { amount: true, settledAmount: true },
    });
    const cents = (sum: Prisma.Decimal | null) => hundredths(sum?.toFixed(2) ?? '0');
    return new Map(sums.map((s) => [s.deskId, cents(s._sum.amount) - cents(s._sum.settledAmount)]));
  }
}

function toDeskDto(desk: DeskRow): DeskDto {
  return {
    id: desk.id,
    name: desk.name,
    min: desk.min.toFixed(2),
    max: desk.max.toFixed(2),
    currencies: desk.currencies,
    perimeter: desk.perimeter,
    feeTiers: desk.feeTiers.map((t) => ({ upTo: t.upTo.toFixed(2), feePct: t.feePct.toFixed(2) })),
    hasAgreement: desk.hasAgreement,
    timezone: desk.timezone,
    cutoff: desk.cutoff,
    openLimit: desk.openLimit.toFixed(2),
  };
}
