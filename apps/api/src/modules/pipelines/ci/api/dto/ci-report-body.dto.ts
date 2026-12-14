import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import { STAGE_ORDER, type StageId } from '../../application/stages';

export class CiReportTestFailureDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  message?: string;
}

export class CiReportLintIssueDto {
  @IsOptional()
  @IsString()
  rule?: string;

  @IsOptional()
  @IsString()
  file?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  line?: number;

  @IsOptional()
  @IsString()
  message?: string;
}

export class CiReportSecurityItemDto {
  @IsOptional()
  @IsString()
  package?: string;

  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  severity?: string;
}

export class CiReportTestCaseStepDto {
  @IsString()
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsOptional()
  @IsBoolean()
  failed?: boolean;
}

export class CiReportTestCaseNoteDto {
  @IsString()
  @MaxLength(40)
  type!: string;

  @IsString()
  @MaxLength(1000)
  text!: string;
}

export class CiReportTestCaseErrorDto {
  @IsString()
  @MaxLength(4000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string;
}

export class CiReportTestCaseDto {
  @IsString()
  @MaxLength(500)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  file?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  line?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  project?: string;

  @IsIn(['passed', 'failed', 'flaky', 'skipped'])
  status!: 'passed' | 'failed' | 'flaky' | 'skipped';

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  retries?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CiReportTestCaseNoteDto)
  notes?: CiReportTestCaseNoteDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CiReportTestCaseStepDto)
  steps?: CiReportTestCaseStepDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportTestCaseErrorDto)
  error?: CiReportTestCaseErrorDto;
}

export class CiReportTestResultsDto {
  @IsInt()
  @Min(0)
  passed!: number;

  @IsInt()
  @Min(0)
  failed!: number;

  @IsInt()
  @Min(0)
  total!: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportTestFailureDto)
  failures?: CiReportTestFailureDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  passes?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CiReportTestCaseDto)
  cases?: CiReportTestCaseDto[];
}

export class CiReportCoverageDto {
  @IsNumber()
  @Min(0)
  pct!: number;

  @IsNumber()
  @Min(0)
  threshold!: number;
}

export class CiReportLintDto {
  @IsInt()
  @Min(0)
  errors!: number;

  @IsInt()
  @Min(0)
  warnings!: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportLintIssueDto)
  issues?: CiReportLintIssueDto[];
}

export class CiReportSecurityDto {
  @IsInt()
  @Min(0)
  high!: number;

  @IsInt()
  @Min(0)
  critical!: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportSecurityItemDto)
  items?: CiReportSecurityItemDto[];
}

export class CiReportSecretItemDto {
  @IsOptional()
  @IsString()
  rule?: string;

  @IsOptional()
  @IsString()
  file?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  line?: number;
}

export class CiReportLicenseItemDto {
  @IsOptional()
  @IsString()
  package?: string;

  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsString()
  license?: string;
}

export class CiReportFindingsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  secrets?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  forbiddenLicenses?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  sbomComponents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  undeterminedLicenses?: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportSecretItemDto)
  secretItems?: CiReportSecretItemDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportLicenseItemDto)
  licenseItems?: CiReportLicenseItemDto[];
}

export class CiReportSonarConditionDto {
  @IsString()
  metric!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  actual?: string;

  @IsOptional()
  @IsString()
  threshold?: string;
}

export class CiReportSonarIssueDto {
  @IsString()
  @MaxLength(200)
  rule!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  severity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  type?: string;

  @IsString()
  @MaxLength(1000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  file?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  line?: number;
}

export class CiReportSonarDto {
  @IsOptional()
  @IsString()
  gate?: string;

  @IsOptional()
  @IsString()
  blockedBy?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportSonarConditionDto)
  failedConditions?: CiReportSonarConditionDto[];

  @IsOptional()
  @IsObject()
  measures?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CiReportSonarIssueDto)
  issues?: CiReportSonarIssueDto[];
}

export class CiReportSkippedDto {
  @IsString()
  @MaxLength(500)
  reason!: string;
}

export class CiReportResultsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportTestResultsDto)
  tests?: CiReportTestResultsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportSkippedDto)
  skipped?: CiReportSkippedDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportCoverageDto)
  coverage?: CiReportCoverageDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportLintDto)
  lint?: CiReportLintDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportSecurityDto)
  security?: CiReportSecurityDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportFindingsDto)
  findings?: CiReportFindingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CiReportSonarDto)
  sonar?: CiReportSonarDto;
}

export class CiReportAnnotationDto {
  @IsOptional()
  @IsString()
  path?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  line?: number;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsString()
  level?: string;
}

export class CiReportCheckDto {
  @IsString()
  name!: string;

  @IsString()
  conclusion!: string;

  @IsOptional()
  @IsString()
  startedAt?: string;

  @IsOptional()
  @IsString()
  completedAt?: string;
}

export class CiReportBodyDto {
  @IsString()
  repoFullName!: string;

  @IsString()
  branch!: string;

  @IsString()
  commitSha!: string;

  @IsNumber()
  @Min(0)
  runId!: number;

  @IsIn([...STAGE_ORDER])
  stage!: StageId;

  @IsIn(['success', 'failure', 'cancelled'])
  conclusion!: 'success' | 'failure' | 'cancelled';

  @IsObject()
  @ValidateNested()
  @Type(() => CiReportResultsDto)
  results!: CiReportResultsDto;

  @IsOptional()
  @IsString()
  rawLogs?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportAnnotationDto)
  annotations?: CiReportAnnotationDto[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CiReportCheckDto)
  checks?: CiReportCheckDto[];
}
