import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DoctorStatus, PharmacyStatus, RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { AdminService } from './admin.service';
import { AdminDoctorQueryDto, DoctorDecisionDto } from '../doctors/dto/doctor.dto';
import {
  AdminInventoryQueryDto,
  AdminOrderQueryDto,
  AdminPharmacyQueryDto,
  AdminUpdateUserDto,
  AdminUserQueryDto,
  AuditLogQueryDto,
  ConfigUpsertDto,
  SuspendPharmacyDto,
} from './dto/admin.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(RoleName.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('analytics')
  @ApiOperation({ summary: 'Platform analytics: users, orders, revenue, pharmacies, inventory health' })
  analytics() {
    return this.admin.analytics();
  }

  @Get('users')
  @ApiOperation({ summary: 'List platform users' })
  listUsers(@Query() query: AdminUserQueryDto) {
    return this.admin.listUsers(query);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Activate or suspend a user, or correct their name' })
  updateUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.admin.updateUser(user.id, id, dto);
  }

  @Get('pharmacies')
  @ApiOperation({ summary: 'List pharmacies with their approval state' })
  listPharmacies(@Query() query: AdminPharmacyQueryDto) {
    return this.admin.listPharmacies(query);
  }

  @Post('pharmacies/:id/approve')
  @ApiOperation({ summary: 'Approve a pending pharmacy' })
  approve(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.admin.setPharmacyStatus(user.id, id, PharmacyStatus.APPROVED);
  }

  @Post('pharmacies/:id/reject')
  @ApiOperation({ summary: 'Reject a pending pharmacy' })
  reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SuspendPharmacyDto,
  ) {
    return this.admin.setPharmacyStatus(user.id, id, PharmacyStatus.REJECTED, dto.reason);
  }

  @Post('pharmacies/:id/suspend')
  @ApiOperation({ summary: 'Suspend an approved pharmacy' })
  suspend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SuspendPharmacyDto,
  ) {
    return this.admin.setPharmacyStatus(user.id, id, PharmacyStatus.SUSPENDED, dto.reason);
  }


  @Get('doctors')
  @ApiOperation({ summary: 'List doctor accounts with their verification state' })
  listDoctors(@Query() query: AdminDoctorQueryDto) {
    return this.admin.listDoctors(query);
  }

  @Post('doctors/:id/approve')
  @ApiOperation({ summary: 'Approve a pending doctor account' })
  approveDoctor(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.admin.setDoctorStatus(user.id, id, DoctorStatus.APPROVED);
  }

  @Post('doctors/:id/reject')
  @ApiOperation({ summary: 'Reject a pending doctor account' })
  rejectDoctor(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DoctorDecisionDto,
  ) {
    return this.admin.setDoctorStatus(user.id, id, DoctorStatus.REJECTED, dto.reason);
  }

  @Post('doctors/:id/suspend')
  @ApiOperation({ summary: 'Suspend an approved doctor account' })
  suspendDoctor(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DoctorDecisionDto,
  ) {
    return this.admin.setDoctorStatus(user.id, id, DoctorStatus.SUSPENDED, dto.reason);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Review orders across the platform' })
  listOrders(@Query() query: AdminOrderQueryDto) {
    return this.admin.listOrders(query);
  }

  @Get('inventory')
  @ApiOperation({ summary: 'Monitor inventory across pharmacies' })
  listInventory(@Query() query: AdminInventoryQueryDto) {
    return this.admin.listInventory(query);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Audit trail' })
  auditLogs(@Query() query: AuditLogQueryDto) {
    return this.admin.auditLogs(query);
  }

  @Get('config')
  @ApiOperation({ summary: 'Platform configuration and effective business rules' })
  getConfig() {
    return this.admin.getConfig();
  }

  @Put('config')
  @ApiOperation({ summary: 'Upsert one platform configuration value' })
  setConfig(@CurrentUser() user: AuthenticatedUser, @Body() dto: ConfigUpsertDto) {
    return this.admin.setConfig(user.id, dto);
  }
}
