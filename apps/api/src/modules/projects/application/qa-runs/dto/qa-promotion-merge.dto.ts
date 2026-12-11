import { IsOptional, IsString, MaxLength } from 'class-validator';

export class QaPromotionMergeDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  overrideReason?: string;
}
