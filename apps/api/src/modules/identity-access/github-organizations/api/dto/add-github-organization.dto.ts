import { Matches } from 'class-validator';

export class AddGithubOrganizationDto {
  @Matches(/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i, {
    message: 'login must be the name of a GitHub organization.',
  })
  login!: string;
}
