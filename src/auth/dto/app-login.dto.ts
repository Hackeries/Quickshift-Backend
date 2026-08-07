import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AppRole } from '../../common/auth/auth.constants';

export class AppLoginDto {
  @ApiProperty({
    description:
      'Identity token from the OTP provider. In dev (local provider) use "dev:+<E164>", ' +
      'e.g. "dev:+919999999999". In prod it is a Firebase ID token.',
  })
  @IsString()
  @MinLength(3)
  identityToken!: string;

  @ApiPropertyOptional({
    enum: AppRole,
    description: 'Required on first login for a new phone; ignored for an existing user.',
  })
  @IsOptional()
  @IsEnum(AppRole)
  role?: AppRole;
}
