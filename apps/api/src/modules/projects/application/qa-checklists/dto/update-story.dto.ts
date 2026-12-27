import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { UpdateStoryRequest } from '@alphaci/api-contracts';

import {
  BACKLOG_PRIORITIES,
  type BacklogPriority,
} from '../../../domain/backlog-schedule.rules';
import type { QaChecklistVerificationType } from '../qa-checklists.contracts';
import {
  QA_PROGRESS_VALUES,
  type QaProgress,
} from '../qa-requirements.contracts';
import { VERIFICATION_TYPES } from './requirement-item.dto';

export class UpdateStoryDto implements UpdateStoryRequest {
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedRowVersion?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  acceptanceCriteria?: string | null;

  @IsOptional()
  @IsIn(VERIFICATION_TYPES)
  verificationType?: QaChecklistVerificationType;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  testIdentifier?: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string | null;

  @IsOptional()
  @IsIn(BACKLOG_PRIORITIES)
  priority?: BacklogPriority | null;

  @IsOptional()
  @IsIn(QA_PROGRESS_VALUES)
  progress?: QaProgress;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(36)
  columnId?: string;

  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}
