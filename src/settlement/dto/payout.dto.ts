import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Min } from 'class-validator';

export class RequestPayoutDto {
  @ApiProperty({ description: 'Payout amount in rupees.' })
  @IsNumber()
  @Min(0.01)
  amount!: number;
}
