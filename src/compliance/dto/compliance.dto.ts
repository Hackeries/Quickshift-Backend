import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

export class RecordPermitDto {
  @ApiProperty({ description: 'Mining/transit permit number.' })
  @IsString()
  @Length(3, 128)
  permitNumber!: string;

  @ApiPropertyOptional({ description: 'Uploaded permit document key (S3).' })
  @IsOptional()
  @IsString()
  permitDocKey?: string;
}

export class RecordEwayDto {
  @ApiProperty({ description: 'E-way bill number (consignor-provided).' })
  @IsString()
  @Length(4, 32)
  ewbNumber!: string;
}
