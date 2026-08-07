import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { ClaimType } from '../claims.enums';

export class FileClaimDto {
  @ApiProperty() @IsUUID() bookingId!: string;
  @ApiProperty({ enum: ClaimType }) @IsEnum(ClaimType) claimType!: ClaimType;
  @ApiProperty({ description: 'Claimed amount in rupees (capped at declared goods value).' })
  @IsNumber()
  @Min(0.01)
  claimedAmount!: number;
  @ApiProperty() @IsString() description!: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photoKeys?: string[];
}
