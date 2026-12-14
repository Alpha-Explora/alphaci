import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from 'pg';

import type { AppConfig } from '#kernel/config/app.config';
import { postgresSslConfig } from '#kernel/db/postgres-ssl.config.js';

const SERVICE_SCHEMA_SEARCH_PATH = [
  'identity',
  'billing',
  'github_app',
  'projects',
  'platform',
  'workflow',
  'ci',
  'env_provisioning',
  'public',
].join(',');

export interface SqlExecutor {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly config: AppConfig;
  private readonly pool: Pool | null;

  constructor(private readonly configService: ConfigService) {
    this.config = this.configService.getOrThrow<AppConfig>('app');

    if (!this.config.supabase.dbUrl) {
      this.pool = null;
      this.logger.warn(
        'DATABASE_URL (or SUPABASE_DB_URL) is missing. Database-backed features are disabled.',
      );
      return;
    }

    this.logConnectionFingerprint(this.config.supabase.dbUrl);

    const sslConfig = postgresSslConfig(
      this.config.supabase.dbUrl,
      this.config.supabase.dbCaCert,
    );

    const sslMode =
      sslConfig === false
        ? 'disabled (local database)'
        : typeof sslConfig === 'object'
          ? 'verify with pinned CA (SUPABASE_DB_CA_CERT)'
          : 'verify against system CA bundle (no SUPABASE_DB_CA_CERT set)';
    this.logger.log(`Postgres pool initialising; TLS mode: ${sslMode}`);

    this.pool = new Pool({
      connectionString: this.config.supabase.dbUrl,
      ssl: sslConfig,
      max: 3,
      connectionTimeoutMillis: 10_000,
      query_timeout: 10_000,
      statement_timeout: 10_000,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      options: `-c search_path=${SERVICE_SCHEMA_SEARCH_PATH}`,
    });

    this.pool.on('error', (err) => {
      this.logger.warn(
        `Idle Postgres client error (connection dropped, will be replaced): ${err.message}`,
      );
    });
  }

  private logConnectionFingerprint(dbUrl: string): void {
    try {
      const u = new URL(dbUrl);
      const rawPwLen = u.password.length;
      const decodedPwLen = decodeURIComponent(u.password).length;
      this.logger.log(
        `Postgres target: host=${u.hostname} port=${u.port || '(default)'} ` +
          `user=${u.username} db=${u.pathname.replace(/^\//, '') || '(default)'} ` +
          `passwordLength=${decodedPwLen}` +
          (rawPwLen !== decodedPwLen ? ` (url-encoded; raw=${rawPwLen})` : ''),
      );
    } catch {
      this.logger.error(
        'DATABASE_URL is not a parseable connection URL. Check for stray ' +
          'whitespace, a missing scheme (postgres://), or unencoded special ' +
          'characters in the password.',
      );
    }
  }

  isEnabled(): boolean {
    return this.pool !== null;
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values: unknown[] = [],
  ): Promise<QueryResult<T>> {
    const pool = this.getPoolOrThrow();

    try {
      return await pool.query<T>(text, values);
    } catch (error) {
      if (this.isRetryableConnectionError(error)) {
        this.logger.warn(
          `Postgres query hit a stale connection; retrying once: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        try {
          return await pool.query<T>(text, values);
        } catch (retryError) {
          throw this.classifyDbError(retryError);
        }
      }
      throw this.classifyDbError(error);
    }
  }

  private classifyDbError(error: unknown): Error {
    const code = this.errorCode(error);

    if (code === '28P01' || code === '28000') {
      this.logger.error(
        `Database rejected credentials (SQLSTATE ${code}). This is a credential/connection problem, not an application bug — verify SUPABASE_DB_URL's user/password against the live Supabase project (e.g. after a password rotation or a deploy with a stale env var).`,
      );
      return new ServiceUnavailableException(
        'Database authentication failed. The service cannot reach its database.',
      );
    }

    if (this.isRetryableConnectionError(error)) {
      this.logger.error(
        `Database unreachable (${code || 'transport error'}); returning 503.`,
      );
      return new ServiceUnavailableException(
        'Database temporarily unavailable. Please retry.',
      );
    }

    return error instanceof Error ? error : new Error(String(error));
  }

  private errorCode(error: unknown): string {
    return typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  }

  private isRetryableConnectionError(error: unknown): boolean {
    const code = this.errorCode(error);
    const retryableCodes = new Set([
      '08000',
      '08003',
      '08006',
      '57P01',
      '57P02',
      '57P03',
      'ECONNRESET',
      'EPIPE',
      'ETIMEDOUT',
      'ENOTFOUND',
      'ECONNREFUSED',
      'ENETUNREACH',
      'EHOSTUNREACH',
    ]);
    if (retryableCodes.has(code)) {
      return true;
    }

    const message =
      error instanceof Error ? error.message.toLowerCase() : String(error);
    return (
      message.includes('connection terminated') ||
      message.includes('server closed the connection') ||
      message.includes('connection ended unexpectedly') ||
      message.includes('client has encountered a connection error')
    );
  }

  async withClient<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const pool = this.getPoolOrThrow();

    let client: PoolClient;
    try {
      client = await this.acquireLiveClient(pool);
    } catch (error) {
      throw this.classifyDbError(error);
    }

    try {
      return await fn(client);
    } catch (error) {
      throw this.classifyDbError(error);
    } finally {
      client.release();
    }
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    return this.withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError: unknown) => {
          this.logger.warn(
            `Postgres transaction rollback failed: ${String(rollbackError)}`,
          );
        });
        throw error;
      }
    });
  }

  private async acquireLiveClient(pool: Pool): Promise<PoolClient> {
    const client = await pool.connect();
    try {
      await client.query('SELECT 1');
      return client;
    } catch (error) {
      client.release(true);
      if (!this.isRetryableConnectionError(error)) {
        throw error;
      }
      this.logger.warn(
        `Pooled connection was stale on checkout; acquiring a fresh one: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      const fresh = await pool.connect();
      try {
        await fresh.query('SELECT 1');
        return fresh;
      } catch (retryError) {
        fresh.release(true);
        throw retryError;
      }
    }
  }

  async close(): Promise<void> {
    if (!this.pool) {
      return;
    }

    await this.pool.end();
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }

  private getPoolOrThrow(): Pool {
    if (!this.pool) {
      throw new ServiceUnavailableException(
        'Database is not configured. Set DATABASE_URL.',
      );
    }

    return this.pool;
  }
}
