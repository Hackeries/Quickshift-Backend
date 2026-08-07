import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class PassThroughDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) toll?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) parking?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) permit?: number;
}

export class QuoteRequestDto {
  @ApiProperty() @IsString() vehicleTypeCode!: string;
  @ApiProperty({ description: 'Category code (for commission resolution).' })
  @IsString()
  categoryCode!: string;

  @ApiProperty() @IsNumber() @Min(0) distanceKm!: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) declaredWeightKg?: number;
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
