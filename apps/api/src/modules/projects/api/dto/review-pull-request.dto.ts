import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const REVIEW_DECISIONS = ['approve', 'request_changes'] as const;

export class ReviewPullRequestDto {
  @IsIn(REVIEW_DECISIONS)
  decision!: (typeof REVIEW_DECISIONS)[number];

  @IsString()
  @Matches(/^[0-9a-f]{7,64}$/i)
  headSha!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  note?: string;
}
