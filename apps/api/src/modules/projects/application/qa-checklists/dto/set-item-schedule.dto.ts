import { IsIn, IsOptional, Matches } from 'class-validator';

import {
  BACKLOG_PRIORITIES,
  type BacklogPriority,
} from '../../../domain/backlog-schedule.rules';

export class SetItemScheduleDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string | null;

  @IsOptional()
  @IsIn(BACKLOG_PRIORITIES)
  priority?: BacklogPriority | null;
}
