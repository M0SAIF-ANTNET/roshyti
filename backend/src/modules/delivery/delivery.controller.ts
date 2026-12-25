import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { DeliveryService } from './delivery.service';
import { AssignDeliveryTaskDto } from './dto/delivery.dto';

@ApiTags('delivery')
@ApiBearerAuth()
@Roles(RoleName.DELIVERY)
@Controller('delivery/tasks')
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get()
  @ApiOperation({ summary: 'My deliveries, plus the unclaimed legs of orders already out for delivery' })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.delivery.listTasks(user);
  }

  @Post(':id/claim')
  @ApiOperation({ summary: 'Take an unclaimed delivery' })
  claim(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.delivery.claim(user, id);
  }

  @Post(':id/pickup')
  @ApiOperation({ summary: 'Mark the parcel collected from the pharmacy' })
  pickup(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.delivery.pickup(user, id);
  }

  @Post(':id/deliver')
  @ApiOperation({ summary: 'Mark the delivery done (completes the order on its last leg)' })
  deliver(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.delivery.deliver(user, id);
  }

  @Post(':id/assign')
  @Roles(RoleName.ADMIN)
  @ApiOperation({ summary: 'Admin: assign a delivery to a courier by email' })
  assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignDeliveryTaskDto,
  ) {
    return this.delivery.assign(user, id, dto);
  }
}
