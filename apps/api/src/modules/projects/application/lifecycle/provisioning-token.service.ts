import {
  Inject,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { forbidden } from '#kernel/http/coded-errors';
import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
  type GithubAccessPort,
} from '#kernel/ports/github.port';
import type { CreateProjectDto } from '../../api/dto/create-project.dto';

@Injectable()
export class ProvisioningTokenService {
  constructor(
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubRepositoriesPort & GithubAccessPort,
  ) {}

  async resolveProvisioningToken(
    userId: string,
    oauthAccessToken: string | null | undefined,
  ): Promise<string> {
    if (oauthAccessToken) {
      return oauthAccessToken;
    }

    const installationToken =
      await this.githubService.getInstallationAccessTokenForUser(userId);

    if (installationToken) {
      return installationToken;
    }

    throw new UnauthorizedException(
      'No usable GitHub token found. Link the GitHub App installation or re-authenticate via GitHub OAuth.',
    );
  }

  async resolveSetupProvisioningToken(
    userId: string,
    oauthAccessToken: string | null | undefined,
    repoFullName: string,
  ): Promise<string> {
    const installationToken =
      await this.githubService.getInstallationAccessTokenForUserRepo(
        userId,
        repoFullName,
      );

    if (installationToken) {
      return installationToken;
    }

    if (oauthAccessToken) {
      return oauthAccessToken;
    }

    throw new UnauthorizedException(
      'No usable GitHub token found. Link the GitHub App installation or re-authenticate via GitHub OAuth.',
    );
  }

  async resolveRepositoryProvisioning(
    userId: string,
    dto: CreateProjectDto,
  ): Promise<{
    repositoryCreationToken: string;
    provisioningToken: string;
    provisioningOwnerLogin: string | undefined;
  }> {
    const enforcedOrg = this.githubService.getEnforcedOrg();
    if (enforcedOrg) {
      const context =
        await this.githubService.getOrganizationProvisioningContextByLogin(
          enforcedOrg,
        );

      return {
        repositoryCreationToken: context.accessToken,
        provisioningToken: context.accessToken,
        provisioningOwnerLogin: context.ownerLogin,
      };
    }

    const ownerType = dto.ownerType ?? 'personal';

    if (ownerType === 'organization') {
      if (!dto.installationId) {
        throw new UnprocessableEntityException(
          'installationId is required when creating a repository in an organization.',
        );
      }

      const context =
        await this.githubService.getOrganizationProvisioningContext(
          userId,
          dto.installationId,
        );
      return {
        repositoryCreationToken: context.accessToken,
        provisioningToken: context.accessToken,
        provisioningOwnerLogin: context.ownerLogin,
      };
    }

    if (dto.installationId) {
      throw new UnprocessableEntityException(
        'installationId can only be used with an organization repository owner.',
      );
    }
    throw forbidden(
      'GITHUB_ORGANIZATION_REQUIRED',
      'Choose a GitHub organization with an AlphaCI App installation, or ask your administrator to configure the organization for repository creation.',
    );
  }
}
