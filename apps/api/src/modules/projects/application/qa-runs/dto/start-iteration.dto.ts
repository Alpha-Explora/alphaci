import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import {
  REVISION_TYPES,
  type RevisionType,
} from '../../../domain/iteration-version.rules';

export const ITERATION_CARRY_MAX_ITEMS = 2000;

export class CarryOverDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ITERATION_CARRY_MAX_ITEMS)
  @IsString({ each: true })
  requirementItemIds?: string[];
}

export class StartIterationDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  goal?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CarryOverDto)
  carryOver?: CarryOverDto;

  @IsOptional()
  @IsIn(REVISION_TYPES)
  revisionType?: RevisionType;
}
