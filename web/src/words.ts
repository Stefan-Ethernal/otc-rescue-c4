import type {
  CaseEventType,
  CaseStatus,
  DeskDto,
  IneligibilityReason,
  Role,
} from '../../shared/contract';
import { formatMoney } from './format';

export const ROLE_WORDS: Record<Role, string> = {
  TRADER: 'Trader',
  APPROVER: 'Approver',
  ADMIN: 'Administrator',
};

export const STATUS_WORDS: Record<CaseStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  PARTIALLY_SETTLED: 'Partially settled',
  SETTLED: 'Settled',
  CANCELLED: 'Cancelled',
};

export const EVENT_WORDS: Record<CaseEventType, string> = {
  CREATED: 'Created',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SETTLED: 'Settled',
  CANCELLED: 'Cancelled',
  HANDED_OVER: 'Handed over',
};

/** Names as a person lists them: `Nadia Berg and Noah Vance`. */
export const listNames = (names: string[]): string =>
  new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);

/** Why the desk cannot take the trade, as a sentence with the desk's own numbers. */
export function reasonSentence(
  reason: IneligibilityReason,
  desk: DeskDto | undefined,
  trade: { currency: string; jurisdiction: string | undefined },
): string {
  const { currency, jurisdiction } = trade;
  switch (reason) {
    case 'AMOUNT_BELOW_MIN':
      return desk
        ? `The amount is below the desk's minimum of ${formatMoney(desk.min, currency)}.`
        : "The amount is below the desk's minimum.";
    case 'AMOUNT_ABOVE_MAX':
      return desk
        ? `The amount is above the desk's maximum of ${formatMoney(desk.max, currency)}.`
        : "The amount is above the desk's maximum.";
    case 'CURRENCY_NOT_SUPPORTED':
      return `The desk does not trade ${currency}${desk ? `, only ${desk.currencies.join(', ')}` : ''}.`;
    case 'JURISDICTION_OUTSIDE_PERIMETER':
      return `The desk does not serve clients in ${jurisdiction ?? "the client's jurisdiction"}${desk ? `, only in ${desk.perimeter.join(', ')}` : ''}.`;
    case 'NO_AGREEMENT':
      return 'We have no agreement with the desk.';
    case 'PAST_CUTOFF':
      return `The desk is closed now. It takes trades Monday to Friday${desk ? ` until ${desk.cutoff}, ${cityOf(desk.timezone)} time` : ''}.`;
    case 'OPEN_LIMIT_REACHED':
      return `With this trade, our open cases with the desk would exceed its limit${desk ? ` of ${formatMoney(desk.openLimit, currency)}` : ''}. The open cases of both teams count together.`;
  }
}

function cityOf(timezone: string): string {
  return timezone.split('/').at(-1)!.replaceAll('_', ' ');
}
