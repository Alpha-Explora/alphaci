import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, IsString, Max, Min } from 'class-validator';

export class GetRunsQueryDto {
  @IsOptional()
  @IsString()
  repoFullName?: string;

  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
