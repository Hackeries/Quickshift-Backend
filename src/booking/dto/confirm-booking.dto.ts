import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

export class ConfirmBookingDto {
  @ApiProperty({ description: 'The quote id returned by POST /bookings/quote.' })
  @IsUUID()
  quoteId!: string;

  @ApiPropertyOptional({ type: [String], description: 'S3 object keys for material photos.' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  materialPhotoKeys?: string[];

  @ApiPropertyOptional({ description: 'ISO datetime for a scheduled booking (omit = immediate).' })
  @IsOptional()
  @IsString()
  scheduledAt?: string;
}
