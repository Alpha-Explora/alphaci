import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const MERGE_METHODS = ['merge', 'squash', 'rebase'] as const;
export type MergeMethod = (typeof MERGE_METHODS)[number];

export class MergePullRequestDto {
  @IsOptional()
  @IsIn(MERGE_METHODS, {
    message: 'Invalid merge method. Use merge, squash or rebase.',
  })
  method?: MergeMethod;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  overrideReason?: string;
}
