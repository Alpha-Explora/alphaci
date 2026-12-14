import type {
  EnvLane,
  EnvVarInput,
  ProvisionEnvVarsRequest,
  ValidateEnvVarsRequest,
} from '@alphaci/api-contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const LANES = ['production', 'preview'] as const satisfies readonly EnvLane[];

export class EnvVarInputDto implements EnvVarInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  key!: string;

  @IsString()
  @MaxLength(65536)
  value!: string;
}

export class ProvisionEnvVarsDto implements ProvisionEnvVarsRequest {
  @IsUUID()
  deploymentTargetId!: string;

  @IsIn(LANES)
  lane!: EnvLane;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  gitBranch?: string | null;

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => EnvVarInputDto)
  vars!: EnvVarInputDto[];
}

export class ValidateEnvTextDto implements ValidateEnvVarsRequest {
  @IsUUID()
  deploymentTargetId!: string;

  @IsIn(LANES)
  lane!: EnvLane;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  gitBranch?: string | null;

  @IsString()
  @MaxLength(1_000_000)
  text!: string;
}
