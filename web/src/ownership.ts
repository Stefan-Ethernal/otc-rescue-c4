import type { CaseSummaryDto, PersonRef } from '../../shared/contract';

/** Everybody who owns the case or ever did, once each. None of them may approve or reject it. */
export function everOwners(c: CaseSummaryDto): PersonRef[] {
  const people = [c.createdBy, ...(c.handovers ?? []).map((h) => h.to)];
  return people.filter((p, index) => people.findIndex((other) => other.id === p.id) === index);
}

export const hasEverOwned = (c: CaseSummaryDto, userId: string): boolean =>
  everOwners(c).some((p) => p.id === userId);
