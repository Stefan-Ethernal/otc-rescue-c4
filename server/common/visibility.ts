import type { UserDto } from '../../shared/contract.js';

/**
 * The part of a query that keeps a person to their own team. An administrator sees both teams. Every query for clients
 * or cases on someone's behalf must contain it.
 */
export function visibleTo(user: UserDto): { teamId?: string } {
  if (user.role === 'ADMIN') return {};
  if (!user.teamId) throw new Error(`${user.id} has no team`);
  return { teamId: user.teamId };
}
