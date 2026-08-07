import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class AdminLoginDto {
  @ApiProperty({ example: 'admin@quickshift.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'ChangeMe!Bootstrap1' })
  @IsString()
  @MinLength(1)
  password!: string;
}
