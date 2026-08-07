import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateCompanySettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() legalName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() gstin?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() pan?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cin?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() invoicePrefix?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() supportPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() supportEmail?: string;

  @ApiPropertyOptional({ description: 'Statutory TDS rate (%) withheld from driver settlements.' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tdsRatePct?: number;

  @ApiPropertyOptional({ description: 'Require a pickup OTP (drop OTP is always required).' })
  @IsOptional()
  @IsBoolean()
  pickupOtpRequired?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) otpMaxAttempts?: number;

  @ApiPropertyOptional({ description: 'Free cancellation window (seconds) after creation.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  cancellationFreeWindowSeconds?: number;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cancelAssignedFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) cancelAssignedFeePct?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cancelDispatchedFee?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  cancelDispatchedFeePct?: number;
}
