import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { CustomersService } from './customers.service';
import { CreateAddressDto, UpdateAddressDto, UpdateCustomerProfileDto } from './dto/customer.dto';

@ApiTags('customers')
@ApiBearerAuth()
@Roles(RoleName.PATIENT)
@Controller('customers/me')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: 'Customer profile with saved addresses' })
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.customers.getProfile(user.id);
  }

  @Patch()
  @ApiOperation({ summary: 'Update the customer profile' })
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateCustomerProfileDto) {
    return this.customers.updateProfile(user.id, dto);
  }

  @Get('addresses')
  @ApiOperation({ summary: 'List saved addresses' })
  listAddresses(@CurrentUser() user: AuthenticatedUser) {
    return this.customers.listAddresses(user.id);
  }

  @Post('addresses')
  @ApiOperation({ summary: 'Add a delivery address' })
  createAddress(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAddressDto) {
    return this.customers.createAddress(user.id, dto);
  }

  @Patch('addresses/:addressId')
  @ApiOperation({ summary: 'Edit a saved address' })
  updateAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('addressId', new ParseUUIDPipe()) addressId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.customers.updateAddress(user.id, addressId, dto);
  }

  @Delete('addresses/:addressId')
  @ApiOperation({ summary: 'Delete a saved address' })
  deleteAddress(@CurrentUser() user: AuthenticatedUser, @Param('addressId', new ParseUUIDPipe()) addressId: string) {
    return this.customers.deleteAddress(user.id, addressId);
  }

  @Post('addresses/:addressId/default')
  @ApiOperation({ summary: 'Make an address the default' })
  setDefault(@CurrentUser() user: AuthenticatedUser, @Param('addressId', new ParseUUIDPipe()) addressId: string) {
    return this.customers.setDefaultAddress(user.id, addressId);
  }
}
