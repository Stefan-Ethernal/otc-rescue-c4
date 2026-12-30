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
  approvalsNeeded,
  compareDesks,
  feeFor,
  REASON_WORDS,
  reasonsAgainst,
  type Trade,
} from '../domain/eligibility.js';
import { formatHundredths, hundredths } from '../domain/money.js';
import type { Case } from '../generated/prisma/client.js';
import { TeamService } from '../team/team.service.js';
import { CaseQueriesService } from './case-queries.service.js';
import type { CreateCaseBody, HandoverBody, SettleBody, TradeRequestBody } from './case.schemas.js';

/** What happened to a case, and what the case is like after it. */
interface Step {
  event: { type: CaseEventType; note?: string | null; amount?: string; toId?: string };
  status: CaseStatus;
  settledAmount?: string;
  ownerId?: string;
}

/** Everything that changes a case, and the search for a desk that comes before it. */
@Injectable()
export class CasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: ClientsService,
    private readonly desks: DesksService,
    private readonly team: TeamService,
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
          status: approvalsNeeded(trade.amountCents) > 0 ? 'PENDING' : 'APPROVED',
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
          ownerId: user.id,
          events: { create: { type: 'CREATED', at: now, byId: user.id } },
        },
      });
      return { case: await this.queries.get(created.id, user, tx), isNew: true };
    });
  }

  /** The case stays pending until as many different people as its amount needs have approved it. */
  approve(id: string, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, async (tx, found) => {
      await this.checkNeverOwned(tx, found, user);
      this.checkState(found, ['PENDING']);
      const earlier = await tx.caseEvent.findMany({ where: { caseId: id, type: 'APPROVED' } });
      if (earlier.some((e) => e.byId === user.id)) {
        throw new ApiError(
          'ALREADY_APPROVED',
          'You have approved this case already. Another approver has to approve it as well.',
        );
      }
      const request = {
        clientId: found.clientId,
        currency: found.currency,
        amount: found.amount.toFixed(2),
      };
      const trade = await this.checkClient(tx, request, user, now);
      const desk = await this.desks.get(tx, found.deskId);
      // The case is already among the open ones, so approving it cannot take up more of the limit.
      await this.checkDesk(tx, desk, trade, now, found.id);
      const isEnough = earlier.length + 1 >= approvalsNeeded(trade.amountCents);
      return { event: { type: 'APPROVED' }, status: isEnough ? 'APPROVED' : 'PENDING' };
    });
  }

  reject(id: string, reason: string, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, async (tx, found) => {
      await this.checkNeverOwned(tx, found, user);
      this.checkState(found, ['PENDING']);
      return { event: { type: 'REJECTED', note: reason }, status: 'REJECTED' };
    });
  }

  /** Settles the amount or, without one, all that is left. */
  settle(id: string, request: SettleBody, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, (_, found) => {
      this.checkState(found, ['APPROVED', 'PARTIALLY_SETTLED']);
      const settledCents = hundredths(found.settledAmount.toFixed(2));
      const leftCents = hundredths(found.amount.toFixed(2)) - settledCents;
      const amountCents = request.amount === undefined ? leftCents : hundredths(request.amount);
      if (amountCents > leftCents) {
        throw new ApiError(
          'SETTLEMENT_TOO_LARGE',
          `Only ${found.currency} ${formatHundredths(leftCents)} of this case is left to settle.`,
        );
      }
      return {
        event: {
          type: 'SETTLED',
          note: request.reference,
          amount: formatHundredths(amountCents),
        },
        status: amountCents === leftCents ? 'SETTLED' : 'PARTIALLY_SETTLED',
        settledAmount: formatHundredths(settledCents + amountCents),
      };
    });
  }

  cancel(id: string, reason: string | null, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, (_, found) => {
      this.checkOwnerOrApprover(found, user, 'You can cancel only the cases that you own.');
      this.checkState(found, ['PENDING', 'APPROVED']);
      return { event: { type: 'CANCELLED', note: reason }, status: 'CANCELLED' };
    });
  }

  /** Gives a case that is not finished to somebody else of the team, who then may do with it what its creator could. */
  handOver(id: string, request: HandoverBody, user: UserDto, now: Date): Promise<CaseDto> {
    return this.change(id, user, now, async (tx, found) => {
      const receiver = await this.team.get(tx, request.userId, user);
      this.checkOwnerOrApprover(found, user, 'You can hand over only the cases that you own.');
      this.checkState(found, ['PENDING', 'APPROVED', 'PARTIALLY_SETTLED']);
      if (found.ownerId === receiver.id) {
        throw new ApiError('ALREADY_OWNER', `${receiver.name} owns this case already.`);
      }
      const approval = await tx.caseEvent.findFirst({
        where: { caseId: id, type: 'APPROVED', byId: receiver.id },
      });
      if (approval) {
        throw new ApiError(
          'HAS_APPROVED',
          `${receiver.name} has approved this case and therefore cannot become its owner.`,
        );
      }
      return {
        event: { type: 'HANDED_OVER', note: request.note ?? null, toId: receiver.id },
        status: found.status,
        ownerId: receiver.id,
      };
    });
  }

  /**
   * Takes one step with a case and adds it to its history. The case is locked first: of two people who act at the same
   * moment, the second one waits, and `decide` then sees what the first one did.
   */
  private async change(
    id: string,
    user: UserDto,
    now: Date,
    decide: (tx: Db, found: Case) => Step | Promise<Step>,
  ): Promise<CaseDto> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM trade_case WHERE id = ${id} FOR UPDATE`;
      const found = await tx.case.findFirst({ where: { ...visibleTo(user), id } });
      if (!found) throw new ApiError('NOT_FOUND', 'There is no such case.');
      const { event, ...changes } = await decide(tx, found);
      await tx.case.update({ where: { id }, data: changes });
      await tx.caseEvent.create({ data: { ...event, caseId: id, at: now, byId: user.id } });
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

  /** Handing a case over does not make its former owners impartial: whoever had it once never decides on it. */
  private async checkNeverOwned(tx: Db, found: Case, user: UserDto): Promise<void> {
    if (found.createdById === user.id) {
      throw new ApiError('OWN_CASE', 'You created this case. Another approver has to decide.');
    }
    const received = await tx.caseEvent.findFirst({
      where: { caseId: found.id, type: 'HANDED_OVER', toId: user.id },
    });
    if (received) {
      throw new ApiError(
        'OWN_CASE',
        'You own this case or have owned it. Another approver has to decide.',
      );
    }
  }

  private checkOwnerOrApprover(found: Case, user: UserDto, message: string): void {
    if (user.role !== 'APPROVER' && found.ownerId !== user.id) {
      throw new ApiError('FORBIDDEN', message);
    }
  }

  private checkState(found: Case, allowed: CaseStatus[]): void {
    if (!allowed.includes(found.status)) {
      throw new ApiError(
        'INVALID_STATE',
        `This is not possible any more: the case is ${found.status.toLowerCase().replace('_', ' ')}.`,
      );
    }
  }

  private async nextCaseNumber(tx: Db): Promise<number> {
    const [row] = await tx.$queryRaw<[{ number: number }]>`
      SELECT nextval(pg_get_serial_sequence('trade_case', 'number'))::int AS number`;
    return row.number;
  }
}
