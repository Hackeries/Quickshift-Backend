import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { DriverAvailability } from '../dispatch.enums';

export class SetAvailabilityDto {
  @ApiProperty({ enum: [DriverAvailability.OFFLINE, DriverAvailability.AVAILABLE] })
  @IsEnum(DriverAvailability)
  availability!: DriverAvailability;
}
