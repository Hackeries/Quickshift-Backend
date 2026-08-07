import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { KycAppliesTo } from '../catalog.enums';

export class CreateKycDocumentTypeDto {
  @ApiProperty() @IsString() code!: string;
  @ApiProperty() @IsString() name!: string;
  @ApiProperty({ enum: KycAppliesTo }) @IsEnum(KycAppliesTo) appliesTo!: KycAppliesTo;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isMandatory?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresExpiry?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() suspendOnExpiry?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateKycDocumentTypeDto extends PartialType(CreateKycDocumentTypeDto) {}
