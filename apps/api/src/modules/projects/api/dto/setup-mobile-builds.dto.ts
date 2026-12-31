import type { SetupMobileBuildsRequest } from '@alphaci/api-contracts';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SetupMobileBuildsDto implements SetupMobileBuildsRequest {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  appPath?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  sourceBranch?: string;
}
