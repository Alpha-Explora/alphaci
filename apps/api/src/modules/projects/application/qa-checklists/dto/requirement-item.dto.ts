import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import {
  BACKLOG_PRIORITIES,
  type BacklogPriority,
} from '../../../domain/backlog-schedule.rules';
import type { QaChecklistVerificationType } from '../qa-checklists.contracts';

export const VERIFICATION_TYPES: QaChecklistVerificationType[] = [
  'manual',
  'playwright',
  'unit_test',
  'bruno',
];

export class RequirementItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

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
  @IsUUID()
  assigneeId?: string | null;
}
