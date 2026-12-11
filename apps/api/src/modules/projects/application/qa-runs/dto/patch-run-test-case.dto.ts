import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import {
  QA_SETTABLE_TEST_CASE_STATUSES,
  type QaTestCaseStatus,
} from '../qa-runs.contracts';

export class PatchRunTestCaseDto {
  @IsInt()
  @Min(1)
  expectedRowVersion!: number;

  @IsOptional()
  @IsIn(QA_SETTABLE_TEST_CASE_STATUSES)
  status?: QaTestCaseStatus;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string | null;
}
