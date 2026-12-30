/** `"600000.00"` and `EUR` become `EUR 600,000.00`. Works on the digits, so that no amount is ever rounded. */
export function formatMoney(amount: string, currency: string): string {
  return `${currency}\u00A0${formatAmount(amount)}`;
}

export function formatAmount(amount: string): string {
  const [whole = '', fraction = ''] = amount.split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${fraction.padEnd(2, '0')}`;
}

/** Money is compared and subtracted in whole cents, never as a float. */
export function centsOf(amount: string): bigint {
  return BigInt(formatAmount(amount).replace(/[,.]/g, ''));
}

/** What is left of an amount, in the form of the API: `"600000.00"` less `"250000.00"` is `"350000.00"`. */
export function amountLeft(amount: string, settled: string): string {
  const digits = (centsOf(amount) - centsOf(settled)).toString().padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/**
 * What a person typed as an amount, in the form of the API, or null. Commas and spaces are taken only where they
 * separate thousands: ignoring them elsewhere would turn `600,50` into sixty thousand.
 */
export function parseTypedAmount(typed: string): string | null {
  const text = typed.trim();
  const isGrouped = /^\d{1,3}(?:([, \u00A0])\d{3})(?:\1\d{3})*(?:\.\d{1,2})?$/.test(text);
  const plain = isGrouped ? text.replace(/[, \u00A0]/g, '') : text;
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(plain) || !/[1-9]/.test(plain)) return null;
  return plain;
}

const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** All times are shown in UTC: people in different places talk about the same case. */
export function formatTime(iso: string): string {
  return `${time.format(new Date(iso))} UTC`;
}

export function formatDay(isoDay: string): string {
  return day.format(new Date(isoDay));
}
