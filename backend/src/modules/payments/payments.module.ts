import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PharmaciesModule } from '../pharmacies/pharmacies.module';
import { MockPaymentProvider } from './mock-payment.provider';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymobProvider } from './paymob.provider';

@Module({
  imports: [NotificationsModule, PharmaciesModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymobProvider, MockPaymentProvider],
  exports: [PaymentsService],
})
export class PaymentsModule {}
