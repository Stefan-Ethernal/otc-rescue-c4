import { Injectable } from '@nestjs/common';
import type {
  CaseDto,
  CaseEventType,
  CaseStatus,
  DeskDto,
  EligibilityDto,
  UserDto,
} from '../../shared/contract.js';
import { ClientsService } from '../clients/clients.service.js';
import { ApiError } from '../common/api-error.js';
import { type Db, lockName, PrismaService } from '../common/prisma.service.js';
import { visibleTo } from '../common/visibility.js';
import { DesksService } from '../desks/desks.service.js';
import {
  compareDesks,
  feeFor,
  needsApproval,
  REASON_WORDS,
  reasonsAgainst,
  type Trade,
} from '../domain/eligibility.js';
import { formatHundredths, hundredths } from '../domain/money.js';
import type { Case } from '../generated/prisma/client.js';
import { CaseQueriesService } from './case-queries.service.js';
import type { CreateCaseBody, TradeRequestBody } from './case.schemas.js';

/** Everything that changes a case, and the search for a desk that comes before it. */
@Injectable()
export class CasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: ClientsService,
    private readonly desks: DesksService,
    private readonly queries: CaseQueriesService,
  ) {}

  async findDesks(request: TradeRequestBody, user: UserDto, now: Date): Promise<EligibilityDto> {
    const trade = await this.checkClient(this.prisma, request, user, now);
    const openCents = await this.desks.openCents(this.prisma, trade.currency);
    return {
      asOf: now.toISOString(),
      ...compareDesks(await this.desks.list(), trade, openCents, now),
    };
  }

  /** Creates the case, or finds the one that the same person already created with this `requestId`. */
  async create(
    request: CreateCaseBody,
    user: UserDto,
    now: Date,
  ): Promise<{ case: CaseDto; isNew: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const { requestId } = request;
      // Two copies of one request that arrive together must not both find that there is no case yet.
      await lockName(tx, `create-case:${user.id}:${requestId}`);
      const existing = await tx.case.findUnique({
        where: { createdById_requestId: { createdById: user.id, requestId } },
      });
      if (existing) return { case: await this.queries.get(existing.id, user, tx), isNew: false };

      // Everyone who wants this desk waits here, so that the sum of its open cases cannot change until the end.
      await tx.$queryRaw`SELECT id FROM desk WHERE id = ${request.deskId} FOR UPDATE`;
      const desk = await this.findDeskAfterClient(tx, request, user, now);
      const trade = await this.checkClient(tx, request, user, now);
      await this.checkDesk(tx, desk, trade, now);

      const fee = feeFor(desk, trade.amountCents);
      if (!fee) throw new Error(`${desk.id} has no fee tier up to its maximum`);
      const number = await this.nextCaseNumber(tx);
      const created = await tx.case.create({
        data: {
          id: `case-${String(number).padStart(4, '0')}`,
          number,
          requestId,
          status: needsApproval(trade.amountCents) ? 'PENDING' : 'APPROVED',
          teamId: visibleTo(user).teamId!,
          clientId: request.clientId,
          deskId: desk.id,
          side: request.side,
          asset: request.asset,
          currency: request.currency,
          amount: formatHundredths(trade.amountCents),
          feePct: fee.feePct,
          feeAmount: formatHundredths(fee.feeCents),
          createdAt: now,
          createdById: user.id,
          events: { create: { type: 'CREATED', at: now, byId: user.id } },
        },
      });
      return { case: await this.queries.get(created.id, user, tx), isNew: true };
    });
  }

  approve(id: string, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, 'APPROVED', null, async (tx, found) => {
      this.checkNotOwn(found, user);
      this.checkState(found, ['PENDING']);
      const request = {
        clientId: found.clientId,
        currency: found.currency,
        amount: found.amount.toFixed(2),
      };
      const trade = await this.checkClient(tx, request, user, now);
      const desk = await this.desks.get(tx, found.deskId);
      // The case is already among the open ones, so approving it cannot take up more of the limit.
      await this.checkDesk(tx, desk, trade, now, found.id);
    });
  }

  reject(id: string, reason: string, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, 'REJECTED', reason, (_, found) => {
      this.checkNotOwn(found, user);
      this.checkState(found, ['PENDING']);
    });
  }

  settle(id: string, reference: string, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, 'SETTLED', reference, (_, found) => {
      this.checkState(found, ['APPROVED']);
    });
  }

  cancel(id: string, reason: string | null, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, 'CANCELLED', reason, (_, found) => {
      if (user.role === 'TRADER' && found.createdById !== user.id) {
        throw new ApiError('FORBIDDEN', 'You can cancel only the cases that you created.');
      }
      this.checkState(found, ['PENDING', 'APPROVED']);
    });
  }

  /**
   * Moves a case to its next status and adds to its history. The case is locked first: of two people who act at the same
   * moment, the second one waits, and `check` then sees what the first one did.
   */
  private async change(
    id: string,
    user: UserDto,
    now: Date,
    to: CaseStatus & CaseEventType,
    note: string | null,
    check: (tx: Db, found: Case) => void | Promise<void>,
  ): Promise<CaseDto> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM trade_case WHERE id = ${id} FOR UPDATE`;
      const found = await tx.case.findFirst({ where: { ...visibleTo(user), id } });
      if (!found) throw new ApiError('NOT_FOUND', 'There is no such case.');
      await check(tx, found);
      await tx.case.update({ where: { id }, data: { status: to } });
      await tx.caseEvent.create({ data: { caseId: id, type: to, at: now, byId: user.id, note } });
      return this.queries.get(id, user, tx);
    });
  }

  /** The trade for the client, when the client exists for this person and has consented. */
  private async checkClient(
    db: Db,
    request: { clientId: string; currency: string; amount: string },
    user: UserDto,
    now: Date,
  ): Promise<Trade> {
    const client = await this.clients.get(db, request.clientId, user, now);
    if (!client.consentValid) {
      throw new ApiError(
        'CONSENT_EXPIRED',
        `The consent of ${client.name} was valid through ${client.consentExpiresOn}. Without a valid consent nothing can be requested.`,
      );
    }
    return {
      amountCents: hundredths(request.amount),
      currency: request.currency,
      jurisdiction: client.jurisdiction,
    };
  }

  /** Both ids must be known (404) before the consent is looked at (422). */
  private async findDeskAfterClient(
    tx: Db,
    request: CreateCaseBody,
    user: UserDto,
    now: Date,
  ): Promise<DeskDto> {
    await this.clients.get(tx, request.clientId, user, now);
    return this.desks.get(tx, request.deskId);
  }

  private async checkDesk(
    db: Db,
    desk: DeskDto,
    trade: Trade,
    now: Date,
    exceptCaseId?: string,
  ): Promise<void> {
    const openCents = await this.desks.openCents(db, trade.currency, exceptCaseId);
    const reasons = reasonsAgainst(desk, trade, openCents.get(desk.id) ?? 0n, now);
    if (reasons.length === 0) return;
    throw new ApiError(
      'DESK_INELIGIBLE',
      `${desk.name} cannot take this trade: ${reasons.map((r) => REASON_WORDS[r]).join('; ')}.`,
      { reasons },
    );
  }

  private checkNotOwn(found: Case, user: UserDto): void {
    if (found.createdById === user.id) {
      throw new ApiError('OWN_CASE', 'You created this case. Another approver has to decide.');
    }
  }

  private checkState(found: Case, allowed: CaseStatus[]): void {
    if (!allowed.includes(found.status)) {
      throw new ApiError(
        'INVALID_STATE',
        `This is not possible any more: the case is ${found.status.toLowerCase()}.`,
      );
    }
  }

  private async nextCaseNumber(tx: Db): Promise<number> {
    const [row] = await tx.$queryRaw<[{ number: number }]>`
      SELECT nextval(pg_get_serial_sequence('trade_case', 'number'))::int AS number`;
    return row.number;
  }
}
