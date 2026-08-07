import { ApiProperty } from '@nestjs/swagger';
import { IsLatitude, IsLongitude, IsString, MaxLength } from 'class-validator';

export class BookingLocationDto {
  @ApiProperty() @IsLatitude() lat!: number;
  @ApiProperty() @IsLongitude() lng!: number;
  @ApiProperty() @IsString() @MaxLength(512) address!: string;
  @ApiProperty() @IsString() @MaxLength(128) state!: string;
  @ApiProperty() @IsString() @MaxLength(128) city!: string;
  @ApiProperty() @IsString() @MaxLength(12) pincode!: string;
  @ApiProperty() @IsString() @MaxLength(128) contactName!: string;
  @ApiProperty() @IsString() @MaxLength(20) contactPhone!: string;
}
