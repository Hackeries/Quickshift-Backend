import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { CouponType } from '../pricing.enums';

export class CreateDraftDto {
  @ApiProperty({ example: 'v1 launch pricing' }) @IsString() label!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class DistanceSlabDto {
  @ApiProperty({
    nullable: true,
    description: 'Slab upper bound in km; null = unbounded final slab.',
  })
  @IsOptional()
  uptoKm!: number | null;

  @ApiProperty() @IsNumber() @Min(0) perKm!: number;
}

export class UpsertVehicleRateDto {
  @ApiProperty({ example: 'tata_ace' }) @IsString() vehicleTypeCode!: string;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) baseFareInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) includedKm?: number;

  @ApiPropertyOptional({ type: [DistanceSlabDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DistanceSlabDto)
  distanceSlabs?: DistanceSlabDto[];

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minimumFareInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightSurchargePerTonneInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) freeWeightBaselineKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) loadingPerLabourInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) freeWaitingMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) waitingPerMinuteInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) nightSurchargePercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) additionalStopInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) gstPercent?: number;
}

export class UpsertCommissionDto {
  @ApiProperty({ example: 'construction_material' }) @IsString() categoryCode!: string;
  @ApiProperty({ example: 8 }) @IsNumber() @Min(0) commissionPercent!: number;
}

export class CreateCouponDto {
  @ApiProperty({ example: 'WELCOME50' }) @IsString() code!: string;
  @ApiProperty({ enum: CouponType }) @IsEnum(CouponType) type!: CouponType;
  @ApiProperty() @IsNumber() @Min(0) value!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) maxDiscountInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minSubtotalInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validUntil?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateCouponDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) value?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) maxDiscountInr?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minSubtotalInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validFrom?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validUntil?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class SimulateQuoteDto {
  @ApiProperty({ example: 'construction_material' }) @IsString() categoryCode!: string;
  @ApiProperty({ example: 'tata_ace' }) @IsString() vehicleTypeCode!: string;
  @ApiProperty({ example: 12.5 }) @IsNumber() @Min(0) distanceKm!: number;
  @ApiProperty({ example: 600 }) @IsNumber() @Min(0) declaredWeightKg!: number;
  @ApiPropertyOptional({ example: 2 }) @IsOptional() @IsInt() @Min(0) labourCount?: number;
  @ApiPropertyOptional({ example: 0 }) @IsOptional() @IsInt() @Min(0) waitingMinutes?: number;
  @ApiPropertyOptional({ example: 0 }) @IsOptional() @IsInt() @Min(0) additionalStops?: number;
  @ApiPropertyOptional({ example: false }) @IsOptional() @IsBoolean() isNight?: boolean;
  @ApiPropertyOptional({ example: 0 }) @IsOptional() @IsNumber() @Min(0) passThroughInr?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() couponCode?: string;
}
