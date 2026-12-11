import './preload-env.js';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { Pool } from 'pg';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from '#kernel/http/filters/all-exceptions.filter.js';
import {
  BODY_SIZE_LIMIT,
  corsOptions,
  helmetConfig,
  helmetConfigSwagger,
} from '#kernel/config/security.config.js';
import type { AppConfig } from '#kernel/config/app.config.js';
import { postgresSslConfig } from '#kernel/db/postgres-ssl.config.js';

export async function createHttpApplication(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  return configureHttpApplication(app);
}

export function configureHttpApplication(
  app: NestExpressApplication,
): NestExpressApplication {
  const logger = new Logger('Bootstrap');
  const configService = app.get(ConfigService);
  const appCfg = configService.getOrThrow<AppConfig>('app');

  app.set('trust proxy', appCfg.trustProxyHops);

  const enableSwagger = configService.get<string>('ENABLE_SWAGGER') === 'true';

  let sessionStore: session.Store | undefined;
  if (appCfg.session.storeDriver === 'postgres' && appCfg.supabase.dbUrl) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const connectPg = require('connect-pg-simple') as (
      s: typeof session,
    ) => new (options: Record<string, unknown>) => session.Store;
    const PgStore = connectPg(session);
    const sessionPool = new Pool({
      connectionString: appCfg.supabase.dbUrl,
      ssl: postgresSslConfig(appCfg.supabase.dbUrl, appCfg.supabase.dbCaCert),
      max: 2,
    });
    sessionPool.on('error', (err) => {
      logger.warn(
        `Idle session-store Postgres client error (connection dropped, will be replaced): ${err.message}`,
      );
    });
    sessionStore = new PgStore({
      pool: sessionPool,
      tableName: 'session',
      createTableIfMissing: true,
    });
  }

  app.use(
    session({
      name: appCfg.session.name,
      secret: appCfg.session.secret,
      resave: false,
      saveUninitialized: false,
      store: sessionStore,
      cookie: {
        httpOnly: true,
        secure: appCfg.session.secure,
        sameSite: appCfg.session.sameSite,
        maxAge: appCfg.session.maxAgeMs,
        ...(appCfg.session.cookieDomain
          ? { domain: appCfg.session.cookieDomain }
          : {}),
      },
    }),
  );

  app.use(helmet(enableSwagger ? helmetConfigSwagger : helmetConfig));

  app.use(
    express.json({
      limit: BODY_SIZE_LIMIT,
      verify: (req: express.Request & { rawBody?: Buffer }, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: BODY_SIZE_LIMIT }));

  app.enableShutdownHooks();

  app.setGlobalPrefix('api/v1');

  const allowedOriginsEnv = configService.get<string>('ALLOWED_ORIGINS');
  const allowedPatternsEnv = configService.get<string>(
    'ALLOWED_ORIGIN_PATTERNS',
  );
  app.enableCors(corsOptions(allowedOriginsEnv, allowedPatternsEnv));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  if (enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Tribe Backend')
      .setDescription('Tribe Backend API')
      .setVersion('1.0.0')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/v1/docs', app, document);
    logger.log('Swagger docs available at /api/v1/docs');
  }

  return app;
}

async function bootstrap(): Promise<void> {
  const app = await createHttpApplication();
  const port = parseInt(process.env['PORT'] ?? '4000', 10);
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`Application running on 0.0.0.0:${String(port)}`);
}

if (require.main === module) {
  void bootstrap();
}
