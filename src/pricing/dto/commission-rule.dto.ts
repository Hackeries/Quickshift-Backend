import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpsertCommissionRuleDto {
  @ApiProperty() @IsString() categoryCode!: string;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) commissionPct!: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
