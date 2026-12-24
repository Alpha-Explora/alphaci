import type { ProjectAuditCategory } from '@alphaci/api-contracts';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

import { AUDIT_CATEGORIES } from '#kernel/rules/audit-category.rules';

export class ListProjectAuditDto {
  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  before?: string;

  @IsOptional()
  @IsIn(AUDIT_CATEGORIES)
  category?: ProjectAuditCategory;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsUUID()
  repositoryId?: string;

  @IsOptional()
  @IsISO8601()
  since?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
