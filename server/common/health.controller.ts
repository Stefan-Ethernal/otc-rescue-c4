import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/auth.guard.js';
import { PrismaService } from './prisma.service.js';

/** For whatever watches over the server: it answers 200 only when the database answers too. */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Public()
  async check(): Promise<{ status: 'ok' }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
