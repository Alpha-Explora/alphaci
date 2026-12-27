import { IsString, Matches, MaxLength } from 'class-validator';

export class RenameRepositoryDto {
  @IsString()
  @MaxLength(100)
  @Matches(/^(?!\.{1,2}$)[A-Za-z0-9._-]+$/, {
    message:
      'Use letters, numbers, dots, dashes and underscores in a repository name.',
  })
  name!: string;
}
