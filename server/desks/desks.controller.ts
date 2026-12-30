import { Controller, Get } from '@nestjs/common';
import type { DeskDto } from '../../shared/contract.js';
import { DesksService } from './desks.service.js';

@Controller('desks')
export class DesksController {
  constructor(private readonly desks: DesksService) {}

  @Get()
  list(): Promise<DeskDto[]> {
    return this.desks.list();
  }
}
