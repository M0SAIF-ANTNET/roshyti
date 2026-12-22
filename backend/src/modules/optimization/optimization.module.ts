import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrescriptionsModule } from '../prescriptions/prescriptions.module';
import { OptimizationClient } from './optimization-client.service';
import { OptimizationController } from './optimization.controller';
import { OptimizationService } from './optimization.service';

@Module({
  imports: [NotificationsModule, PrescriptionsModule],
  controllers: [OptimizationController],
  providers: [OptimizationService, OptimizationClient],
  exports: [OptimizationService],
})
export class OptimizationModule {}
