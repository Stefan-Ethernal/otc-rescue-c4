import type { CaseDto, CaseSummaryDto } from '../../shared/contract.js';
import { approvalsNeeded } from '../domain/eligibility.js';
import { hundredths } from '../domain/money.js';
import type { Prisma } from '../generated/prisma/client.js';

const person = { select: { id: true, name: true } } as const;
const events = { orderBy: { id: 'asc' }, include: { by: person } } satisfies Prisma.Case$eventsArgs;

export const summaryInclude = {
  client: { select: { name: true } },
  desk: { select: { name: true } },
  createdBy: person,
  // A case shows its approvals and settlements in the list too.
  events: { ...events, where: { type: { in: ['APPROVED', 'SETTLED'] } } },
} satisfies Prisma.CaseInclude;

export const caseInclude = {
  ...summaryInclude,
  events,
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
    approvalsNeeded: approvalsNeeded(hundredths(row.amount.toFixed(2))),
    approvals: row.events
      .filter((e) => e.type === 'APPROVED')
      .map((e) => ({ by: e.by, at: e.at.toISOString() })),
    settledAmount: row.settledAmount.toFixed(2),
    settlements: row.events
      .filter((e) => e.type === 'SETTLED')
      .map((e) => ({
        amount: e.amount!.toFixed(2),
        reference: e.note!,
        at: e.at.toISOString(),
        by: e.by,
      })),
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
