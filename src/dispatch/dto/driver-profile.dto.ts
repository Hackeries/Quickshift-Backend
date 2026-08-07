import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpsertDriverProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(128) displayName?: string;
  @ApiPropertyOptional({ description: 'Vehicle type code the driver operates.' })
  @IsOptional()
  @IsString()
  vehicleTypeCode?: string;
}
