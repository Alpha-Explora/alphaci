import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  Validate,
  ValidateIf,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';

import { PIPELINE_BRANCHES } from '#kernel/config/pipeline-branches';

@ValidatorConstraint({ name: 'pipelineBranchUnlessTargeted', async: false })
class PipelineBranchUnlessTargeted implements ValidatorConstraintInterface {
  validate(branch: unknown, args: ValidationArguments): boolean {
    const { targetId } = args.object as { targetId?: unknown };
    return (
      targetId !== undefined ||
      (PIPELINE_BRANCHES as readonly unknown[]).includes(branch)
    );
  }

  defaultMessage(): string {
    return `branch must be one of the following values: ${PIPELINE_BRANCHES.join(', ')}`;
  }
}

export class StartReleaseDto {
  @IsString()
  @Matches(/^[\w.-]+\/[\w.-]+$/, {
    message: 'repoFullName must be owner/repo',
  })
  repoFullName!: string;

  @IsIn(['backend', 'frontend', 'standalone'])
  slot!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Validate(PipelineBranchUnlessTargeted)
  branch!: string;

  @IsString()
  @Matches(/^[0-9a-f]{7,40}$/i, {
    message: 'commitSha must be a git commit sha',
  })
  commitSha!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  artifact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  runUrl?: string;

  @IsOptional()
  @IsUUID()
  environmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  environmentName?: string;

  @ValidateIf(
    (body: StartReleaseDto) =>
      body.targetId !== undefined || body.environmentId !== undefined,
  )
  @IsUUID()
  targetId?: string;
}
