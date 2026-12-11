import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';

export const BODY_SIZE_LIMIT = '5mb';

export const helmetConfig = {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  noSniff: true,
  referrerPolicy: { policy: 'no-referrer' as const },
  frameguard: false,
};

export const helmetConfigSwagger = {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  noSniff: true,
  referrerPolicy: { policy: 'no-referrer' as const },
  frameguard: false,
};

export function corsOptions(
  allowedOriginsEnv?: string,
  allowedPatternsEnv?: string,
): CorsOptions {
  const whitelist = new Set(
    (allowedOriginsEnv ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  );

  const patterns: RegExp[] = (allowedPatternsEnv ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .flatMap((p) => {
      try {
        return [new RegExp(`^${p}$`)];
      } catch {
        return [];
      }
    });

  function isAllowed(origin: string): boolean {
    if (whitelist.has(origin)) return true;
    if (origin.startsWith('https://')) {
      return patterns.some((re) => re.test(origin));
    }
    return false;
  }

  return {
    origin: (
      requestOrigin: string | undefined,
      callback: (err: Error | null, origin?: boolean | string) => void,
    ) => {
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      if (isAllowed(requestOrigin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin '${requestOrigin}' is not allowed`));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Correlation-ID',
      'X-Request-Id',
    ],
    exposedHeaders: ['X-Correlation-ID', 'X-Request-Id'],
    credentials: true,
    maxAge: 86400,
  };
}
