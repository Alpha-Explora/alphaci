import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
} from '#kernel/ports/github.port';
import { RepositorySyncService } from './repository-sync.service';

export const SWEEP_INTERVAL_MS = 10 * 60_000;

@Injectable()
export class RepositorySyncWorker implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: Pick<
      GithubRepositoriesPort,
      'onRepositoryChanged'
    >,
    private readonly sync: RepositorySyncService,
  ) {}

  onModuleInit(): void {
    this.github.onRepositoryChanged(() => void this.sync.refreshAll(0));
    this.timer = setInterval(
      () => void this.sync.refreshAll(),
      SWEEP_INTERVAL_MS,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }
}
