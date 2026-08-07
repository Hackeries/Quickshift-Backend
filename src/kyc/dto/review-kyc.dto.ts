import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class ReviewKycDto {
  @ApiProperty({ description: 'Approve (true) or reject (false).' })
  @IsBoolean()
  approve!: boolean;

  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}
