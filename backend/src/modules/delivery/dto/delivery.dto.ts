import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

export class AssignDeliveryTaskDto {
  @ApiProperty({ example: 'delivery@roshyti.demo', description: 'Email of an active DELIVERY account' })
  @IsEmail()
  courierEmail!: string;

  @ApiProperty({ required: false, example: 'العميل بيسأل على الميعاد' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  note?: string;
}
