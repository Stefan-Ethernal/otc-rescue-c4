import { Controller, Get } from '@nestjs/common';
import type { TeamMemberDto, UserDto } from '../../shared/contract.js';
import { Roles } from '../auth/auth.guard.js';
import { CurrentUser } from '../common/request.js';
import { TeamService } from './team.service.js';

@Controller('team')
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  @Roles('TRADER', 'APPROVER')
  list(@CurrentUser() user: UserDto): Promise<TeamMemberDto[]> {
    return this.team.list(user);
  }
}
