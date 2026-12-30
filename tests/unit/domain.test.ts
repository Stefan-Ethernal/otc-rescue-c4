import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isCalendarDay, isConsentValid } from '../../server/domain/consent';
import { approvalsNeeded, compareDesks, reasonsAgainst } from '../../server/domain/eligibility';
import { feeOf, formatHundredths, parseAmount } from '../../server/domain/money';
import { parseIsoTime } from '../../server/domain/time';
import type { DeskDto } from '../../shared/contract';

const seed = JSON.parse(readFileSync('spec/seed.json', 'utf8')) as { desks: DeskDto[] };
const desk = (id: string) => seed.desks.find((d) => d.id === `desk-${id}`)!;
const cents = (amount: string) => parseAmount(amount)!;
const NOW = new Date('2027-03-10T09:00:00Z');

describe('money', () => {
  it.each([
    ['600000', '600000.00'],
    ['600000.5', '600000.50'],
    ['0.01', '0.01'],
    ['999999999999.99', '999999999999.99'],
  ])('reads %s', (typed, shown) => expect(formatHundredths(cents(typed))).toBe(shown));

  it.each([
    '',
    '0',
    '0.00',
    '-1',
    '+1',
    '1.',
    '.5',
    '1.234',
    '1e3',
    '1,000',
    ' 1',
    '1\n',
    '1234567890123',
    '١',
  ])('refuses %j', (typed) => expect(parseAmount(typed)).toBeNull());

  it('rounds the fee half up', () => {
    expect(feeOf(cents('1.00'), 50n)).toBe(1n); // 0.005
    expect(feeOf(cents('0.99'), 50n)).toBe(0n); // 0.00495
    expect(feeOf(cents('100001.00'), 50n)).toBe(50001n); // 500.005
    expect(feeOf(cents('600000.00'), 40n)).toBe(240000n);
  });

  it('asks for one approval above 500,000.00 and for two above 1,500,000.00', () => {
    expect(approvalsNeeded(cents('500000.00'))).toBe(0);
    expect(approvalsNeeded(cents('500000.01'))).toBe(1);
    expect(approvalsNeeded(cents('1500000.00'))).toBe(1);
    expect(approvalsNeeded(cents('1500000.01'))).toBe(2);
  });
});

describe('the reasons against a desk', () => {
  const reasons = (
    id: string,
    changes: {
      amount?: string;
      currency?: string;
      jurisdiction?: string;
      open?: string;
      at?: string;
    } = {},
  ) => {
    const { amount = '300000', currency = 'EUR', jurisdiction = 'DE', open, at } = changes;
    return reasonsAgainst(
      desk(id),
      { amountCents: cents(amount), currency, jurisdiction },
      open ? cents(open) : 0n,
      at ? new Date(at) : NOW,
    );
  };

  it('allows exactly min, max and the limit, and nothing beyond', () => {
    expect(reasons('quarry', { amount: '100000' })).toEqual([]);
    expect(reasons('quarry', { amount: '99999.99' })).toEqual(['AMOUNT_BELOW_MIN']);
    expect(reasons('quarry', { amount: '4000000' })).toEqual([]);
    expect(reasons('quarry', { amount: '4000000.01' })).toEqual(['AMOUNT_ABOVE_MAX']);
    expect(reasons('tidewater', { open: '2700000' })).toEqual([]);
    expect(reasons('tidewater', { open: '2700000.01' })).toEqual(['OPEN_LIMIT_REACHED']);
  });

  it('gives every reason, in the order of the specification', () => {
    expect(
      reasons('larkspur', {
        amount: '1',
        currency: 'GBP',
        jurisdiction: 'JP',
        open: '5000000',
        at: '2027-03-13T12:00:00Z',
      }),
    ).toEqual([
      'AMOUNT_BELOW_MIN',
      'CURRENCY_NOT_SUPPORTED',
      'JURISDICTION_OUTSIDE_PERIMETER',
      'NO_AGREEMENT',
      'PAST_CUTOFF',
      'OPEN_LIMIT_REACHED',
    ]);
  });

  it.each([
    ['just before the cutoff in Berlin', 'quarry', '2027-03-10T15:59:59.999Z', false],
    ['at the cutoff in Berlin', 'quarry', '2027-03-10T16:00:00Z', true],
    ['an hour earlier in UTC in summer', 'quarry', '2027-07-07T15:00:00Z', true],
    ['before that in summer', 'quarry', '2027-07-07T14:59:00Z', false],
    ['at half past', 'tidewater', '2027-03-10T16:30:00Z', true],
    ['before half past', 'tidewater', '2027-03-10T16:29:00Z', false],
    ['Sunday in UTC, Monday morning in Singapore', 'ironwood', '2027-03-14T22:00:00Z', false],
    ['Saturday in Singapore, Friday in UTC', 'ironwood', '2027-03-12T16:30:00Z', true],
    ['Friday evening in New York, Saturday in UTC', 'saltmarsh', '2027-03-13T01:00:00Z', true],
    ['just after midnight on a weekday', 'quarry', '2027-03-09T23:00:00Z', false],
    ['Sunday morning', 'quarry', '2027-03-14T09:00:00Z', true],
  ])('%s', (_, id, at, isPast) => {
    expect(reasons(id, { at })).toEqual(isPast ? ['PAST_CUTOFF'] : []);
  });
});

describe('comparing the desks', () => {
  const compare = (amount: string, currency = 'EUR', jurisdiction = 'DE') =>
    compareDesks(
      seed.desks,
      { amountCents: cents(amount), currency, jurisdiction },
      new Map(),
      NOW,
    );

  it('puts the cheapest first and the others by name', () => {
    const { eligible, ineligible } = compare('600000');
    expect(eligible.map((d) => [d.deskId, d.feePct, d.feeAmount])).toEqual([
      ['desk-saltmarsh', '0.35', '2100.00'],
      ['desk-ironwood', '0.40', '2400.00'],
      ['desk-quarry', '0.40', '2400.00'],
      ['desk-tidewater', '0.45', '2700.00'],
    ]);
    expect(ineligible).toEqual([
      { deskId: 'desk-larkspur', deskName: 'Larkspur Trading House', reasons: ['NO_AGREEMENT'] },
    ]);
    expect(compare('1').ineligible.map((d) => d.deskName)).toEqual([
      'Ironwood Settlement',
      'Larkspur Trading House',
      'Quarry Lane Markets',
      'Saltmarsh Brokerage',
      'Tidewater Exchange',
    ]);
  });

  it('applies one tier to the whole amount, up to and including its end', () => {
    const quarry = (amount: string) =>
      compare(amount, 'EUR', 'FR').eligible.find((d) => d.deskId === 'desk-quarry');
    expect(quarry('500000')).toMatchObject({ feePct: '0.50', feeAmount: '2500.00' });
    expect(quarry('500000.01')).toMatchObject({ feePct: '0.40', feeAmount: '2000.00' });
  });
});

describe('days and times', () => {
  it('lets a consent hold through its last day in UTC', () => {
    expect(isConsentValid('2027-03-10', new Date('2027-03-10T23:59:59.999Z'))).toBe(true);
    expect(isConsentValid('2027-03-10', new Date('2027-03-11T00:00:00Z'))).toBe(false);
  });

  it('knows the calendar', () => {
    expect(isCalendarDay('2028-02-29')).toBe(true);
    for (const day of ['2027-02-29', '2027-13-01', '2027-3-1', '0000-01-01', '2027-01-01T00:00Z']) {
      expect(isCalendarDay(day)).toBe(false);
    }
  });

  it.each([
    ['2027-03-10T09:00:00Z', '2027-03-10T09:00:00.000Z'],
    ['2027-03-10T09:00:00.123456+01:00', '2027-03-10T08:00:00.123Z'],
    ['2027-03-10T00:30-05:30', '2027-03-10T06:00:00.000Z'],
  ])('reads %s', (text, iso) => expect(parseIsoTime(text)?.toISOString()).toBe(iso));

  it.each([
    '',
    'now',
    '2027-03-10',
    '2027-03-10T09:00:00',
    '2027-02-30T09:00:00Z',
    '2027-03-10T25:00:00Z',
    '1804669200',
  ])('refuses %j as a time', (text) => expect(parseIsoTime(text)).toBeNull());
});
