import { BadGatewayException } from '@nestjs/common';

import type {
  GitHubCommitFilesInput,
  GitHubCommitFilesResult,
  GitHubRepoFileProbe,
  GitHubRepoFilesResult,
  GitHubRepoPathsResult,
} from '#kernel/ports/github.port';
import type { GithubHttp } from './github-http';
import { userWriteRefusal } from './github-workspace.mapping';

interface TreeRow {
  tree?: { path?: string; type?: string }[];
  truncated?: boolean;
}

interface ContentsRow {
  content?: string;
  encoding?: string;
}

export class GithubRepoFilesClient {
  constructor(private readonly http: GithubHttp) {}

  async readRepoFiles(
    accessToken: string,
    repoFullName: string,
    ref: string,
    paths: readonly string[],
  ): Promise<GitHubRepoFilesResult> {
    const probes = await Promise.all(
      paths.map(async (path) => {
        const response = await this.http.fetchWithRetry(
          `https://api.github.com/repos/${repoFullName}/contents/${path
            .split('/')
            .map(encodeURIComponent)
            .join('/')}?ref=${encodeURIComponent(ref)}`,
          { headers: this.http.workspaceHeaders(accessToken) },
        );

        if (response.status === 401) {
          return 'unauthorized' as const;
        }
        if (response.status === 404) {
          return [path, { exists: false, content: null }] as const;
        }
        if (!response.ok) {
          const body = await response.text();
          throw new BadGatewayException(
            `GitHub file read failed (${String(response.status)}): ${body.slice(0, 300)}`,
          );
        }

        const payload = (await response.json()) as ContentsRow | ContentsRow[];
        const content =
          !Array.isArray(payload) &&
          payload.encoding === 'base64' &&
          payload.content
            ? Buffer.from(payload.content, 'base64').toString('utf8')
            : null;
        return [path, { exists: true, content }] as const;
      }),
    );

    if (probes.includes('unauthorized')) {
      return {
        read: false,
        reason: 'unauthorized',
        message:
          userWriteRefusal(401, false, repoFullName) ??
          'GitHub no longer accepts your sign-in.',
      };
    }

    const files: Record<string, GitHubRepoFileProbe> = {};
    for (const probe of probes) {
      if (probe !== 'unauthorized') {
        files[probe[0]] = probe[1];
      }
    }
    return { read: true, files };
  }

  async listRepoPaths(
    accessToken: string,
    repoFullName: string,
    ref: string,
  ): Promise<GitHubRepoPathsResult> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
      { headers: this.http.workspaceHeaders(accessToken) },
    );
    if (response.status === 401) {
      return {
        read: false,
        reason: 'unauthorized',
        message:
          userWriteRefusal(401, false, repoFullName) ??
          'GitHub no longer accepts your sign-in.',
      };
    }
    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub tree read failed (${String(response.status)}): ${body.slice(0, 300)}`,
      );
    }
    const payload = (await response.json()) as TreeRow;
    const paths = (payload.tree ?? [])
      .filter(
        (entry) => entry.type === 'blob' && typeof entry.path === 'string',
      )
      .map((entry) => entry.path as string);
    return { read: true, paths, truncated: payload.truncated === true };
  }

  async commitFilesToNewBranch(
    accessToken: string,
    repoFullName: string,
    input: GitHubCommitFilesInput,
  ): Promise<GitHubCommitFilesResult> {
    const api = `https://api.github.com/repos/${repoFullName}`;
    const headers = {
      ...this.http.workspaceHeaders(accessToken),
      'Content-Type': 'application/json',
    };

    const refused = (status: number, rateLimited: boolean) => {
      const message = userWriteRefusal(status, rateLimited, repoFullName);
      if (!message) {
        return null;
      }
      return {
        committed: false,
        reason: status === 401 ? 'unauthorized' : 'forbidden',
        message,
      } as const;
    };

    const post = async (url: string, body: unknown) =>
      this.http.fetchWithRetry(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

    let baseSha: string;
    if (input.fromSha) {
      baseSha = input.fromSha;
    } else {
      const baseRes = await this.http.fetchWithRetry(
        `${api}/git/ref/heads/${input.fromBranch
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`,
        { headers: this.http.workspaceHeaders(accessToken) },
      );
      if (baseRes.status === 404) {
        return {
          committed: false,
          reason: 'base_missing',
          message: `Branch '${input.fromBranch}' does not exist in ${repoFullName}.`,
        };
      }
      const baseRefusal = refused(
        baseRes.status,
        baseRes.headers?.get('x-ratelimit-remaining') === '0',
      );
      if (baseRefusal) {
        return baseRefusal;
      }
      baseSha = (
        await this.requireOk<{ object: { sha: string } }>(
          baseRes,
          'branch lookup',
        )
      ).object.sha;
    }

    const commitRes = await this.http.fetchWithRetry(
      `${api}/git/commits/${baseSha}`,
      { headers: this.http.workspaceHeaders(accessToken) },
    );
    const baseCommit = await this.requireOk<{ tree: { sha: string } }>(
      commitRes,
      'base commit lookup',
    );

    const treeEntries: {
      path: string;
      mode: '100644';
      type: 'blob';
      sha: string;
    }[] = [];
    for (const file of input.files) {
      const blobRes = await post(`${api}/git/blobs`, {
        content: file.content,
        encoding: 'utf-8',
      });
      const blobRefusal = refused(
        blobRes.status,
        blobRes.headers?.get('x-ratelimit-remaining') === '0',
      );
      if (blobRefusal) {
        return blobRefusal;
      }
      const blob = await this.requireOk<{ sha: string }>(
        blobRes,
        'blob upload',
      );
      treeEntries.push({
        path: file.path,
        mode: '100644',
        type: 'blob',
        sha: blob.sha,
      });
    }

    const treeRes = await post(`${api}/git/trees`, {
      base_tree: baseCommit.tree.sha,
      tree: treeEntries,
    });
    const tree = await this.requireOk<{ sha: string }>(
      treeRes,
      'tree creation',
    );

    const newCommitRes = await post(`${api}/git/commits`, {
      message: input.message,
      tree: tree.sha,
      parents: [baseSha],
    });
    const commit = await this.requireOk<{ sha: string }>(
      newCommitRes,
      'commit creation',
    );

    if (input.fromSha) {
      const headNow = await this.readBranchHead(
        accessToken,
        repoFullName,
        input.fromBranch,
      );
      if (headNow !== input.fromSha) {
        return {
          committed: false,
          reason: 'base_moved',
          message: `Branch '${input.fromBranch}' moved while the change was being built. Run it again.`,
        };
      }
    }
    const refRes = input.replaceExisting
      ? await this.http.fetchWithRetry(
          `${api}/git/refs/heads/${input.newBranch
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`,
          {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ sha: commit.sha }),
          },
        )
      : await post(`${api}/git/refs`, {
          ref: `refs/heads/${input.newBranch}`,
          sha: commit.sha,
        });
    if (refRes.status === 422 || (input.replaceExisting && !refRes.ok)) {
      return {
        committed: false,
        reason: 'branch_exists',
        message: `Branch '${input.newBranch}' already exists.`,
      };
    }
    await this.requireOk<unknown>(refRes, 'branch creation');

    return { committed: true, commitSha: commit.sha };
  }

  async readBranchHead(
    accessToken: string,
    repoFullName: string,
    branch: string,
  ): Promise<string | null> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/git/ref/heads/${branch
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      { headers: this.http.workspaceHeaders(accessToken) },
    );
    if (response.status === 404) {
      return null;
    }
    const ref = await this.requireOk<{ object: { sha: string } }>(
      response,
      'branch lookup',
    );
    return ref.object.sha;
  }

  private async requireOk<T>(
    response: Awaited<ReturnType<GithubHttp['fetchWithRetry']>>,
    what: string,
  ): Promise<T> {
    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub ${what} failed (${String(response.status)}): ${body.slice(0, 300)}`,
      );
    }
    return (await response.json()) as T;
  }
}
