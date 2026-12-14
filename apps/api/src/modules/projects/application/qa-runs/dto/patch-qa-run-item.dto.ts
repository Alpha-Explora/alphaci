import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import {
  QA_DEFECT_SEVERITIES,
  QA_RUN_ITEM_STATUSES,
  type QaDefectSeverity,
  type QaRunItemStatus,
} from '../qa-runs.contracts';

export class PatchQaRunItemDto {
  @IsInt()
  @Min(1)
  expectedRowVersion!: number;

  @IsOptional()
  @IsIn(QA_RUN_ITEM_STATUSES)
  status?: QaRunItemStatus;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  @IsOptional()
  @IsIn(QA_DEFECT_SEVERITIES)
  defectSeverity?: QaDefectSeverity | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  reproductionSteps?: string | null;
}
