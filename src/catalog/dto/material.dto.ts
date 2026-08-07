import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { MaterialUnit } from '../catalog.enums';

export class CreateMaterialDto {
  @ApiProperty() @IsString() code!: string;
  @ApiProperty() @IsString() name!: string;
  @ApiProperty() @IsUUID() categoryId!: string;

  @ApiProperty({ enum: MaterialUnit }) @IsEnum(MaterialUnit) unit!: MaterialUnit;

  @ApiPropertyOptional() @IsOptional() @IsNumber() typicalWeightKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() typicalVolumeCft?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedVehicleTypeCodes?: string[];

  @ApiPropertyOptional() @IsOptional() @IsBoolean() needsWeatherproofing?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() needsCraneLoad?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() oversized?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() fragile?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isNonTrading?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresMiningPermit?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateMaterialDto extends PartialType(CreateMaterialDto) {}
