/** The calendar day in UTC, `YYYY-MM-DD`. */
export function utcDay(time: Date): string {
  return time.toISOString().slice(0, 10);
}

/** A consent holds through the whole day it expires on, in UTC. */
export function isConsentValid(consentExpiresOn: string, now: Date): boolean {
  return utcDay(now) <= consentExpiresOn;
}

/** Whether the text is a day that exists, `YYYY-MM-DD`. */
export function isCalendarDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith('0000')) return false;
  const time = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(time.getTime()) && utcDay(time) === text;
}
