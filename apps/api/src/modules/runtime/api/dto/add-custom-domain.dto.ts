import type { AddCustomDomainRequest } from '@alphaci/api-contracts';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class AddCustomDomainDto implements AddCustomDomainRequest {
  @IsUUID()
  deploymentTargetId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(253)
  hostname!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  gitBranch?: string | null;
}
