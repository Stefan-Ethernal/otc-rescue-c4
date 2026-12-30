import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { ClientDto, ImportResult, TeamDto, UserDto } from '../../shared/contract.js';
import { Roles } from '../auth/auth.guard.js';
import { CurrentUser, Now, TextBody } from '../common/request.js';
import { ClientsService } from './clients.service.js';

@Controller()
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get('clients')
  list(@CurrentUser() user: UserDto, @Now() now: Date): Promise<ClientDto[]> {
    return this.clients.list(user, now);
  }

  @Post('clients/import')
  @Roles('ADMIN')
  @HttpCode(200)
  import(@TextBody() text: string): Promise<ImportResult> {
    return this.clients.import(text);
  }

  /** Not part of `spec/api.md`: the user interface needs the names of the teams. */
  @Get('teams')
  teams(@CurrentUser() user: UserDto): Promise<TeamDto[]> {
    return this.clients.teams(user);
  }
}
