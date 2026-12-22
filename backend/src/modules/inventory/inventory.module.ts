import { Module } from '@nestjs/common';
import { PharmaciesModule } from '../pharmacies/pharmacies.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [PharmaciesModule],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
