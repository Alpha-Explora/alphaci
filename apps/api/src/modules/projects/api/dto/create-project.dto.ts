import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsPositive,
  Matches,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type { DeploymentProviderId } from '#kernel/ports/deployment-runtime.port';
import { CreateProjectEnvironmentDto } from './project-environment.dto';
import {
  WORKFLOW_SERVICE_NAME,
  WORKFLOW_SERVICE_NAME_MESSAGE,
  WORKFLOW_SERVICE_PATH,
  WORKFLOW_SERVICE_PATH_MESSAGE,
} from './workflow-values';
import type {
  CreateProjectRequest,
  DeploymentProvisioningEnvSet,
  DeploymentProvisioningEnvVar,
  DeploymentProvisioningRequest,
  DeploymentProvisioningTarget,
  DeploymentProvisioningVariableGroup,
  MicroserviceSlotConfig,
  MicroservicesConfig,
} from '@alphaci/api-contracts';

export const PROJECT_NAME_PATTERN = /^[^\p{Cc}]*$/u;

export class DeploymentProvisioningEnvVarDto implements DeploymentProvisioningEnvVar {
  @IsString()
  @MinLength(2)
  @MaxLength(128)
  key!: string;

  @IsString()
  @MaxLength(16384)
  value!: string;
}

export class DeploymentProvisioningEnvSetDto implements DeploymentProvisioningEnvSet {
  @IsIn(['production', 'preview'])
  lane!: 'production' | 'preview';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  gitBranch?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeploymentProvisioningEnvVarDto)
  vars!: DeploymentProvisioningEnvVarDto[];
}

export class DeploymentProvisioningTargetDto implements DeploymentProvisioningTarget {
  @IsOptional()
  @IsIn(['create', 'register_existing'])
  action?: 'create' | 'register_existing';

  @IsOptional()
  @IsUUID()
  environmentId?: string;

  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  environmentSlug?: string;

  @IsIn(['backend', 'frontend', 'standalone'])
  slot!: 'backend' | 'frontend' | 'standalone';

  @Matches(/^[a-z][a-z0-9-]*$/)
  provider!: DeploymentProviderId;

  @IsIn(['byo', 'flowci_managed'])
  ownershipMode!: 'byo' | 'flowci_managed';

  @IsOptional()
  @IsString()
  providerConnectionId?: string;

  @IsOptional()
  @IsString()
  projectName?: string;

  @IsOptional()
  @IsString()
  providerProjectId?: string;

  @IsOptional()
  @IsString()
  providerProjectName?: string;

  @IsOptional()
  @IsString()
  branchName?: string;

  @IsOptional()
  @IsString()
  rootDirectory?: string;

  @IsOptional()
  @IsString()
  buildCommand?: string;

  @IsOptional()
  @IsString()
  startCommand?: string;

  @IsOptional()
  @IsIn(['managed_image', 'byo_image', 'native_git', 'existing_service'])
  renderDeployMethod?:
    'managed_image' | 'byo_image' | 'native_git' | 'existing_service';

  @IsOptional()
  @IsIn(['web_service', 'private_service', 'background_worker', 'cron_job'])
  renderServiceType?:
    'web_service' | 'private_service' | 'background_worker' | 'cron_job';

  @IsOptional()
  @IsIn(['node', 'python', 'ruby', 'go', 'rust', 'elixir', 'docker'])
  renderRuntime?:
    'node' | 'python' | 'ruby' | 'go' | 'rust' | 'elixir' | 'docker';

  @IsOptional()
  @IsString()
  renderInstanceType?: string;

  @IsOptional()
  @IsString()
  renderRegion?: string;

  @IsOptional()
  @IsIn(['dev', 'test', 'uat', 'production'])
  renderEnvironmentName?: 'dev' | 'test' | 'uat' | 'production';

  @IsOptional()
  @IsString()
  dockerContext?: string;

  @IsOptional()
  @IsString()
  dockerfilePath?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeploymentProvisioningEnvSetDto)
  env?: DeploymentProvisioningEnvSetDto[];
}

export class DeploymentProvisioningVariableGroupDto implements DeploymentProvisioningVariableGroup {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @Matches(/^[a-z][a-z0-9-]*$/)
  provider!: DeploymentProviderId;

  @IsOptional()
  @IsIn(['all', 'selected'])
  appliesTo?: 'all' | 'selected';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetBranches?: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeploymentProvisioningEnvSetDto)
  env!: DeploymentProvisioningEnvSetDto[];
}

export class DeploymentProvisioningRequestDto implements DeploymentProvisioningRequest {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeploymentProvisioningVariableGroupDto)
  variableGroups?: DeploymentProvisioningVariableGroupDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeploymentProvisioningEnvSetDto)
  sharedEnv?: DeploymentProvisioningEnvSetDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeploymentProvisioningTargetDto)
  targets!: DeploymentProvisioningTargetDto[];
}

export class MicroserviceSlotDto implements MicroserviceSlotConfig {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  projectTypeId!: string;

  @IsOptional()
  @IsString()
  workflowRecipeId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(WORKFLOW_SERVICE_NAME, { message: WORKFLOW_SERVICE_NAME_MESSAGE })
  serviceName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(WORKFLOW_SERVICE_PATH, { message: WORKFLOW_SERVICE_PATH_MESSAGE })
  servicePath?: string;
}

export class MicroservicesConfigDto implements MicroservicesConfig {
  @ValidateNested()
  @Type(() => MicroserviceSlotDto)
  backend!: MicroserviceSlotDto;

  @ValidateNested()
  @Type(() => MicroserviceSlotDto)
  frontend!: MicroserviceSlotDto;
}

export class MultiRepoConfigDto implements MicroservicesConfig {
  @ValidateNested()
  @Type(() => MicroserviceSlotDto)
  backend!: MicroserviceSlotDto;

  @ValidateNested()
  @Type(() => MicroserviceSlotDto)
  frontend!: MicroserviceSlotDto;
}

export class CreateProjectDto implements CreateProjectRequest {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Matches(/^(?!\.{1,2}$)[A-Za-z0-9._-]+(?![\s\S])/, {
    message:
      'repoName must use only letters, numbers, dots, underscores or hyphens',
  })
  repoName!: string;

  @IsIn(['private', 'public'])
  visibility!: 'private' | 'public';

  @IsOptional()
  @IsIn(['personal', 'organization'])
  ownerType?: 'personal' | 'organization';

  @IsOptional()
  @IsInt()
  @IsPositive()
  installationId?: number;

  @IsOptional()
  @IsIn([
    'standalone',
    'mono',
    'monorepo',
    'multi',
    'multi-repo',
    'microservices',
  ])
  repoShape?: string;

  @IsString()
  @MinLength(1)
  projectTypeId!: string;

  @IsOptional()
  @IsString()
  workflowRecipeId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(WORKFLOW_SERVICE_NAME, { message: WORKFLOW_SERVICE_NAME_MESSAGE })
  serviceName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(WORKFLOW_SERVICE_PATH, { message: WORKFLOW_SERVICE_PATH_MESSAGE })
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
  @ValidateNested()
  @Type(() => MicroservicesConfigDto)
  microservicesConfig?: MicroservicesConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MultiRepoConfigDto)
  multiRepoConfig?: MultiRepoConfigDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProjectEnvironmentDto)
  environments?: CreateProjectEnvironmentDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => DeploymentProvisioningRequestDto)
  deploymentProvisioning?: DeploymentProvisioningRequestDto;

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
