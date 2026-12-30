import {
  APPROVAL_THRESHOLD,
  type DeskDto,
  type EligibleDesk,
  type IneligibilityReason,
  type IneligibleDesk,
  SECOND_APPROVAL_THRESHOLD,
} from '../../shared/contract.js';
import { feeOf, formatHundredths, hundredths } from './money.js';

export interface Trade {
  amountCents: bigint;
  currency: string;
  jurisdiction: string;
}

/** How many different people have to approve a trade of this amount: 0, 1 or 2. */
export function approvalsNeeded(amountCents: bigint): number {
  return [APPROVAL_THRESHOLD, SECOND_APPROVAL_THRESHOLD].filter(
    (threshold) => amountCents > hundredths(threshold),
  ).length;
}

/**
 * Every reason why the desk cannot take the trade, in the order of the specification; none when it can.
 * `openCents` is what is not settled yet of the desk's other open cases in the currency of the trade.
 */
export function reasonsAgainst(
  desk: DeskDto,
  trade: Trade,
  openCents: bigint,
  now: Date,
): IneligibilityReason[] {
  const checks: [IneligibilityReason, boolean][] = [
    ['AMOUNT_BELOW_MIN', trade.amountCents < hundredths(desk.min)],
    ['AMOUNT_ABOVE_MAX', trade.amountCents > hundredths(desk.max)],
    ['CURRENCY_NOT_SUPPORTED', !desk.currencies.includes(trade.currency)],
    ['JURISDICTION_OUTSIDE_PERIMETER', !desk.perimeter.includes(trade.jurisdiction)],
    ['NO_AGREEMENT', !desk.hasAgreement],
    ['PAST_CUTOFF', isPastCutoff(desk, now)],
    ['OPEN_LIMIT_REACHED', openCents + trade.amountCents > hundredths(desk.openLimit)],
  ];
  return checks.filter(([, applies]) => applies).map(([reason]) => reason);
}

function isPastCutoff(desk: Pick<DeskDto, 'timezone' | 'cutoff'>, now: Date): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: desk.timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  if (['Sat', 'Sun'].includes(part('weekday'))) return true;
  return `${part('hour')}:${part('minute')}` >= desk.cutoff;
}

export interface Fee {
  feePct: string;
  feeCents: bigint;
}

/** The first tier that reaches the amount applies to the whole of it. Null above the last tier. */
export function feeFor(desk: Pick<DeskDto, 'feeTiers'>, amountCents: bigint): Fee | null {
  const tier = desk.feeTiers.find((t) => hundredths(t.upTo) >= amountCents);
  if (!tier) return null;
  return { feePct: tier.feePct, feeCents: feeOf(amountCents, hundredths(tier.feePct)) };
}

/** Sorts the desks into those that can take the trade, cheapest first, and the others, by name. */
export function compareDesks(
  desks: DeskDto[],
  trade: Trade,
  openCentsByDesk: ReadonlyMap<string, bigint>,
  now: Date,
): { eligible: EligibleDesk[]; ineligible: IneligibleDesk[] } {
  const eligible: (EligibleDesk & { feeCents: bigint })[] = [];
  const ineligible: IneligibleDesk[] = [];
  for (const desk of desks) {
    const about = { deskId: desk.id, deskName: desk.name };
    const reasons = reasonsAgainst(desk, trade, openCentsByDesk.get(desk.id) ?? 0n, now);
    const fee = feeFor(desk, trade.amountCents);
    if (reasons.length > 0) {
      ineligible.push({ ...about, reasons });
    } else if (fee) {
      eligible.push({ ...about, ...fee, feeAmount: formatHundredths(fee.feeCents) });
    } else {
      throw new Error(`${desk.id} has no fee tier up to its maximum`);
    }
  }
  eligible.sort((a, b) =>
    a.feeCents === b.feeCents ? byName(a.deskName, b.deskName) : a.feeCents < b.feeCents ? -1 : 1,
  );
  ineligible.sort((a, b) => byName(a.deskName, b.deskName));
  return {
    eligible: eligible.map(({ deskId, deskName, feePct, feeAmount }) => ({
      deskId,
      deskName,
      feePct,
      feeAmount,
    })),
    ineligible,
  };
}

const collator = new Intl.Collator('en');

export function byName(a: string, b: string): number {
  return collator.compare(a, b);
}

/** The reasons as part of a sentence, for messages. */
export const REASON_WORDS: Record<IneligibilityReason, string> = {
  AMOUNT_BELOW_MIN: 'the amount is below its minimum',
  AMOUNT_ABOVE_MAX: 'the amount is above its maximum',
  CURRENCY_NOT_SUPPORTED: 'it does not trade this currency',
  JURISDICTION_OUTSIDE_PERIMETER: "it does not serve the client's jurisdiction",
  NO_AGREEMENT: 'we have no agreement with it',
  PAST_CUTOFF: 'it is closed for today or for the weekend',
  OPEN_LIMIT_REACHED: 'the open cases of both teams with it would exceed its limit',
};
