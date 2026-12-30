import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { SessionController } from './auth/session.controller.js';
import { CaseQueriesService } from './cases/case-queries.service.js';
import { CasesController } from './cases/cases.controller.js';
import { CasesService } from './cases/cases.service.js';
import { ClientsController } from './clients/clients.controller.js';
import { ClientsService } from './clients/clients.service.js';
import { ErrorFilter } from './common/error.filter.js';
import { HealthController } from './common/health.controller.js';
import { PrismaService } from './common/prisma.service.js';
import { DesksController } from './desks/desks.controller.js';
import { DesksService } from './desks/desks.service.js';
import { TeamController } from './team/team.controller.js';
import { TeamService } from './team/team.service.js';

@Module({
  controllers: [
    SessionController,
    DesksController,
    ClientsController,
    CasesController,
    TeamController,
    HealthController,
  ],
  providers: [
    PrismaService,
    AuthService,
    DesksService,
    ClientsService,
    TeamService,
    CasesService,
    CaseQueriesService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
