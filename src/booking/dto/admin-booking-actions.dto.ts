import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class AdminAssignBookingDto {
  @ApiProperty({ description: 'Driver profile id to force-assign.' })
  @IsUUID()
  driverId!: string;

  @ApiPropertyOptional({ description: 'Specific vehicle id (fleet).' })
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() reason?: string;

  @ApiPropertyOptional({
    description:
      'Override SOFT checks (offline driver). Never overrides verification/overweight/incompatibility.',
  })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class AdminCancelBookingDto {
  @ApiProperty() @IsString() reason!: string;

  @ApiPropertyOptional({ description: 'Waive the cancellation fee entirely.' })
  @IsOptional()
  @IsBoolean()
  waiveFee?: boolean;

  @ApiPropertyOptional({ description: 'Explicit fee in rupees (overrides the ladder).' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cancellationFee?: number;

  @ApiPropertyOptional({
    enum: ['none', 'auto', 'full'],
    description: 'Refund policy for a paid booking. Default auto (paid − fee).',
  })
  @IsOptional()
  @IsIn(['none', 'auto', 'full'])
  refund?: 'none' | 'auto' | 'full';
}

export class AdminRefundBookingDto {
  @ApiProperty({ description: 'Refund amount in rupees.' })
  @IsNumber()
  @Min(0)
  amount!: number;

  @ApiProperty() @IsString() reason!: string;

  @ApiPropertyOptional({
    enum: ['source', 'wallet'],
    description: 'source = gateway refund; wallet = customer credit. Default source.',
  })
  @IsOptional()
  @IsIn(['source', 'wallet'])
  method?: 'source' | 'wallet';
}
