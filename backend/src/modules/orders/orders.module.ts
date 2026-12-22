import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrescriptionsModule } from '../prescriptions/prescriptions.module';
import { MockPaymentProvider } from './mock-payment.provider';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [InventoryModule, NotificationsModule, PrescriptionsModule],
  controllers: [OrdersController],
  providers: [OrdersService, MockPaymentProvider],
  exports: [OrdersService, MockPaymentProvider],
})
export class OrdersModule {}
