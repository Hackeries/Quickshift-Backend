import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { BookingLocationDto } from './location.dto';
import { PassThroughDto } from '../../pricing/dto/quote.dto';

export class QuoteBookingDto {
  @ApiProperty() @IsString() categoryCode!: string;
  @ApiProperty() @IsUUID() materialId!: string;
  @ApiProperty() @IsString() vehicleTypeCode!: string;

  @ApiProperty({ type: BookingLocationDto })
  @ValidateNested()
  @Type(() => BookingLocationDto)
  pickup!: BookingLocationDto;

  @ApiProperty({ type: BookingLocationDto })
  @ValidateNested()
  @Type(() => BookingLocationDto)
  drop!: BookingLocationDto;

  @ApiProperty({ description: 'Client-supplied trip distance (km). Google Directions later.' })
  @IsNumber()
  @Min(0)
  distanceKm!: number;

  @ApiProperty() @IsNumber() @Min(0) declaredWeightKg!: number;

  @ApiPropertyOptional({ description: 'Declared goods value (₹) — e-way threshold basis (M10).' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  declaredGoodsValue?: number;

  // Fare extras (mirror the M4 engine inputs).
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) labourCount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) waitingMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) additionalStops?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isNight?: boolean;

  @ApiPropertyOptional({ type: PassThroughDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PassThroughDto)
  passThrough?: PassThroughDto;

  @ApiPropertyOptional() @IsOptional() @IsString() couponCode?: string;
}
