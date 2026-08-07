import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateServiceCityDto {
  @ApiProperty() @IsString() name!: string;
  @ApiProperty() @IsString() state!: string;
  @ApiProperty() @IsNumber() centerLat!: number;
  @ApiProperty() @IsNumber() centerLng!: number;
  @ApiProperty() @IsNumber() geofenceRadiusKm!: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateServiceCityDto extends PartialType(CreateServiceCityDto) {}
