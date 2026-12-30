import { z } from 'zod';
import { ASSETS, CASE_STATUSES, NOTE_MAX_LENGTH, SIDES } from '../../shared/contract.js';
import { storableText } from '../common/text.js';
import { parseAmount } from '../domain/money.js';

const id = storableText.min(1, 'is missing');

const amount = z
  .string('must be a text')
  .refine(
    (s) => parseAmount(s) !== null,
    'must be more than zero, with up to 12 digits and up to two decimals',
  );

export const tradeRequest = z.object({
  clientId: id,
  side: z.enum(SIDES, `must be one of ${SIDES.join(', ')}`),
  asset: z.enum(ASSETS, `must be one of ${ASSETS.join(', ')}`),
  currency: z.string('must be a text').regex(/^[A-Z]{3}$/, 'must be three capital letters'),
  amount,
});

export const createCaseRequest = tradeRequest.extend({
  deskId: id,
  requestId: z
    .string('must be a text')
    .regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, 'must be a UUID')
    .transform((s) => s.toLowerCase()),
});

const note = storableText
  .refine((s) => s.trim() !== '', 'must not be empty')
  .refine((s) => [...s].length <= NOTE_MAX_LENGTH, `may have up to ${NOTE_MAX_LENGTH} characters`);

export const rejectRequest = z.object({ reason: note });
export const settleRequest = z.object({ amount: amount.optional(), reference: note });
export const cancelRequest = z.object({ reason: note.optional() });

export const handoverRequest = z.object({ userId: id, note: note.optional() });

export const caseFilter = z.object({
  status: z.enum(CASE_STATUSES, `must be one of ${CASE_STATUSES.join(', ')}`).optional(),
  deskId: storableText.optional(),
  q: storableText.optional(),
  mine: z
    .enum(['true', 'false'], 'must be true or false')
    .transform((s) => s === 'true')
    .optional(),
});

const wholeNumber = z.string('must be a whole number').regex(/^\d+$/, 'must be a whole number');

export const caseListQuery = caseFilter.extend({
  page: wholeNumber
    .default('1')
    .transform(Number)
    .refine((n) => n >= 1, 'starts at 1'),
  pageSize: wholeNumber
    .default('20')
    .transform(Number)
    .refine((n) => n >= 1 && n <= 100, 'must be 1 to 100'),
});

export type TradeRequestBody = z.output<typeof tradeRequest>;
export type CreateCaseBody = z.output<typeof createCaseRequest>;
export type SettleBody = z.output<typeof settleRequest>;
export type HandoverBody = z.output<typeof handoverRequest>;
export type CaseFilter = z.output<typeof caseFilter>;
export type CaseListQuery = z.output<typeof caseListQuery>;
