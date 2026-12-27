import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { PharmacyListQueryDto, PharmacyStoreQueryDto, ReplaceOperatingHoursDto, UpdatePharmacyDto } from './dto/pharmacy.dto';
import { PharmaciesService } from './pharmacies.service';

@ApiTags('pharmacies')
@Controller('pharmacies')
export class PharmaciesController {
  constructor(private readonly pharmacies: PharmaciesService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600')
  @ApiOperation({ summary: 'Public directory of approved pharmacies (optional distance filter)' })
  list(@Query() query: PharmacyListQueryDto) {
    return this.pharmacies.list(query);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PHARMACY)
  @Get('me')
  @ApiOperation({ summary: 'The pharmacy linked to the signed-in staff account' })
  getMine(@CurrentUser() user: AuthenticatedUser) {
    return this.pharmacies.getMine(user.id);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PHARMACY)
  @Patch('me')
  @ApiOperation({ summary: 'Update the pharmacy profile, delivery settings and service radius' })
  updateMine(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdatePharmacyDto) {
    return this.pharmacies.updateMine(user.id, dto);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PHARMACY)
  @Get('me/hours')
  @ApiOperation({ summary: 'Operating hours' })
  getHours(@CurrentUser() user: AuthenticatedUser) {
    return this.pharmacies.getHours(user.id);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PHARMACY)
  @Put('me/hours')
  @ApiOperation({ summary: 'Replace the full weekly operating-hours schedule' })
  replaceHours(@CurrentUser() user: AuthenticatedUser, @Body() dto: ReplaceOperatingHoursDto) {
    return this.pharmacies.replaceHours(user.id, dto.hours);
  }

  @Public()
  @Get(':id/store')
  // A store page is read far more often than its stock changes.
  @Header('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120')
  @ApiOperation({ summary: 'Public storefront: pharmacy profile plus the catalogue it has in stock' })
  store(@Param('id', new ParseUUIDPipe()) id: string, @Query() query: PharmacyStoreQueryDto) {
    return this.pharmacies.store(id, query);
  }

  @Public()
  @Get(':id')
  @Header('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600')
  @ApiOperation({ summary: 'Public pharmacy profile' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.pharmacies.findOne(id);
  }
}
