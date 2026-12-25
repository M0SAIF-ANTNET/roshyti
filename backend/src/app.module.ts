import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './common/audit/audit.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { HealthModule } from './health/health.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DeliveryModule } from './modules/delivery/delivery.module';
import { DoctorsModule } from './modules/doctors/doctors.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { MedicinesModule } from './modules/medicines/medicines.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OptimizationModule } from './modules/optimization/optimization.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PharmaciesModule } from './modules/pharmacies/pharmacies.module';
import { PharmacyPortalModule } from './modules/pharmacy-portal/pharmacy-portal.module';
import { PlatformModule } from './modules/platform/platform.module';
import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'], cache: true }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 240 }]),
    PrismaModule,
    AuditModule,
    PlatformModule,
    HealthModule,
    AuthModule,
    CustomersModule,
    MedicinesModule,
    PharmaciesModule,
    InventoryModule,
    PrescriptionsModule,
    DoctorsModule,
    OptimizationModule,
    OrdersModule,
    PaymentsModule,
    PharmacyPortalModule,
    DeliveryModule,
    AdminModule,
    NotificationsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
