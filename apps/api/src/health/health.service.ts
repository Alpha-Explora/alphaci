import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '#kernel/db/database.service.js';
import type { AppConfig } from '#kernel/config/app.config.js';

const DATABASE_PROBE_TIMEOUT_MS = 3_000;

export type HealthStatus = 'ok' | 'degraded' | 'error';

export interface HealthChecks {
  database: boolean;
  apiCenter: boolean;
}

export interface HealthDeployInfo {
  gitCommit: string;
  githubEnforcedOrg: string;
  githubAppConfigured: boolean;
  githubAppId: string;
  githubAppSlug: string;
}

export interface HealthProviderInfo {
  renderConfigured: boolean;
  vercelConfigured: boolean;
  vercelManagedReady: boolean;
}

export interface HealthResponse {
  status: HealthStatus;
  uptimeSeconds: number;
  checks: HealthChecks;
  deploy: HealthDeployInfo;
  providers: HealthProviderInfo;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
  ) {}

  async getStatus(): Promise<HealthResponse> {
    const database = await this.pingDatabase();

    const status: HealthStatus = database ? 'ok' : 'error';
    const github = this.configService.get<AppConfig>('app')?.github;
    const managed =
      this.configService.get<AppConfig>('app')?.envProvisioning?.flowciManaged;

    return {
      status,
      uptimeSeconds: Math.floor(process.uptime()),
      checks: { database, apiCenter: true },
      deploy: {
        gitCommit: process.env['RENDER_GIT_COMMIT'] ?? 'unknown',
        githubEnforcedOrg: github?.enforcedOrg || '(empty)',
        githubAppConfigured: Boolean(github?.appId && github?.appPrivateKey),
        githubAppId: github?.appId || '(empty)',
        githubAppSlug: github?.appSlug || '(empty)',
      },
      providers: {
        renderConfigured: Boolean(managed?.renderToken?.trim()),
        vercelConfigured: Boolean(managed?.vercelToken?.trim()),
        vercelManagedReady: Boolean(
          managed?.vercelToken?.trim() && managed?.vercelTeamId?.trim(),
        ),
      },
    };
  }

  private async pingDatabase(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), DATABASE_PROBE_TIMEOUT_MS);
    });
    const probe = Promise.resolve()
      .then(() => this.databaseService.query('SELECT 1'))
      .then(() => true)
      .catch(() => false);

    try {
      return await Promise.race([probe, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
