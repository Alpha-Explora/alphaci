import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { DisconnectProjectRequest } from '@alphaci/api-contracts';

export class DisconnectProjectDto implements DisconnectProjectRequest {
  @IsOptional()
  @IsBoolean()
  deleteGithubRepo?: boolean;

  @ValidateIf((dto: DisconnectProjectDto) => dto.deleteGithubRepo === true)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  confirmRepoName?: string;

  @IsOptional()
  @IsBoolean()
  deleteProviderResources?: boolean;

  @IsOptional()
  @IsBoolean()
  deleteSonarProject?: boolean;
}
