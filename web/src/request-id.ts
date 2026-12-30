import type { TradeRequest } from '../../shared/contract';

/**
 * The `requestId` of a confirmation. It is kept until the server has answered with a case, even when the page is
 * reloaded in between: when the answer got lost, confirming the same trade again finds the case instead of creating a
 * second one.
 */
const keyOf = (userId: string, request: TradeRequest & { deskId: string }) =>
  `request-id:${JSON.stringify([
    userId,
    request.clientId,
    request.side,
    request.asset,
    request.currency,
    request.amount,
    request.deskId,
  ])}`;

export function requestIdFor(userId: string, request: TradeRequest & { deskId: string }): string {
  const key = keyOf(userId, request);
  const kept = sessionStorage.getItem(key);
  if (kept) return kept;
  const id = newUuid();
  sessionStorage.setItem(key, id);
  return id;
}

export function forgetRequestId(userId: string, request: TradeRequest & { deskId: string }): void {
  sessionStorage.removeItem(keyOf(userId, request));
}

/** Not `crypto.randomUUID`: browsers offer that only over HTTPS and on localhost. */
function newUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
