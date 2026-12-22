import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrdersModule } from '../orders/orders.module';
import { PharmaciesModule } from '../pharmacies/pharmacies.module';
import { PrescriptionsModule } from '../prescriptions/prescriptions.module';
import { PharmacyPortalController } from './pharmacy-portal.controller';
import { PharmacyPortalService } from './pharmacy-portal.service';

@Module({
  imports: [PharmaciesModule, InventoryModule, OrdersModule, NotificationsModule, PrescriptionsModule],
  controllers: [PharmacyPortalController],
  providers: [PharmacyPortalService],
})
export class PharmacyPortalModule {}
