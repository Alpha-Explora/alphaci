import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DeleteDeliveryProjectDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  confirmName!: string;

  @IsOptional()
  @IsBoolean()
  deleteGithubRepos?: boolean;

  @IsOptional()
  @IsBoolean()
  deleteProviderResources?: boolean;

  @IsOptional()
  @IsBoolean()
  deleteSonarProjects?: boolean;
}
