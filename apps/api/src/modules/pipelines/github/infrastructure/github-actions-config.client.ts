import type { Logger } from '@nestjs/common';
import { BadGatewayException } from '@nestjs/common';
import type { GithubHttp } from './github-http';
import sodium from 'libsodium-wrappers';
import type { GithubAppTokens } from './github-app-tokens';

export class GithubActionsConfigClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly tokens: GithubAppTokens,
  ) {}

  async deleteActionsSecret(
    accessToken: string,
    owner: string,
    repo: string,
    secretName: string,
  ): Promise<void> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/actions/secrets/${encodeURIComponent(secretName)}`,
      { method: 'DELETE', headers: this.http.workspaceHeaders(accessToken) },
    );

    if (!response.ok && response.status !== 404) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub secret delete failed (${String(response.status)}): ${body.slice(0, 200)}`,
      );
    }
  }

  async listActionsSecretNames(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<Set<string>> {
    try {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/repos/${owner}/${repo}/actions/secrets?per_page=100`,
        { headers: this.http.workspaceHeaders(accessToken) },
      );

      if (!response.ok) return new Set();

      const payload = (await response.json()) as {
        secrets?: Array<{ name?: string }>;
      };

      return new Set(
        (payload.secrets ?? [])
          .map((secret) => secret.name)
          .filter((name): name is string => Boolean(name)),
      );
    } catch {
      return new Set();
    }
  }

  async setActionsSecret(
    accessToken: string | null | undefined,
    owner: string,
    repo: string,
    secretName: string,
    secretValue: string,
    options: { throwOnFailure?: boolean } = {},
  ): Promise<void> {
    if (!accessToken) {
      const message = `setActionsSecret: no token available for ${owner}/${repo}/${secretName}, skipping`;
      if (options.throwOnFailure) {
        throw new BadGatewayException(message);
      }
      this.logger.warn(message);
      return;
    }

    const keyRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/actions/secrets/public-key`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (!keyRes.ok) {
      const body = await keyRes.text();
      const message = `setActionsSecret: failed to fetch public key for ${owner}/${repo} (${String(keyRes.status)}): ${body}`;
      if (options.throwOnFailure) {
        throw new BadGatewayException(message);
      }
      this.logger.warn(message);
      return;
    }

    const keyPayload = (await keyRes.json()) as { key_id: string; key: string };

    await sodium.ready;
    const keyBytes = sodium.from_base64(
      keyPayload.key,
      sodium.base64_variants.ORIGINAL,
    );
    const secretBytes = sodium.from_string(secretValue);
    const encryptedBytes = sodium.crypto_box_seal(secretBytes, keyBytes);
    const encryptedValue = sodium.to_base64(
      encryptedBytes,
      sodium.base64_variants.ORIGINAL,
    );

    const putRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/actions/secrets/${secretName}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          encrypted_value: encryptedValue,
          key_id: keyPayload.key_id,
        }),
      },
    );

    if (!putRes.ok && putRes.status !== 204) {
      const body = await putRes.text();
      const message = `setActionsSecret: failed to set ${secretName} on ${owner}/${repo} (${String(putRes.status)}): ${body}`;
      if (options.throwOnFailure) {
        throw new BadGatewayException(message);
      }
      this.logger.warn(message);
    }
  }

  async setActionsSecretStrict(
    accessToken: string,
    owner: string,
    repo: string,
    secretName: string,
    secretValue: string,
  ): Promise<void> {
    await this.setActionsSecret(
      accessToken,
      owner,
      repo,
      secretName,
      secretValue,
      { throwOnFailure: true },
    );
  }

  async setActionsVariable(
    accessToken: string | null | undefined,
    owner: string,
    repo: string,
    variableName: string,
    variableValue: string,
    options: { throwOnFailure?: boolean } = {},
  ): Promise<void> {
    const fail = (message: string): void => {
      if (options.throwOnFailure) {
        throw new BadGatewayException(message);
      }
      this.logger.warn(message);
    };

    if (!accessToken) {
      fail(
        `setActionsVariable: no token available for ${owner}/${repo}/${variableName}, skipping`,
      );
      return;
    }

    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'cicd-workflow-product',
      'Content-Type': 'application/json',
    };
    const body = JSON.stringify({ name: variableName, value: variableValue });

    const patchRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/actions/variables/${variableName}`,
      { method: 'PATCH', headers, body },
    );

    if (patchRes.ok || patchRes.status === 204) {
      return;
    }

    if (patchRes.status !== 404) {
      const detail = await patchRes.text();
      fail(
        `setActionsVariable: failed to update ${variableName} on ${owner}/${repo} (${String(patchRes.status)}): ${detail}`,
      );
      return;
    }

    const createRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/actions/variables`,
      { method: 'POST', headers, body },
    );

    if (!createRes.ok && createRes.status !== 201) {
      const detail = await createRes.text();
      fail(
        `setActionsVariable: failed to create ${variableName} on ${owner}/${repo} (${String(createRes.status)}): ${detail}`,
      );
    }
  }

  async setActionsVariableStrict(
    accessToken: string,
    owner: string,
    repo: string,
    variableName: string,
    variableValue: string,
  ): Promise<void> {
    await this.setActionsVariable(
      accessToken,
      owner,
      repo,
      variableName,
      variableValue,
      { throwOnFailure: true },
    );
  }

  async ensureDeploymentEnvironment(input: {
    userId: string;
    repoFullName: string;
    environmentName: string;
    sourceBranch: string;
  }): Promise<void> {
    const token = await this.tokens.requireInstallationToken(
      input.userId,
      input.repoFullName,
      'its deployment environment cannot be provisioned',
    );
    const headers = {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'cicd-workflow-product',
      'Content-Type': 'application/json',
    };
    const base =
      'https://api.github.com/repos/' +
      input.repoFullName +
      '/environments/' +
      encodeURIComponent(input.environmentName);
    const fail = async (step: string, response: Response): Promise<never> => {
      throw new BadGatewayException(
        'GitHub rejected ' +
          step +
          ' for environment ' +
          input.environmentName +
          ' on ' +
          input.repoFullName +
          ' (' +
          String(response.status) +
          '): ' +
          (await response.text()),
      );
    };

    const environment = await this.http.fetchWithRetry(base, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        deployment_branch_policy: {
          protected_branches: false,
          custom_branch_policies: true,
        },
      }),
    });
    if (!environment.ok) await fail('the environment update', environment);

    const policiesUrl = base + '/deployment-branch-policies';
    const listed = await this.http.fetchWithRetry(
      policiesUrl + '?per_page=100',
      {
        method: 'GET',
        headers,
      },
    );
    if (!listed.ok) await fail('the branch policy list', listed);
    const { branch_policies: policies = [] } = (await listed.json()) as {
      branch_policies?: Array<{ id: number; name: string; type?: string }>;
    };

    for (const policy of policies) {
      if (policy.name === input.sourceBranch && policy.type !== 'tag') continue;
      const removed = await this.http.fetchWithRetry(
        policiesUrl + '/' + String(policy.id),
        { method: 'DELETE', headers },
      );
      if (!removed.ok && removed.status !== 404) {
        await fail('removing branch policy ' + policy.name, removed);
      }
    }

    if (
      !policies.some(
        (policy) => policy.name === input.sourceBranch && policy.type !== 'tag',
      )
    ) {
      const added = await this.http.fetchWithRetry(policiesUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: input.sourceBranch, type: 'branch' }),
      });
      if (!added.ok) await fail('the branch policy', added);
    }
  }
}
