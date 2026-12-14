import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class ValidateCiRunDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  repo!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  stage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  workflowRunId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  headSha?: string;
}
