import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { DoctorContextService, DoctorsService } from './doctors.service';
import { DoctorsController } from './doctors.controller';

@Module({
  imports: [NotificationsModule],
  controllers: [DoctorsController],
  providers: [DoctorContextService, DoctorsService],
  exports: [DoctorContextService, DoctorsService],
})
export class DoctorsModule {}
