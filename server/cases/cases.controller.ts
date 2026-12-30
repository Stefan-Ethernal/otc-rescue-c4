import { Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import type { CaseDto, CasePage, EligibilityDto, UserDto } from '../../shared/contract.js';
import { Roles } from '../auth/auth.guard.js';
import { CurrentUser, JsonBody, Now, PathId, ValidQuery } from '../common/request.js';
import { utcDay } from '../domain/consent.js';
import { CaseQueriesService } from './case-queries.service.js';
import {
  cancelRequest,
  type CaseFilter,
  caseFilter,
  type CaseListQuery,
  caseListQuery,
  type CreateCaseBody,
  createCaseRequest,
  type HandoverBody,
  handoverRequest,
  rejectRequest,
  settleRequest,
  type TradeRequestBody,
  tradeRequest,
} from './case.schemas.js';
import { CasesService } from './cases.service.js';

@Controller()
export class CasesController {
  constructor(
    private readonly cases: CasesService,
    private readonly queries: CaseQueriesService,
  ) {}

  @Post('eligibility')
  @Roles('TRADER', 'APPROVER')
  @HttpCode(200)
  findDesks(
    @CurrentUser() user: UserDto,
    @JsonBody(tradeRequest) body: TradeRequestBody,
    @Now() now: Date,
  ): Promise<EligibilityDto> {
    return this.cases.findDesks(body, user, now);
  }

  @Post('cases')
  @Roles('TRADER', 'APPROVER')
  async create(
    @CurrentUser() user: UserDto,
    @JsonBody(createCaseRequest) body: CreateCaseBody,
    @Now() now: Date,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CaseDto> {
    const result = await this.cases.create(body, user, now);
    response.status(result.isNew ? 201 : 200);
    return result.case;
  }

  @Get('cases')
  list(
    @CurrentUser() user: UserDto,
    @ValidQuery(caseListQuery) query: CaseListQuery,
  ): Promise<CasePage> {
    return this.queries.list(query, user);
  }

  @Get('cases/export')
  async export(
    @CurrentUser() user: UserDto,
    @ValidQuery(caseFilter) filter: CaseFilter,
    @Now() now: Date,
    @Res() response: Response,
  ): Promise<void> {
    const csv = await this.queries.exportCsv(filter, user);
    response
      .type('text/csv')
      .attachment(`cases-${utcDay(now)}.csv`)
      .send(csv);
  }

  @Get('cases/:id')
  get(@PathId() id: string, @CurrentUser() user: UserDto): Promise<CaseDto> {
    return this.queries.get(id, user);
  }

  @Post('cases/:id/approve')
  @Roles('APPROVER')
  @HttpCode(200)
  approve(@PathId() id: string, @CurrentUser() user: UserDto, @Now() now: Date): Promise<CaseDto> {
    return this.cases.approve(id, user, now);
  }

  @Post('cases/:id/reject')
  @Roles('APPROVER')
  @HttpCode(200)
  reject(
    @PathId() id: string,
    @CurrentUser() user: UserDto,
    @JsonBody(rejectRequest) body: z.output<typeof rejectRequest>,
    @Now() now: Date,
  ): Promise<CaseDto> {
    return this.cases.reject(id, body.reason, user, now);
  }

  @Post('cases/:id/settle')
  @Roles('TRADER', 'APPROVER')
  @HttpCode(200)
  settle(
    @PathId() id: string,
    @CurrentUser() user: UserDto,
    @JsonBody(settleRequest) body: z.output<typeof settleRequest>,
    @Now() now: Date,
  ): Promise<CaseDto> {
    return this.cases.settle(id, body, user, now);
  }

  @Post('cases/:id/cancel')
  @Roles('TRADER', 'APPROVER')
  @HttpCode(200)
  cancel(
    @PathId() id: string,
    @CurrentUser() user: UserDto,
    @JsonBody(cancelRequest) body: z.output<typeof cancelRequest>,
    @Now() now: Date,
  ): Promise<CaseDto> {
    return this.cases.cancel(id, body.reason ?? null, user, now);
  }

  @Post('cases/:id/handover')
  @Roles('TRADER', 'APPROVER')
  @HttpCode(200)
  handOver(
    @PathId() id: string,
    @CurrentUser() user: UserDto,
    @JsonBody(handoverRequest) body: HandoverBody,
    @Now() now: Date,
  ): Promise<CaseDto> {
    return this.cases.handOver(id, body, user, now);
  }
}
