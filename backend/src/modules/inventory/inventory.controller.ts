import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { CreateInventoryDto, ImportInventoryCsvDto, InventoryListQueryDto, UpdateInventoryDto } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('inventory')
@ApiBearerAuth()
@Roles(RoleName.PHARMACY)
@Controller('pharmacies/me/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @ApiOperation({ summary: 'List this pharmacy inventory with available quantities' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: InventoryListQueryDto) {
    return this.inventory.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Add a medicine to the inventory' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInventoryDto) {
    return this.inventory.create(user.id, dto);
  }

  @Post('import')
  @ApiOperation({ summary: 'Bulk import or update stock from CSV text' })
  importCsv(@CurrentUser() user: AuthenticatedUser, @Body() dto: ImportInventoryCsvDto) {
    return this.inventory.importCsv(user.id, dto);
  }

  @Get('reservations')
  @ApiOperation({ summary: 'Active reservations held against this pharmacy inventory' })
  reservations(@CurrentUser() user: AuthenticatedUser) {
    return this.inventory.listReservations(user.id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Change history for one inventory row' })
  history(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventory.history(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update stock or price for one inventory row' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateInventoryDto,
  ) {
    return this.inventory.update(user.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove an inventory row that has no active reservations' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventory.remove(user.id, id);
  }
}
