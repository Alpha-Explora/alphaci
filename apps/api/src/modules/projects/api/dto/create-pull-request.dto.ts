import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const BRANCH_NAME = /^(?!-)(?!.*\.\.)[^\s~^:?*[\\]+$/;
const BRANCH_MESSAGE = 'must be a valid branch name';

export class CreatePullRequestDto {
  @IsString()
  @MaxLength(255)
  @Matches(BRANCH_NAME, { message: `base ${BRANCH_MESSAGE}` })
  base!: string;

  @IsString()
  @MaxLength(255)
  @Matches(BRANCH_NAME, { message: `head ${BRANCH_MESSAGE}` })
  head!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(65_536)
  body?: string;

  @IsOptional()
  @IsBoolean()
  draft?: boolean;
}
