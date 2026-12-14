import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import type {
  DeploymentProvisioningRequest,
  DeploymentProvisioningResult,
} from '#kernel/ports/deployment-runtime.port';

export class CreateDeliveryProjectRepositoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string = '';

  @IsOptional()
  @IsIn(['private', 'public'])
  visibility?: 'private' | 'public';

  @IsString()
  @MinLength(1)
  projectTypeId: string = '';

  @IsOptional()
  @IsString()
  workflowRecipeId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  serviceName?: string;

  @IsOptional()
  @IsIn(['standalone', 'mono', 'monorepo'])
  repoShape?: 'standalone' | 'mono' | 'monorepo';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  servicePath?: string;

  @IsOptional()
  @IsString()
  nodeVersion?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  coverageThreshold?: number;

  @IsOptional()
  @IsObject()
  tests?: Partial<Record<string, boolean>>;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  outputFileName?: string;

  @IsOptional()
  @IsObject()
  deploymentProvisioning?: DeploymentProvisioningRequest;
}

export interface RepositoryHostingSummary {
  outcome: 'provisioned' | 'partial' | 'failed' | 'skipped';
  failures: Array<{
    slot: string;
    provider: string;
    reason: string;
  }>;
}

export function summarizeHosting(
  result: DeploymentProvisioningResult,
): RepositoryHostingSummary {
  const outcome =
    result.status === 'completed'
      ? 'provisioned'
      : result.status === 'partial'
        ? 'partial'
        : result.status === 'failed'
          ? 'failed'
          : 'skipped';
  const failures: RepositoryHostingSummary['failures'] = [];
  for (const target of result.targets) {
    if (target.status === 'failed') {
      failures.push({
        slot: target.slot,
        provider: target.provider,
        reason: target.errorSummary ?? 'Hosting provisioning failed',
      });
    }
    for (const env of target.env) {
      for (const variable of env.failed) {
        failures.push({
          slot: target.slot,
          provider: target.provider,
          reason: `${variable.key}: ${variable.errorSummary}`,
        });
      }
    }
  }
  return { outcome, failures };
}
