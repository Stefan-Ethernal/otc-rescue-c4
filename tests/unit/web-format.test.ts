import { expect, it } from 'vitest';
import { formatAmount, parseTypedAmount } from '../../web/src/format';

it('groups the thousands', () => {
  expect(formatAmount('999999999999.99')).toBe('999,999,999,999.99');
  expect(formatAmount('100.5')).toBe('100.50');
});

it.each([
  ['600000', '600000'],
  [' 600,000.50 ', '600000.50'],
  ['1 250 000', '1250000'],
])('takes %j for %s', (typed, amount) => expect(parseTypedAmount(typed)).toBe(amount));

// Dropping the comma would multiply the first of these by a hundred.
it.each(['600,50', '600.000,50', '1,00,000', '0', '', 'abc', '1234567890123', '1,000 000'])(
  'does not guess what %j means',
  (typed) => expect(parseTypedAmount(typed)).toBeNull(),
);
