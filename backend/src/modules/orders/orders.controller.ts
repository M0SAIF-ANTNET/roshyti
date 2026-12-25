import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { CancelOrderDto, CreateOrderDto, CreateStoreOrderDto, OrderListQueryDto } from './dto/order.dto';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@ApiBearerAuth()
@Roles(RoleName.PATIENT)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Create an order from a chosen fulfillment plan (reserves stock atomically)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user, dto);
  }

  @Post('store')
  @ApiOperation({ summary: 'Place an order from one pharmacy store page (reserves stock atomically)' })
  createFromStore(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStoreOrderDto) {
    return this.orders.createFromStore(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My orders' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: OrderListQueryDto) {
    return this.orders.list(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Order detail with allocations, payments and status timeline' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.orders.findOne(user, id);
  }

  @Get(':id/timeline')
  @ApiOperation({ summary: 'Status timeline for one order' })
  timeline(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.orders.timeline(user, id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel an order inside the configured cancellation window (releases stock)' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.orders.cancel(user, id, dto);
  }

  @Post(':id/payment')
  @ApiOperation({ summary: 'Charge the mock payment provider for a card order' })
  pay(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.orders.pay(user, id);
  }
}
