import { Injectable } from '@nestjs/common';
import type { TeamMemberDto, UserDto } from '../../shared/contract.js';
import { ApiError } from '../common/api-error.js';
import { type Db, PrismaService } from '../common/prisma.service.js';
import { visibleTo } from '../common/visibility.js';
import { byName } from '../domain/eligibility.js';

const member = { select: { id: true, name: true, role: true } } as const;

/** The people who work on the cases of a team: its traders and approvers. */
@Injectable()
export class TeamService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: UserDto): Promise<TeamMemberDto[]> {
    const members = await this.prisma.user.findMany({ where: this.colleagues(user), ...member });
    return members.sort((a, b) => byName(a.name, b.name) || byName(a.id, b.id));
  }

  async get(db: Db, id: string, user: UserDto): Promise<TeamMemberDto> {
    const found = await db.user.findFirst({ where: { ...this.colleagues(user), id }, ...member });
    if (!found) throw new ApiError('NOT_FOUND', 'There is no such person in your team.');
    return found;
  }

  private colleagues(user: UserDto) {
    return { ...visibleTo(user), role: { in: ['TRADER' as const, 'APPROVER' as const] } };
  }
}
