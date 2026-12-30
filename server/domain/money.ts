/** Money is held as a whole number of cents, percentages as hundredths of a percent. Never as a float. */

const MONEY = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

/** The cents of an amount like `"600000.5"`, or null when it is not one or is not more than zero. */
export function parseAmount(text: string): bigint | null {
  const match = MONEY.exec(text);
  if (!match) return null;
  const cents = toHundredths(match[1]!, match[2]);
  return cents > 0n ? cents : null;
}

/** Reads a number that this application or its database wrote. */
export function hundredths(text: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`Not a number with up to two decimals: ${text}`);
  return toHundredths(match[1]!, match[2]);
}

function toHundredths(whole: string, fraction = ''): bigint {
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

/** `240000n` becomes `"2400.00"`. */
export function formatHundredths(value: bigint): string {
  const digits = value.toString().padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** The fee in cents, rounded half up. */
export function feeOf(amountCents: bigint, feePctHundredths: bigint): bigint {
  return (amountCents * feePctHundredths + 5_000n) / 10_000n;
}
