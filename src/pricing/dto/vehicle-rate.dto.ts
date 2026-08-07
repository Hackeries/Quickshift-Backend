import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class PerKmSlabDto {
  @ApiPropertyOptional({
    nullable: true,
    description: 'Upper billable-km bound (null = to infinity).',
  })
  @IsOptional()
  @IsNumber()
  uptoKm!: number | null;

  @ApiProperty() @IsNumber() @Min(0) perKm!: number;
}

export class UpsertVehicleRateDto {
  @ApiProperty() @IsString() vehicleTypeCode!: string;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) baseFare?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) includedKm?: number;

  @ApiPropertyOptional({ type: [PerKmSlabDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PerKmSlabDto)
  perKmSlabs?: PerKmSlabDto[];

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minimumFare?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightSurchargePerTonne?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) freeWeightBaselineKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) loadingUnloadingPerLabour?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) freeWaitingMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) waitingPerMinute?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) nightSurchargePct?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) additionalStopCharge?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) gstPct?: number;
}

export class UpsertVehicleRatesDto {
  @ApiProperty({ type: [UpsertVehicleRateDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertVehicleRateDto)
  rates!: UpsertVehicleRateDto[];
}
