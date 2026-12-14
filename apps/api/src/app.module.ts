import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { appConfig } from '#kernel/config/app.config.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { validateEnv } from '#kernel/config/env.validation.js';
import { CorrelationIdMiddleware } from '#kernel/http/middleware/correlation-id.middleware.js';
import { HealthModule } from './health/health.module.js';
import { CompositionModule } from '#kernel/composition/composition.module.js';

import { IdentityAccessModule } from '#modules/identity-access/identity-access.module.js';
import { BillingModule } from '#modules/billing/billing.module.js';
import { PipelinesModule } from '#modules/pipelines/pipelines.module.js';
import { ProjectsModule } from '#modules/projects/projects.module.js';
import { RuntimeModule } from '#modules/runtime/runtime.module.js';
import {
  isOnpremMachineRoute,
  ONPREM_AGENT_THROTTLERS,
  OnpremMachineThrottlerGuard,
} from '#modules/runtime/index.js';
import { FixedWindowThrottlerStorage } from '#kernel/http/throttling/fixed-window-throttler.storage.js';
import { PlatformOpsModule } from '#modules/platform-ops/platform-ops.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      ignoreEnvFile: process.env['ALPHACI_IGNORE_ENV_FILE'] === 'true',
      cache: true,
      load: [appConfig],
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: 60_000,
          limit: 60,
          skipIf: isOnpremMachineRoute,
        },
        ...ONPREM_AGENT_THROTTLERS,
      ],
      storage: new FixedWindowThrottlerStorage(),
    }),
    CompositionModule,
    HealthModule,

    IdentityAccessModule,
    BillingModule,
    PipelinesModule,
    ProjectsModule,
    RuntimeModule,
    PlatformOpsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: OnpremMachineThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
