import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Length } from 'class-validator';
import { DevicePlatform } from '../notifications.enums';

export class RegisterDeviceDto {
  @ApiProperty({ enum: DevicePlatform }) @IsEnum(DevicePlatform) platform!: DevicePlatform;
  @ApiProperty() @IsString() @Length(8, 512) token!: string;
}
