import { IsOptional, IsString, Matches } from 'class-validator';
import type { DiscoverExistingRepoRequest } from '@alphaci/api-contracts';

export class DiscoverExistingRepoDto implements DiscoverExistingRepoRequest {
  @IsString()
  @Matches(/^[^/\s]+\/[^/\s]+$/)
  repoFullName!: string;

  @IsOptional()
  @IsString()
  baseBranch?: string;
}
