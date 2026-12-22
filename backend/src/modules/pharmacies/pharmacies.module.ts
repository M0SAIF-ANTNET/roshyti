import { Module } from '@nestjs/common';
import { PharmaciesController } from './pharmacies.controller';
import { PharmaciesService } from './pharmacies.service';
import { PharmacyContextService } from './pharmacy-context.service';

@Module({
  controllers: [PharmaciesController],
  providers: [PharmaciesService, PharmacyContextService],
  exports: [PharmaciesService, PharmacyContextService],
})
export class PharmaciesModule {}
