import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { CreateOptimizationRequestDto } from './dto/optimization.dto';
import { OptimizationService } from './optimization.service';

@ApiTags('optimization')
@ApiBearerAuth()
@Roles(RoleName.PATIENT)
@Controller('optimization')
export class OptimizationController {
  constructor(private readonly optimization: OptimizationService) {}

  @Post('requests')
  @ApiOperation({
    summary: 'Build a fulfillment plan set for a confirmed prescription (lowest cost, fastest, fewest pharmacies)',
    description:
      'Calls the optimization service over HTTP. Returns status INFEASIBLE with missing[] and reason when no plan exists; returns 503 when the solver is unreachable.',
  })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOptimizationRequestDto) {
    return this.optimization.create(user, dto);
  }

  @Get('requests/:id')
  @ApiOperation({ summary: 'One optimization request with its stored plans' })
  getRequest(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.optimization.getRequest(user, id);
  }

  @Get('requests/:id/plans')
  @ApiOperation({ summary: 'Plans produced by an optimization request' })
  listPlans(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.optimization.listPlans(user, id);
  }

  @Get('plans/:planId')
  @ApiOperation({ summary: 'One plan with per-pharmacy allocations' })
  getPlan(@CurrentUser() user: AuthenticatedUser, @Param('planId', new ParseUUIDPipe()) planId: string) {
    return this.optimization.getPlan(user, planId);
  }
}
