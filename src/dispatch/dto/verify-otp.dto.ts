import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

export class VerifyOtpDto {
  @ApiPropertyOptional({ description: 'Verification code shared by the customer.' })
  @IsOptional()
  @IsString()
  @Length(4, 8)
  otp?: string;
}
