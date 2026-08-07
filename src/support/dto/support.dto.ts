import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { TicketPriority, TicketStatus } from '../support.enums';

export class CreateTicketDto {
  @ApiProperty() @IsString() @Length(3, 200) subject!: string;
  @ApiProperty() @IsString() @Length(3, 5000) description!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() bookingId?: string;
  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;
}

export class AddMessageDto {
  @ApiProperty() @IsString() @Length(1, 5000) body!: string;
}

export class UpdateTicketDto {
  @ApiPropertyOptional({ enum: TicketStatus })
  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;
  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;
  @ApiPropertyOptional() @IsOptional() @IsUUID() assignedTo?: string;
}
