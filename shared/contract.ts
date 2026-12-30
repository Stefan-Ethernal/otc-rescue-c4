/**
 * The shapes and names of `spec/api.md`, shared by the server and the user interface.
 * Other programs depend on them: change them only together with the specification.
 */
export const ROLES = ['TRADER', 'APPROVER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const SIDES = ['BUY', 'SELL'] as const;
export type Side = (typeof SIDES)[number];

export const ASSETS = ['BTC', 'ETH', 'USDC'] as const;
export type Asset = (typeof ASSETS)[number];

export const CASE_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PARTIALLY_SETTLED',
  'SETTLED',
  'CANCELLED',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export type CaseEventType =
  'CREATED' | 'APPROVED' | 'REJECTED' | 'SETTLED' | 'CANCELLED' | 'HANDED_OVER';

/** In the order in which they are always given. */
export const INELIGIBILITY_REASONS = [
  'AMOUNT_BELOW_MIN',
  'AMOUNT_ABOVE_MAX',
  'CURRENCY_NOT_SUPPORTED',
  'JURISDICTION_OUTSIDE_PERIMETER',
  'NO_AGREEMENT',
  'PAST_CUTOFF',
  'OPEN_LIMIT_REACHED',
] as const;
export type IneligibilityReason = (typeof INELIGIBILITY_REASONS)[number];

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_SIGNED_IN'
  | 'WRONG_CREDENTIALS'
  | 'FORBIDDEN'
  | 'OWN_CASE'
  | 'NOT_FOUND'
  | 'INVALID_STATE'
  | 'ALREADY_APPROVED'
  | 'ALREADY_OWNER'
  | 'CONSENT_EXPIRED'
  | 'DESK_INELIGIBLE'
  | 'SETTLEMENT_TOO_LARGE'
  | 'HAS_APPROVED'
  | 'IMPORT_INVALID'
  | 'TOO_MANY_ATTEMPTS'
  | 'INTERNAL_ERROR';

export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  teamId: string | null;
}

export interface TeamDto {
  id: string;
  name: string;
}

/** Somebody who works on the cases of a team. */
export interface TeamMemberDto {
  id: string;
  name: string;
  role: Role;
}

export interface FeeTierDto {
  upTo: string;
  feePct: string;
}

export interface DeskDto {
  id: string;
  name: string;
  min: string;
  max: string;
  currencies: string[];
  perimeter: string[];
  feeTiers: FeeTierDto[];
  hasAgreement: boolean;
  timezone: string;
  cutoff: string;
  openLimit: string;
}

export interface ClientDto {
  id: string;
  name: string;
  jurisdiction: string;
  consentExpiresOn: string;
  teamId: string;
  consentValid: boolean;
}

export interface TradeRequest {
  clientId: string;
  side: Side;
  asset: Asset;
  currency: string;
  amount: string;
}

export interface CreateCaseRequest extends TradeRequest {
  deskId: string;
  requestId: string;
}

export interface EligibleDesk {
  deskId: string;
  deskName: string;
  feePct: string;
  feeAmount: string;
}

export interface IneligibleDesk {
  deskId: string;
  deskName: string;
  reasons: IneligibilityReason[];
}

export interface EligibilityDto {
  asOf: string;
  eligible: EligibleDesk[];
  ineligible: IneligibleDesk[];
}

export interface PersonRef {
  id: string;
  name: string;
}

export interface CaseEventDto {
  type: CaseEventType;
  at: string;
  by: PersonRef;
  note: string | null;
}

export interface ApprovalDto {
  by: PersonRef;
  at: string;
}

export interface SettlementDto {
  amount: string;
  reference: string;
  at: string;
  by: PersonRef;
}

export interface HandoverDto {
  from: PersonRef;
  to: PersonRef;
  at: string;
  by: PersonRef;
  note: string | null;
}

export interface CaseSummaryDto {
  id: string;
  status: CaseStatus;
  teamId: string;
  clientId: string;
  clientName: string;
  side: Side;
  asset: Asset;
  currency: string;
  amount: string;
  deskId: string;
  deskName: string;
  feePct: string;
  feeAmount: string;
  createdAt: string;
  createdBy: PersonRef;
  owner: PersonRef;
  /** By the amount alone. A case approved under an older rule may have fewer approvals and is approved all the same. */
  approvalsNeeded: number;
  approvals: ApprovalDto[];
  settledAmount: string;
  settlements: SettlementDto[];
  /** Only there once the case was handed over. */
  handovers?: HandoverDto[];
}

export interface CaseDto extends CaseSummaryDto {
  events: CaseEventDto[];
}

export interface CasePage {
  items: CaseSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ImportResult {
  created: number;
  updated: number;
}

export interface ImportLineError {
  line: number;
  message: string;
}

/** An amount above this needs an approval, whatever the currency. */
export const APPROVAL_THRESHOLD = '500000.00';

/** An amount above this needs two approvals, by two people. */
export const SECOND_APPROVAL_THRESHOLD = '1500000.00';

/** The longest reason, reference or note a person may write. */
export const NOTE_MAX_LENGTH = 500;

export const IMPORT_HEADER = ['id', 'name', 'jurisdiction', 'consentExpiresOn', 'teamId'] as const;
export const IMPORT_MAX_CLIENTS = 1000;
