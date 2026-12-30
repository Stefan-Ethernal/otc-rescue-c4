import type { CaseDto, CaseSummaryDto } from '../../shared/contract.js';
import type { Prisma } from '../generated/prisma/client.js';

const person = { select: { id: true, name: true } } as const;

export const summaryInclude = {
  client: { select: { name: true } },
  desk: { select: { name: true } },
  createdBy: person,
} satisfies Prisma.CaseInclude;

export const caseInclude = {
  ...summaryInclude,
  events: { orderBy: { id: 'asc' }, include: { by: person } },
} satisfies Prisma.CaseInclude;

type SummaryRow = Prisma.CaseGetPayload<{ include: typeof summaryInclude }>;
type CaseRow = Prisma.CaseGetPayload<{ include: typeof caseInclude }>;

export function toSummaryDto(row: SummaryRow): CaseSummaryDto {
  return {
    id: row.id,
    status: row.status,
    teamId: row.teamId,
    clientId: row.clientId,
    clientName: row.client.name,
    side: row.side,
    asset: row.asset,
    currency: row.currency,
    amount: row.amount.toFixed(2),
    deskId: row.deskId,
    deskName: row.desk.name,
    feePct: row.feePct.toFixed(2),
    feeAmount: row.feeAmount.toFixed(2),
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdBy,
  };
}

export function toCaseDto(row: CaseRow): CaseDto {
  return {
    ...toSummaryDto(row),
    events: row.events.map((e) => ({
      type: e.type,
      at: e.at.toISOString(),
      by: e.by,
      note: e.note,
    })),
  };
}
