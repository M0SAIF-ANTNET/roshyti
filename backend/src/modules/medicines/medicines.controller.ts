import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateMedicineDto, MedicineSearchQueryDto, UpdateMedicineDto } from './dto/medicine.dto';
import { MedicinesService } from './medicines.service';

@ApiTags('medicines')
@Controller('medicines')
export class MedicinesController {
  constructor(private readonly medicines: MedicinesService) {}

  @Public()
  @Get()
  // The catalog is the same for everyone and changes rarely: let the CDN answer
  // repeat searches instead of provisioning a function for each one.
  @Header('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
  @ApiOperation({ summary: 'Search the catalog by brand, generic name, ingredient, manufacturer or identifier' })
  search(@Query() query: MedicineSearchQueryDto) {
    return this.medicines.search(query);
  }

  @Public()
  @Get(':id')
  @Header('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600')
  @ApiOperation({ summary: 'Medicine details' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.medicines.findOne(id);
  }

  @Public()
  @Get(':id/availability')
  // Stock moves, so this one is short-lived; the CDN still absorbs bursts.
  @Header('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120')
  @ApiOperation({ summary: 'Pharmacy offers with unreserved stock for this medicine' })
  availability(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.medicines.availability(id);
  }

  @ApiBearerAuth()
  @Roles(RoleName.ADMIN)
  @Post()
  @ApiOperation({ summary: 'Add a catalog entry (admin)' })
  create(@Body() dto: CreateMedicineDto) {
    return this.medicines.create(dto);
  }

  @ApiBearerAuth()
  @Roles(RoleName.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Edit a catalog entry (admin)' })
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateMedicineDto) {
    return this.medicines.update(id, dto);
  }

  @ApiBearerAuth()
  @Roles(RoleName.ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate a catalog entry (admin soft delete)' })
  deactivate(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.medicines.deactivate(id);
  }
}
