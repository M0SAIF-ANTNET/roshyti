import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness and database connectivity probe' })
  async check() {
    const database = await this.prisma.ping();
    const diagnostics = this.prisma.diagnostics();
    return {
      status: database ? 'ok' : 'degraded',
      service: 'roshyti-api',
      database,
      databaseUrlSource: diagnostics.urlSource ?? null,
      databaseHost: diagnostics.host ?? null,
      databaseError: diagnostics.error ?? null,
      timestamp: new Date().toISOString(),
    };
  }
}
