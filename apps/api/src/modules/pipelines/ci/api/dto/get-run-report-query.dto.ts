import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class GetRunReportQueryDto {
  @IsString()
  @Matches(/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/, {
    message: 'repoFullName must be "owner/repo".',
  })
  repoFullName!: string;

  @IsString()
  @MaxLength(255)
  branch!: string;

  @IsString()
  @Matches(/^[0-9a-fA-F]{7,64}$/, { message: 'commitSha must be a hex SHA.' })
  commitSha!: string;

  @IsOptional()
  @IsIn(['json', 'md', 'markdown'])
  format?: 'json' | 'md' | 'markdown';
}
