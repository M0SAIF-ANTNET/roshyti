import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import {
  CheckPrescriptionDto,
  PharmacyOrderListQueryDto,
  RejectAllocationDto,
  UpdatePharmacyOrderStatusDto,
} from '../orders/dto/order.dto';
import { PharmacyPortalService } from './pharmacy-portal.service';

@ApiTags('pharmacy-portal')
@ApiBearerAuth()
@Roles(RoleName.PHARMACY)
@Controller('pharmacy/orders')
export class PharmacyPortalController {
  constructor(private readonly portal: PharmacyPortalService) {}

  @Get()
  @ApiOperation({ summary: 'Orders allocated to my pharmacy' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: PharmacyOrderListQueryDto) {
    return this.portal.listOrders(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One allocated order, scoped to my pharmacy lines only' })
  getOrder(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.portal.getOrder(user, id);
  }

  @Post(':id/confirm')
  @ApiOperation({ summary: 'Confirm the allocated items' })
  confirm(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.portal.confirm(user, id);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject the allocated items with a reason (releases their stock)' })
  reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectAllocationDto,
  ) {
    return this.portal.reject(user, id, dto);
  }


  @Post(':id/prescription-check')
  @ApiOperation({
    summary: 'Record that this pharmacy checked the prescription document for an order',
    description:
      'Required before the allocation can move to ready or completed. The response also reports whether the electronic signature still verifies.',
  })
  checkPrescription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CheckPrescriptionDto,
  ) {
    return this.portal.checkPrescription(user, id, dto);
  }

  @Post(':id/status')
  @ApiOperation({ summary: 'Advance the order: PROCESSING, READY_FOR_PICKUP, OUT_FOR_DELIVERY or COMPLETED' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePharmacyOrderStatusDto,
  ) {
    return this.portal.updateStatus(user, id, dto);
  }
}
