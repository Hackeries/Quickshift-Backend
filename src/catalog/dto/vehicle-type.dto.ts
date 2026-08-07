import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { VehicleBodyType } from '../catalog.enums';

export class CreateVehicleTypeDto {
  @ApiProperty() @IsString() code!: string;
  @ApiProperty() @IsString() name!: string;

  @ApiProperty({ description: 'Rated payload in kg (enforced by the overweight block).' })
  @IsInt()
  @Min(1)
  capacityKg!: number;

  @ApiProperty({ enum: VehicleBodyType })
  @IsEnum(VehicleBodyType)
  bodyType!: VehicleBodyType;

  // H1 attributes — all settable on create.
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasCrane?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isEnclosed?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFlatbed?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() maxLengthFt?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() maxWidthFt?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() maxHeightFt?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

// Update exposes every field too — so H1 attributes are editable, not just creatable.
export class UpdateVehicleTypeDto extends PartialType(CreateVehicleTypeDto) {}
