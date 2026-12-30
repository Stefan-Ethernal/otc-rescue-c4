const ISO_TIME =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(?:Z|([+-])(\d{2}):?(\d{2})?)$/;

/** Reads an ISO 8601 time with an offset, strictly; null when the text is anything else. */
export function parseIsoTime(text: string): Date | null {
  const match = ISO_TIME.exec(text);
  if (!match) return null;
  const [, day, hour, minute, second = '00', fraction = '', sign, offsetHour, offsetMinute] = match;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
  if (Number(offsetHour ?? 0) > 23 || Number(offsetMinute ?? 0) > 59) return null;

  const millis = fraction.slice(0, 3).padEnd(3, '0');
  const local = new Date(`${day}T${hour}:${minute}:${second}.${millis}Z`);
  // `Date` turns 30 February into 1 March; such a day does not exist.
  if (Number.isNaN(local.getTime()) || local.toISOString().slice(0, 10) !== day) return null;

  const offset = (Number(offsetHour ?? 0) * 60 + Number(offsetMinute ?? 0)) * 60_000;
  const time = new Date(local.getTime() - (sign === '-' ? -offset : offset));
  // The database and the API can only write four-digit years, and that has to hold some hours before this time as well.
  const year = time.getUTCFullYear();
  return year >= 2 && year <= 9999 ? time : null;
}
