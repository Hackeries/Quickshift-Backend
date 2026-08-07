import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString } from 'class-validator';

export class SubmitKycDto {
  @ApiProperty() @IsString() documentTypeCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() documentNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() docKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() issuedAt?: string;
  @ApiPropertyOptional({ description: 'Required if the document type requires an expiry.' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
