import { unavailable } from '#kernel/http/coded-errors';
import type { GitHubRelease } from '#kernel/ports/github.port';
import type { GithubHttp } from './github-http';

interface GitHubReleaseRow {
  tag_name?: string;
  target_commitish?: string;
  draft?: boolean;
  published_at?: string | null;
  assets?: Array<{ id: number; name?: string; size?: number }>;
}

const COMMIT_SHA = /^[0-9a-f]{40}$/;

function release(row: GitHubReleaseRow): GitHubRelease {
  const target = row.target_commitish ?? '';
  return {
    tagName: row.tag_name ?? '',
    commitSha: COMMIT_SHA.test(target) ? target : null,
    publishedAt: row.draft ? null : (row.published_at ?? null),
    assets: (row.assets ?? []).map((asset) => ({
      id: asset.id,
      name: asset.name ?? '',
      size: asset.size ?? 0,
    })),
  };
}

export class GithubReleasesClient {
  constructor(private readonly http: GithubHttp) {}

  async listReleases(
    accessToken: string,
    repoFullName: string,
  ): Promise<GitHubRelease[]> {
    const rows = await this.http.workspaceGet<GitHubReleaseRow[]>(
      `https://api.github.com/repos/${repoFullName}/releases?per_page=100`,
      accessToken,
      'release list',
    );
    return (rows ?? []).map(release);
  }

  async getLatestRelease(
    accessToken: string,
    repoFullName: string,
  ): Promise<GitHubRelease | null> {
    const row = await this.http.workspaceGet<GitHubReleaseRow>(
      `https://api.github.com/repos/${repoFullName}/releases/latest`,
      accessToken,
      'latest release',
    );
    return row ? release(row) : null;
  }

  async releaseAssetUrl(
    accessToken: string,
    repoFullName: string,
    assetId: number,
  ): Promise<string | null> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/releases/assets/${String(assetId)}`,
      {
        headers: {
          ...this.http.workspaceHeaders(accessToken),
          Accept: 'application/octet-stream',
        },
        redirect: 'manual',
      },
    );
    if (response.status === 404) return null;
    const location = response.headers.get('location');
    if (response.status !== 302 || !location) {
      throw unavailable(
        'GITHUB_DOWNLOAD_UNAVAILABLE',
        `GitHub gave no download link (${String(response.status)})`,
      );
    }
    return location;
  }
}
