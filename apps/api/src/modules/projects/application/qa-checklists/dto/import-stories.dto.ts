import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import {
  BACKLOG_PRIORITIES,
  type BacklogPriority,
} from '../../../domain/backlog-schedule.rules';

export class ImportStoryRowDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  feature!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  acceptanceCriteria?: string | null;

  @IsOptional()
  @IsIn(BACKLOG_PRIORITIES)
  priority?: BacklogPriority | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string | null;
}

export class ImportStoriesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => ImportStoryRowDto)
  rows!: ImportStoryRowDto[];
}
