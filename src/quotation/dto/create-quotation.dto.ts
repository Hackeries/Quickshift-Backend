import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { BookingLocationDto } from '../../booking/dto/location.dto';

export class CreateQuotationDto {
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
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) distanceKm?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) declaredWeightKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) declaredGoodsValue?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photoKeys?: string[];
}
