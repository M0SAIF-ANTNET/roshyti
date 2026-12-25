import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Get('payments/config')
  @ApiOperation({ summary: 'Which payment modes the platform currently offers (test or live)' })
  config() {
    return this.payments.config();
  }

  @ApiBearerAuth()
  @Roles(RoleName.PATIENT)
  @Post('orders/:id/payment/start')
  @ApiOperation({ summary: 'Start a hosted card or wallet checkout for an unpaid order' })
  start(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.payments.startCheckout(user.id, id);
  }

  @Public()
  @Post('payments/paymob/callback')
  @ApiOperation({ summary: 'Paymob transaction callback (HMAC verified)' })
  callback(@Body() body: Record<string, unknown>, @Query('hmac') hmac?: string) {
    return this.payments.handleCallback(body, hmac);
  }

  @Public()
  @Get('payments/paymob/callback')
  @ApiOperation({ summary: 'Paymob browser redirect (HMAC verified)' })
  redirect(@Query() query: Record<string, string>) {
    return this.payments.handleCallback(query, query.hmac);
  }
}
