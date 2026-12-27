import type { ImportRepositoriesRequest } from '@alphaci/api-contracts';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { PROJECT_NAME_PATTERN } from '../../../api/dto/create-project.dto';

export const MAX_REPOSITORIES_PER_IMPORT = 20;

export class ImportRepositoriesDto implements ImportRepositoriesRequest {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_REPOSITORIES_PER_IMPORT)
  @ArrayUnique((name: unknown) => String(name).toLowerCase())
  @IsString({ each: true })
  @Matches(/^[\w.-]+\/[\w.-]+$/, { each: true })
  repoFullNames!: string[];

  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  @IsOptional()
  @IsUUID()
  deliveryProjectId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  @Matches(PROJECT_NAME_PATTERN, {
    message: 'projectName must not contain control characters',
  })
  projectName?: string;
}
