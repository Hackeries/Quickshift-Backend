import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class ProvideQuoteDto {
  @ApiProperty({ description: 'Quoted total price in rupees.' })
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiPropertyOptional({ description: 'Validity window in hours (default 48).' })
  @IsOptional()
  @IsInt()
  @Min(1)
  validForHours?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}
