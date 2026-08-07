import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class ResolveClaimDto {
  @ApiProperty({ description: 'Approve (true) or reject (false) the claim.' })
  @IsBoolean()
  approve!: boolean;

  @ApiPropertyOptional({
    description: 'Resolved payout amount in rupees (≤ claimed). Defaults to claimed.',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  resolvedAmount?: number;

  @ApiPropertyOptional({
    description: 'Charge the resolved amount to the driver (driver at fault).',
  })
  @IsOptional()
  @IsBoolean()
  chargeToDriver?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}
