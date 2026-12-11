import { BadGatewayException, Inject, Injectable } from '@nestjs/common';

import {
  GITHUB_PROJECT_PORT,
  type GithubAccessPort,
  type GithubActionsPort,
} from '#kernel/ports/github.port';
import type { GithubSecretsBroker } from '../../application/github-secrets.broker';

const GITHUB_API = 'https://api.github.com';
const USER_AGENT = 'cicd-workflow-product';

@Injectable()
export class GithubSecretsProvider implements GithubSecretsBroker {
  constructor(
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubAccessPort & GithubActionsPort,
  ) {}

  async resolveInstallationToken(userId: string): Promise<string> {
    const token =
      await this.githubService.getInstallationAccessTokenForUser(userId);
    if (!token) {
      throw new BadGatewayException(
        'No GitHub App installation token available for the requesting user',
      );
    }
    return token;
  }

  async writeVariable(input: {
    token: string;
    owner: string;
    repo: string;
    name: string;
    value: string;
  }): Promise<void> {
    const patchRes = await fetch(
      `${GITHUB_API}/repos/${input.owner}/${input.repo}/actions/variables/${input.name}`,
      {
        method: 'PATCH',
        headers: this.headers(input.token),
        body: JSON.stringify({ name: input.name, value: input.value }),
      },
    );
    if (patchRes.ok) {
      return;
    }
    if (patchRes.status !== 404) {
      throw new BadGatewayException(
        `GitHub variable update failed (${String(patchRes.status)}): ${await patchRes.text()}`,
      );
    }

    const createRes = await fetch(
      `${GITHUB_API}/repos/${input.owner}/${input.repo}/actions/variables`,
      {
        method: 'POST',
        headers: this.headers(input.token),
        body: JSON.stringify({ name: input.name, value: input.value }),
      },
    );
    if (!createRes.ok) {
      throw new BadGatewayException(
        `GitHub variable creation failed (${String(createRes.status)}): ${await createRes.text()}`,
      );
    }
  }

  async deleteVariable(input: {
    token: string;
    owner: string;
    repo: string;
    name: string;
  }): Promise<void> {
    const res = await fetch(
      `${GITHUB_API}/repos/${input.owner}/${input.repo}/actions/variables/${input.name}`,
      { method: 'DELETE', headers: this.headers(input.token) },
    );
    if (!res.ok && res.status !== 404) {
      throw new BadGatewayException(
        `GitHub variable delete failed (${String(res.status)}): ${await res.text()}`,
      );
    }
  }

  async writeSecret(input: {
    token: string;
    owner: string;
    repo: string;
    name: string;
    value: string;
  }): Promise<void> {
    await this.githubService.setActionsSecretStrict(
      input.token,
      input.owner,
      input.repo,
      input.name,
      input.value,
    );
  }

  async deleteSecret(input: {
    token: string;
    owner: string;
    repo: string;
    name: string;
  }): Promise<void> {
    const res = await fetch(
      `${GITHUB_API}/repos/${input.owner}/${input.repo}/actions/secrets/${input.name}`,
      { method: 'DELETE', headers: this.headers(input.token) },
    );
    if (!res.ok && res.status !== 404) {
      throw new BadGatewayException(
        `GitHub secret delete failed (${String(res.status)}): ${await res.text()}`,
      );
    }
  }

  private headers(token: string): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json',
    };
  }
}
