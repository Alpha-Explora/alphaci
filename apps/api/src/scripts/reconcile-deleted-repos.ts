import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module.js';
import { ProjectReconciliationService } from '#modules/projects/index.js';

async function run(): Promise<void> {
  const logger = new Logger('ReconcileDeletedRepos');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const reconciliationService = app.get(ProjectReconciliationService);

    logger.log('Starting scheduled repository-deletion reconciliation…');
    const result = await reconciliationService.reconcileDeletedRepos();

    logger.log(
      `Done — ${String(result.total)} tracked project(s), ${String(
        result.checked,
      )} checked, deleted ${String(result.deleted)}, skipped ${String(
        result.skipped,
      )} (inconclusive GitHub check), ${String(
        result.outOfScope,
      )} out of scope (repo outside the enforced org).`,
    );
  } finally {
    await app.close();
  }
}

run().catch((err: unknown) => {
  console.error(
    '[reconcile-deleted-repos] Fatal error:',
    err instanceof Error ? err.message : String(err),
  );
  process.exitCode = 1;
});
