import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import {
  BOARD_COLORS,
  BOARD_COLUMN_NAME_MAX,
  BOARD_MAX_COLUMNS,
  BOARD_STAGES,
  type BoardColor,
  type BoardStage,
} from '../../../domain/project-board.rules';

const COLUMN_ID_MAX = 36;

export class UpdateBoardCardDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(COLUMN_ID_MAX)
  columnId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedRowVersion?: number;

  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}

export class BoardColumnDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(COLUMN_ID_MAX)
  id?: string;

  @IsIn(BOARD_STAGES)
  stage!: BoardStage;

  @IsString()
  @MaxLength(BOARD_COLUMN_NAME_MAX)
  name!: string;

  @IsIn(BOARD_COLORS)
  color!: BoardColor;
}

export class BoardColumnMoveDto {
  @IsString()
  @MaxLength(COLUMN_ID_MAX)
  fromColumnId!: string;

  @IsString()
  @MaxLength(COLUMN_ID_MAX)
  toColumnId!: string;
}

export class SaveBoardColumnsDto {
  @IsArray()
  @ArrayMaxSize(BOARD_MAX_COLUMNS)
  @ValidateNested({ each: true })
  @Type(() => BoardColumnDto)
  columns!: BoardColumnDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BOARD_MAX_COLUMNS)
  @ValidateNested({ each: true })
  @Type(() => BoardColumnMoveDto)
  moves?: BoardColumnMoveDto[];
}
