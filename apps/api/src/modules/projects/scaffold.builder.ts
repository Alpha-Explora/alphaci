import { browserTestDevDependencies } from './application/workflows/browser-test-dependencies';
import { buildApiTestStarterFiles } from './scaffolds/api-test-starter';
import { buildBrowserTestStarterFiles } from './scaffolds/browser-test-starter';
import { buildDotnetStandaloneScaffold } from './scaffolds/dotnet-scaffold';
import type { ScaffoldFile } from './scaffolds/scaffold-file';
import {
  normalizeProjectStack,
  SCAFFOLD_RUNTIME_CONTRACTS,
} from './scaffolds/service-runtime-contract';
import { normalizeRepoShape } from './domain/repo-shape';
import { NPM_INSTALL_COOLDOWN } from './domain/npm-install-cooldown.rule';

export type { ScaffoldFile } from './scaffolds/scaffold-file';

export interface BuildScaffoldOptions {
  serviceName: string;
  stack: string;
  includeDocker: boolean;
  nodeVersion?: string;
  runtimeVersion?: string;
  sonarProjectKey?: string;
  repoShape?: string;
  frontendStack?: string;
  frontendServiceName?: string;
  backendServiceName?: string;
}

function toPackageName(name: string): string {
  return (
    name
      .toLowerCase()
      .replaceAll(/[^a-z0-9-]+/g, '-')
      .replaceAll(/^-+|-+$/g, '') || 'service'
  );
}

function buildGitignore(): string {
  return [
    'node_modules/',
    'dist/',
    'build/',
    '.env',
    '.env.local',
    '.env.*.local',
    'coverage/',
    '*.log',
    'npm-debug.log*',
    '.DS_Store',
    '.turbo/',
    '.next/',
    'out/',
  ].join('\n');
}

const SCAFFOLD_DEV_DEPENDENCIES: Record<string, string> = {
  typescript: '^5.6.3',
  eslint: '^9.17.0',
  'typescript-eslint': '^8.18.0',
  jest: '^30.0.0',
  'ts-jest': '^29.4.0',
  '@types/jest': '^30.0.0',
  'ts-node': '^10.9.2',
  '@types/node': '^22.10.0',
};

function buildPackageJson(packageName: string, stack: string): string {
  const isNextJs = stack === 'nextjs';
  const isNestJs = stack === 'nestjs';

  let scripts: Record<string, string>;
  if (isNextJs) {
    scripts = {
      build: 'next build',
      start: 'next start',
      dev: 'next dev',
      test: 'jest',
      typecheck: 'tsc --noEmit',
      lint: 'eslint src tests',
    };
  } else if (isNestJs) {
    scripts = {
      build: 'tsc -p tsconfig.build.json',
      start: 'node dist/main.js',
      dev: 'ts-node src/main.ts',
      test: 'jest',
      typecheck: 'tsc --noEmit',
      lint: 'eslint src tests',
    };
  } else {
    scripts = {
      build: 'tsc -p tsconfig.build.json',
      start: 'node dist/index.js',
      dev: 'ts-node src/index.ts',
      test: 'jest',
      typecheck: 'tsc --noEmit',
      lint: 'eslint src tests',
    };
  }

  const pkg = {
    name: packageName,
    version: '0.1.0',
    private: true,
    scripts,
    dependencies: {} as Record<string, string>,
    devDependencies: { ...SCAFFOLD_DEV_DEPENDENCIES } as Record<string, string>,
    overrides: undefined as Record<string, string> | undefined,
  };

  if (isNestJs) {
    pkg.dependencies['@nestjs/common'] = '^11.0.0';
    pkg.dependencies['@nestjs/core'] = '^11.0.0';
    pkg.dependencies['@nestjs/platform-express'] = '^11.0.0';
    pkg.dependencies['reflect-metadata'] = '^0.2.2';
    pkg.dependencies['rxjs'] = '^7.8.1';
    pkg.devDependencies['@nestjs/testing'] = '^11.0.0';
  }

  if (isNextJs) {
    pkg.dependencies['next'] = '^15.1.0';
    pkg.dependencies['react'] = '^19.0.0';
    pkg.dependencies['react-dom'] = '^19.0.0';
    pkg.devDependencies['@types/react'] = '^19.0.0';
    pkg.devDependencies['@types/react-dom'] = '^19.0.0';
    pkg.overrides = { postcss: '^8.5.30' };
  }

  if (stack === 'react') {
    scripts.build = 'vite build';
    scripts.dev = 'vite --host 0.0.0.0';
    scripts.start = 'vite preview --host 0.0.0.0';
    pkg.dependencies['react'] = '^19.0.0';
    pkg.dependencies['react-dom'] = '^19.0.0';
    pkg.devDependencies['@types/react'] = '^19.0.0';
    pkg.devDependencies['@types/react-dom'] = '^19.0.0';
    pkg.devDependencies['vite'] = '8.3.0';
  }

  if (isNextJs || stack === 'react') {
    scripts['test:e2e'] = 'playwright test';
    Object.assign(pkg.devDependencies, browserTestDevDependencies());
  }

  return JSON.stringify(pkg, null, 2);
}

function buildTsConfig(stack: string): string {
  const isNextJs = stack === 'nextjs';
  const isReact = stack === 'react';
  const isFrontend = isNextJs || isReact;

  const config = {
    compilerOptions: {
      target: 'ES2022',
      module: isFrontend ? 'ESNext' : 'NodeNext',
      moduleResolution: isFrontend ? 'bundler' : 'NodeNext',
      strict: true,
      ...(isFrontend ? { jsx: 'react-jsx' } : {}),
      lib: isFrontend ? ['ES2022', 'DOM'] : ['ES2022'],
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
    },
    include: ['src', 'tests'],
    exclude: ['node_modules', 'dist'],
  };

  return JSON.stringify(config, null, 2);
}

function buildBuildTsConfig(): string {
  return JSON.stringify(
    {
      extends: './tsconfig.json',
      compilerOptions: {
        rootDir: 'src',
        outDir: 'dist',
      },
      include: ['src'],
      exclude: ['node_modules', 'dist'],
    },
    null,
    2,
  );
}

function buildJestConfig(): string {
  return [
    "import type { Config } from 'jest';",
    '',
    'const config: Config = {',
    "  preset: 'ts-jest',",
    "  testEnvironment: 'node',",
    '  testMatch: [',
    "    '**/*.spec.ts',",
    "    '**/*.test.ts',",
    "    '**/*.spec.tsx',",
    "    '**/*.test.tsx',",
    '  ],',
    '  // Browser suites live in tests/e2e and are named *.e2e-spec.ts, which the',
    '  // patterns above already miss. Ignored explicitly as well, so renaming one',
    '  // cannot drag it into the unit runner, where page.goto fails in a way that',
    '  // reads like an application bug rather than a misplaced file.',
    "  testPathIgnorePatterns: ['/node_modules/', '/tests/e2e/'],",
    '  // json-summary is the one that matters: it writes coverage-summary.json,',
    '  // which is the ONLY file the CI coverage gate reads. Jest defaults to',
    '  // clover, json, lcov and text - none of them that - so a suite could pass,',
    '  // write three reports, and still fail the gate with',
    '  // "coverage/coverage-summary.json not found". lcov is kept for SonarCloud',
    '  // and text for the log.',
    "  coverageReporters: ['text', 'lcov', 'json-summary'],",
    "  coverageDirectory: 'coverage',",
    '};',
    '',
    'export default config;',
  ].join('\n');
}

function buildSonarProperties(
  serviceName: string,
  sonarProjectKey?: string,
): string {
  return [
    `sonar.projectKey=${sonarProjectKey ?? serviceName}`,
    `sonar.projectName=${serviceName}`,
    'sonar.sources=src',
    'sonar.tests=src,tests',
    'sonar.test.inclusions=**/*.spec.ts,**/*.test.ts,**/*.spec.tsx,**/*.test.tsx',
    'sonar.typescript.lcov.reportPaths=coverage/lcov.info',
    'sonar.coverage.exclusions=**/*.spec.ts,**/*.test.ts,**/*.spec.tsx,**/*.test.tsx',
  ].join('\n');
}

function buildEntryPoint(serviceName: string): string {
  return [`export const SERVICE_NAME = '${serviceName}';`].join('\n');
}

function buildEntrySpec(serviceName: string, importPath = './index'): string {
  return [
    `import { SERVICE_NAME } from '${importPath}';`,
    '',
    `describe('${serviceName}', () => {`,
    "  it('should export SERVICE_NAME', () => {",
    `    expect(SERVICE_NAME).toBe('${serviceName}');`,
    '  });',
    '});',
  ].join('\n');
}

function buildTestsReadme(): string {
  return [
    '# Tests',
    '',
    'This folder is the home for all test suites in this repository.',
    '',
    '| Folder | Purpose |',
    '| ------ | ------- |',
    '| `unit/` | Unit tests. Run by `npm test` and enforced with coverage in CI. |',
    '',
    '## Conventions',
    '',
    '- Unit test files end with `.spec.ts` or `.test.ts` (`.tsx` for React components).',
    '- Mirror the `src/` structure: `src/user/user.service.ts` is tested by `tests/unit/user/user.service.spec.ts`.',
    '- Co-located specs inside `src/` also work, but `tests/unit/` is the checked convention: CI verifies this folder exists.',
    '- When you add end-to-end suites, keep them in `tests/e2e/` and name files `*.e2e-spec.ts` so the unit test runner does not pick them up.',
    '- Frontends start with four browser checks in `tests/e2e/` (pages, links, accessibility, visual). Add routes to `PAGES` in `tests/e2e/support.ts` as the app grows.',
    '',
  ].join('\n');
}

function buildEslintConfig(): string {
  return [
    "import tseslint from 'typescript-eslint';",
    '',
    'export default tseslint.config(',
    "  { ignores: ['dist/', 'coverage/', '.next/', 'out/', 'node_modules/'] },",
    '  ...tseslint.configs.recommended,',
    '  {',
    '    // A leading underscore marks a parameter kept for its signature, like',
    '    // the mask(_page) hook in the visual browser test.',
    '    rules: {',
    "      '@typescript-eslint/no-unused-vars': [",
    "        'error',",
    "        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },",
    '      ],',
    '    },',
    '  },',
    ');',
    '',
  ].join('\n');
}

function buildEnvExample(stack: string): string {
  const isFrontend =
    normalizeProjectStack(stack) === 'nextjs' ||
    normalizeProjectStack(stack) === 'react';

  if (isFrontend) {
    return [
      'NODE_ENV=development',
      '',
      '# Backend API base URL. On managed hosting ALPHACI sets this to the',
      '# deployed backend service URL (e.g. https://<service>-uat.onrender.com).',
      'NEXT_PUBLIC_API_URL=http://localhost:4000',
      'API_URL=http://localhost:4000',
    ].join('\n');
  }

  return [
    'NODE_ENV=development',
    `PORT=${SCAFFOLD_RUNTIME_CONTRACTS[normalizeProjectStack(stack)].containerPort}`,
    '',
    '# Origins allowed to call this API. On managed hosting ALPHACI sets these',
    '# to the deployed frontend URL(s).',
    'CORS_ORIGINS=http://localhost:3000',
    'FRONTEND_URL=http://localhost:3000',
  ].join('\n');
}

function buildNestAppModule(): string {
  return [
    "import { Module } from '@nestjs/common';",
    '',
    "import { HealthController } from './health.controller.js';",
    '',
    '@Module({ imports: [], controllers: [HealthController], providers: [] })',
    'export class AppModule {}',
  ].join('\n');
}

function buildNestHealthController(serviceName: string): string {
  return [
    "import { Controller, Get } from '@nestjs/common';",
    '',
    `@Controller('${SCAFFOLD_RUNTIME_CONTRACTS.nestjs.healthPath.slice(1)}')`,
    'export class HealthController {',
    '  @Get()',
    '  check(): { status: string; service: string; uptimeSeconds: number } {',
    '    return {',
    "      status: 'ok',",
    `      service: '${serviceName}',`,
    '      uptimeSeconds: Math.floor(process.uptime()),',
    '    };',
    '  }',
    '}',
  ].join('\n');
}

function buildNestHealthControllerSpec(serviceName: string): string {
  return [
    "import { HealthController } from '../../src/health.controller';",
    '',
    "describe('HealthController', () => {",
    "  it('reports the service is up', () => {",
    '    const body = new HealthController().check();',
    '',
    "    expect(body.status).toBe('ok');",
    `    expect(body.service).toBe('${serviceName}');`,
    '    expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);',
    '  });',
    '});',
  ].join('\n');
}

function buildNestMain(): string {
  return [
    "import { NestFactory } from '@nestjs/core';",
    "import { AppModule } from './app.module.js';",
    '',
    'async function bootstrap(): Promise<void> {',
    '  const app = await NestFactory.create(AppModule);',
    '  // A browser only lets a frontend on another origin call this API when',
    '  // that origin is listed here. ALPHACI sets CORS_ORIGINS to the deployed',
    "  // frontend's address on managed hosting; a local run falls back to the",
    '  // frontend dev server.',
    '  app.enableCors({',
    "    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')",
    "      .split(',')",
    '      .map((origin) => origin.trim())',
    '      .filter(Boolean),',
    '  });',
    `  await app.listen(process.env.PORT ?? ${SCAFFOLD_RUNTIME_CONTRACTS.nestjs.containerPort});`,
    '}',
    '',
    'void bootstrap();',
  ].join('\n');
}

function buildNextPage(serviceName: string): string {
  return [
    'export default function Home() {',
    '  return (',
    '    <main>',
    `      <h1>${serviceName}</h1>`,
    '    </main>',
    '  );',
    '}',
  ].join('\n');
}

function buildNextLayout(serviceName: string): string {
  return [
    "import type { ReactNode } from 'react';",
    '',
    'export const metadata = {',
    `  title: '${serviceName}',`,
    '};',
    '',
    'export default function RootLayout({ children }: { children: ReactNode }) {',
    '  return (',
    '    <html lang="en">',
    '      <body>{children}</body>',
    '    </html>',
    '  );',
    '}',
  ].join('\n');
}

function buildNextConfig(): string {
  return [
    "import type { NextConfig } from 'next';",
    '',
    'const config: NextConfig = {};',
    'export default config;',
  ].join('\n');
}

function buildReactApp(serviceName: string): string {
  return [
    'export interface AppProps {',
    '  title?: string;',
    '}',
    '',
    `export function App({ title = '${serviceName}' }: AppProps) {`,
    '  return (',
    '    <main>',
    '      <h1>{title}</h1>',
    '    </main>',
    '  );',
    '}',
  ].join('\n');
}

function buildReactEntryPoint(): string {
  return [
    "import { StrictMode } from 'react';",
    "import { createRoot } from 'react-dom/client';",
    "import { App } from './App';",
    '',
    "const root = document.getElementById('root');",
    "if (!root) throw new Error('Missing root element');",
    '',
    'createRoot(root).render(',
    '  <StrictMode>',
    '    <App />',
    '  </StrictMode>,',
    ');',
  ].join('\n');
}

function buildReactIndex(serviceName: string): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `    <title>${serviceName}</title>`,
    '  </head>',
    '  <body>',
    '    <div id="root"></div>',
    '    <script type="module" src="/src/main.tsx"></script>',
    '  </body>',
    '</html>',
  ].join('\n');
}

function buildReactAppSpec(serviceName: string, importPath = './App'): string {
  return [
    "import { renderToString } from 'react-dom/server';",
    '',
    `import { App } from '${importPath}';`,
    '',
    "describe('App', () => {",
    "  it('renders the default service title', () => {",
    `    expect(renderToString(<App />)).toContain('${serviceName}');`,
    '  });',
    '',
    "  it('renders a custom title', () => {",
    '    expect(renderToString(<App title="custom" />)).toContain(\'custom\');',
    '  });',
    '});',
  ].join('\n');
}

function buildDockerfile(nodeVersion: string, stack: string): string {
  if (normalizeProjectStack(stack) === 'nextjs')
    return buildNextDockerfile(nodeVersion);
  const canonical = normalizeProjectStack(stack);
  const entrypoint = canonical === 'nodejs' ? 'dist/index.js' : 'dist/main.js';
  const { containerPort } = SCAFFOLD_RUNTIME_CONTRACTS[canonical];

  return [
    `FROM node:${nodeVersion}-alpine AS deps`,
    'WORKDIR /app',
    'COPY package*.json ./',
    `RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts ${NPM_INSTALL_COOLDOWN}; fi`,
    '',
    `FROM node:${nodeVersion}-alpine AS builder`,
    'WORKDIR /app',
    'COPY --from=deps /app/node_modules ./node_modules',
    'COPY . .',
    'RUN npm run build',
    '',
    `FROM node:${nodeVersion}-alpine AS runner`,
    'WORKDIR /app',
    'ENV NODE_ENV=production',
    `ENV PORT=${containerPort}`,
    'RUN apk upgrade --no-cache',
    'RUN addgroup -S nodejs && adduser -S flowci -G nodejs',
    'COPY --from=builder /app/package*.json ./',
    `RUN if [ -f package-lock.json ]; then npm ci --omit=dev --ignore-scripts; else npm install --omit=dev --ignore-scripts ${NPM_INSTALL_COOLDOWN}; fi`,
    'RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/lib/node_modules/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg',
    'COPY --from=builder --chown=flowci:nodejs /app/dist ./dist',
    'USER flowci',
    `EXPOSE ${containerPort}`,
    `CMD ["node", "${entrypoint}"]`,
  ].join('\n');
}

function buildNextDockerfile(nodeVersion: string): string {
  const { containerPort } = SCAFFOLD_RUNTIME_CONTRACTS.nextjs;
  return [
    `FROM node:${nodeVersion}-alpine AS deps`,
    'WORKDIR /app',
    'COPY package*.json ./',
    `RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts ${NPM_INSTALL_COOLDOWN}; fi`,
    '',
    `FROM node:${nodeVersion}-alpine AS builder`,
    'WORKDIR /app',
    'ENV NEXT_TELEMETRY_DISABLED=1',
    'COPY --from=deps /app/node_modules ./node_modules',
    'COPY . .',
    'RUN mkdir -p public && npm run build',
    '',
    `FROM node:${nodeVersion}-alpine AS runner`,
    'WORKDIR /app',
    'ENV NODE_ENV=production',
    'ENV NEXT_TELEMETRY_DISABLED=1',
    `ENV PORT=${containerPort}`,
    'RUN apk upgrade --no-cache',
    'RUN addgroup -S nodejs && adduser -S flowci -G nodejs',
    'COPY --from=builder /app/package*.json ./',
    `RUN if [ -f package-lock.json ]; then npm ci --omit=dev --ignore-scripts; else npm install --omit=dev --ignore-scripts ${NPM_INSTALL_COOLDOWN}; fi`,
    'RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/lib/node_modules/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg',
    'COPY --from=builder /app/next.config.* ./',
    'COPY --from=builder /app/node_modules/typescript ./node_modules/typescript',
    'COPY --from=builder --chown=flowci:nodejs /app/public ./public',
    'COPY --from=builder --chown=flowci:nodejs /app/.next ./.next',
    'USER flowci',
    `EXPOSE ${containerPort}`,
    'CMD ["node", "node_modules/next/dist/bin/next", "start"]',
  ].join('\n');
}

function buildDockerignore(): string {
  return [
    'node_modules',
    'dist',
    'build',
    '.next',
    'coverage',
    '.env',
    '.env.*',
    '!.env.example',
    '.git',
    '.github',
    '*.log',
    'npm-debug.log*',
  ].join('\n');
}

function buildReactDockerfile(): string {
  const { containerPort, healthPath } = SCAFFOLD_RUNTIME_CONTRACTS.react;
  return [
    'FROM node:22.22.2-alpine3.23 AS builder',
    'WORKDIR /app',
    'COPY package*.json ./',
    `RUN if [ -f package-lock.json ]; then npm ci; else npm install ${NPM_INSTALL_COOLDOWN}; fi`,
    'COPY . .',
    'RUN npm run build',
    '',
    'FROM nginxinc/nginx-unprivileged:1.29.4-alpine3.23 AS runner',
    'USER root',
    'RUN apk upgrade --no-cache',
    'USER 101',
    'COPY nginx.conf /etc/nginx/conf.d/default.conf',
    'COPY --from=builder /app/dist /usr/share/nginx/html',
    `EXPOSE ${containerPort}`,
    `HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:${containerPort}${healthPath} || exit 1`,
  ].join('\n');
}

function buildReactNginxConfig(): string {
  return [
    'server {',
    `  listen ${SCAFFOLD_RUNTIME_CONTRACTS.react.containerPort};`,
    '  server_name _;',
    '  root /usr/share/nginx/html;',
    '  index index.html;',
    '',
    '  location / {',
    '    try_files $uri $uri/ /index.html;',
    '  }',
    '}',
  ].join('\n');
}

function buildMonorepoRootPackageJson(packageName: string): string {
  return JSON.stringify(
    {
      name: packageName,
      version: '0.1.0',
      private: true,
      workspaces: ['packages/*'],
      scripts: {
        build: 'tsc -b',
        test: 'jest --passWithNoTests',
        typecheck: 'tsc -p packages/core/tsconfig.json --noEmit',
        lint: 'eslint packages',
      },
      devDependencies: { ...SCAFFOLD_DEV_DEPENDENCIES },
    },
    null,
    2,
  );
}

function buildMonorepoRootTsConfig(): string {
  return JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        composite: true,
        declaration: true,
        declarationMap: true,
        esModuleInterop: true,
        skipLibCheck: true,
        forceConsistentCasingInFileNames: true,
      },
      references: [{ path: 'packages/core/tsconfig.build.json' }],
      include: [],
    },
    null,
    2,
  );
}

function buildMonorepoRootJestConfig(): string {
  return [
    "import type { Config } from 'jest';",
    '',
    'const config: Config = {',
    "  projects: ['<rootDir>/packages/*/jest.config.ts'],",
    '};',
    '',
    'export default config;',
  ].join('\n');
}

function buildMonorepoSonarProperties(
  serviceName: string,
  sonarProjectKey?: string,
): string {
  return [
    `sonar.projectKey=${sonarProjectKey ?? serviceName}`,
    `sonar.projectName=${serviceName}`,
    'sonar.sources=packages',
    'sonar.tests=packages',
    'sonar.test.inclusions=**/*.spec.ts,**/*.test.ts,**/*.spec.tsx,**/*.test.tsx',
    'sonar.typescript.lcov.reportPaths=packages/*/coverage/lcov.info',
    'sonar.coverage.exclusions=**/*.spec.ts,**/*.test.ts,**/*.spec.tsx,**/*.test.tsx',
  ].join('\n');
}

function buildPackageTsConfig(): string {
  return JSON.stringify(
    {
      extends: '../../tsconfig.json',
      compilerOptions: {
        composite: false,
        declaration: false,
        declarationMap: false,
        noEmit: true,
      },
      include: ['src', 'tests'],
      exclude: ['node_modules', 'dist'],
    },
    null,
    2,
  );
}

function buildPackageBuildTsConfig(): string {
  return JSON.stringify(
    {
      extends: './tsconfig.json',
      compilerOptions: {
        composite: true,
        declaration: true,
        declarationMap: true,
        noEmit: false,
        rootDir: 'src',
        outDir: 'dist',
      },
      include: ['src'],
      exclude: ['node_modules', 'dist'],
    },
    null,
    2,
  );
}

function buildPackagePackageJson(packageName: string, stack: string): string {
  const pkg = {
    name: packageName,
    version: '0.1.0',
    private: true,
    scripts: {
      build: 'tsc -p tsconfig.build.json',
      test: 'jest',
      typecheck: 'tsc --noEmit',
      lint: 'eslint src tests',
    },
    dependencies: {} as Record<string, string>,
    devDependencies: { ...SCAFFOLD_DEV_DEPENDENCIES } as Record<string, string>,
  };

  if (stack === 'nestjs') {
    pkg.dependencies['@nestjs/common'] = '^11.0.0';
    pkg.dependencies['@nestjs/core'] = '^11.0.0';
    pkg.dependencies['@nestjs/platform-express'] = '^11.0.0';
    pkg.dependencies['reflect-metadata'] = '^0.2.2';
    pkg.dependencies['rxjs'] = '^7.8.1';
    pkg.devDependencies['@nestjs/testing'] = '^11.0.0';
  }

  return JSON.stringify(pkg, null, 2);
}

function buildDockerCompose(
  backendStack: string,
  frontendStack = 'nextjs',
): string {
  const backendPort =
    SCAFFOLD_RUNTIME_CONTRACTS[normalizeProjectStack(backendStack)]
      .containerPort;
  const frontendPort =
    SCAFFOLD_RUNTIME_CONTRACTS[normalizeProjectStack(frontendStack)]
      .containerPort;
  return [
    'version: "3.9"',
    'services:',
    '  backend:',
    '    build: ./backend',
    '    ports:',
    `      - "3001:${backendPort}"`,
    '    environment:',
    '      - NODE_ENV=development',
    '  frontend:',
    '    build: ./frontend',
    '    ports:',
    `      - "3000:${frontendPort}"`,
    '    environment:',
    '      - NODE_ENV=development',
    '    depends_on:',
    '      - backend',
  ].join('\n');
}

function buildMicroservicesSonarProperties(
  serviceName: string,
  sonarProjectKey?: string,
): string {
  return [
    `sonar.projectKey=${sonarProjectKey ?? serviceName}`,
    `sonar.projectName=${serviceName}`,
    'sonar.sources=backend/src,frontend/src',
    'sonar.tests=backend/src,frontend/src,backend/tests,frontend/tests',
    'sonar.test.inclusions=**/*.spec.ts,**/*.test.ts,**/*.spec.tsx,**/*.test.tsx',
    'sonar.typescript.lcov.reportPaths=backend/coverage/lcov.info,frontend/coverage/lcov.info',
    'sonar.coverage.exclusions=**/*.spec.ts,**/*.test.ts,**/*.spec.tsx,**/*.test.tsx',
  ].join('\n');
}

function buildServiceSubdirFiles(
  dir: string,
  serviceName: string,
  stack: string,
  nodeVersion: string,
  includeDocker = false,
): ScaffoldFile[] {
  const packageName = toPackageName(serviceName);

  const files: ScaffoldFile[] = [
    {
      path: `${dir}/package.json`,
      content: buildPackageJson(packageName, stack),
    },
    { path: `${dir}/tsconfig.json`, content: buildTsConfig(stack) },
    { path: `${dir}/jest.config.ts`, content: buildJestConfig() },
    { path: `${dir}/eslint.config.mjs`, content: buildEslintConfig() },
    { path: `${dir}/.env.example`, content: buildEnvExample(stack) },
    { path: `${dir}/src/index.ts`, content: buildEntryPoint(serviceName) },
    { path: `${dir}/tests/README.md`, content: buildTestsReadme() },
    {
      path: `${dir}/tests/unit/index.spec.ts`,
      content: buildEntrySpec(serviceName, '../../src/index'),
    },
  ];

  if (stack !== 'nextjs') {
    files.push({
      path: `${dir}/tsconfig.build.json`,
      content: buildBuildTsConfig(),
    });
  }

  if (stack === 'nestjs') {
    files.push(
      { path: `${dir}/src/app.module.ts`, content: buildNestAppModule() },
      {
        path: `${dir}/src/health.controller.ts`,
        content: buildNestHealthController(serviceName),
      },
      {
        path: `${dir}/tests/unit/health.controller.spec.ts`,
        content: buildNestHealthControllerSpec(serviceName),
      },
      ...buildApiTestStarterFiles(
        serviceName,
        SCAFFOLD_RUNTIME_CONTRACTS.nestjs.healthPath,
        dir,
      ),
      { path: `${dir}/src/main.ts`, content: buildNestMain() },
      {
        path: `${dir}/Dockerfile`,
        content: buildDockerfile(nodeVersion, stack),
      },
      { path: `${dir}/.dockerignore`, content: buildDockerignore() },
    );
  } else if (stack === 'nodejs') {
    files.push(
      {
        path: `${dir}/Dockerfile`,
        content: buildDockerfile(nodeVersion, stack),
      },
      { path: `${dir}/.dockerignore`, content: buildDockerignore() },
    );
  } else if (stack === 'nextjs') {
    files.push(
      {
        path: `${dir}/src/app/layout.tsx`,
        content: buildNextLayout(serviceName),
      },
      { path: `${dir}/src/app/page.tsx`, content: buildNextPage(serviceName) },
      { path: `${dir}/next.config.ts`, content: buildNextConfig() },
      ...buildBrowserTestStarterFiles(`${dir}/`),
    );
  } else if (stack === 'react') {
    files.push(
      { path: `${dir}/src/App.tsx`, content: buildReactApp(serviceName) },
      { path: `${dir}/src/main.tsx`, content: buildReactEntryPoint() },
      { path: `${dir}/index.html`, content: buildReactIndex(serviceName) },
      {
        path: `${dir}/tests/unit/App.spec.tsx`,
        content: buildReactAppSpec(serviceName, '../../src/App'),
      },
      ...buildBrowserTestStarterFiles(`${dir}/`),
    );
    if (includeDocker) {
      files.push(
        { path: `${dir}/Dockerfile`, content: buildReactDockerfile() },
        { path: `${dir}/.dockerignore`, content: buildDockerignore() },
        { path: `${dir}/nginx.conf`, content: buildReactNginxConfig() },
      );
    }
  }

  return files;
}

function buildStandaloneScaffold(
  options: BuildScaffoldOptions,
): ScaffoldFile[] {
  const {
    serviceName,
    stack,
    includeDocker,
    nodeVersion = '22',
    runtimeVersion,
    sonarProjectKey,
  } = options;

  if (stack === 'dotnet') {
    return buildDotnetStandaloneScaffold({
      serviceName,
      runtimeVersion: runtimeVersion ?? '10.0.x',
      includeDocker,
    });
  }
  const packageName = toPackageName(serviceName);

  const sharedFiles: ScaffoldFile[] = [
    { path: '.gitignore', content: buildGitignore() },
    { path: 'package.json', content: buildPackageJson(packageName, stack) },
    { path: 'tsconfig.json', content: buildTsConfig(stack) },
    { path: 'jest.config.ts', content: buildJestConfig() },
    {
      path: 'sonar-project.properties',
      content: buildSonarProperties(serviceName, sonarProjectKey),
    },
    { path: 'eslint.config.mjs', content: buildEslintConfig() },
    { path: '.env.example', content: buildEnvExample(stack) },
    { path: 'src/index.ts', content: buildEntryPoint(serviceName) },
    { path: 'tests/README.md', content: buildTestsReadme() },
    {
      path: 'tests/unit/index.spec.ts',
      content: buildEntrySpec(serviceName, '../../src/index'),
    },
  ];

  if (stack !== 'nextjs') {
    sharedFiles.push({
      path: 'tsconfig.build.json',
      content: buildBuildTsConfig(),
    });
  }

  let stackFiles: ScaffoldFile[];
  if (stack === 'nestjs') {
    stackFiles = [
      { path: 'src/app.module.ts', content: buildNestAppModule() },
      {
        path: 'src/health.controller.ts',
        content: buildNestHealthController(serviceName),
      },
      {
        path: 'tests/unit/health.controller.spec.ts',
        content: buildNestHealthControllerSpec(serviceName),
      },
      ...buildApiTestStarterFiles(
        serviceName,
        SCAFFOLD_RUNTIME_CONTRACTS.nestjs.healthPath,
      ),
      { path: 'src/main.ts', content: buildNestMain() },
    ];
  } else if (stack === 'nextjs') {
    stackFiles = [
      { path: 'src/app/layout.tsx', content: buildNextLayout(serviceName) },
      { path: 'src/app/page.tsx', content: buildNextPage(serviceName) },
      { path: 'next.config.ts', content: buildNextConfig() },
      ...buildBrowserTestStarterFiles(),
    ];
  } else if (stack === 'react') {
    stackFiles = [
      { path: 'src/App.tsx', content: buildReactApp(serviceName) },
      { path: 'src/main.tsx', content: buildReactEntryPoint() },
      { path: 'index.html', content: buildReactIndex(serviceName) },
      {
        path: 'tests/unit/App.spec.tsx',
        content: buildReactAppSpec(serviceName, '../../src/App'),
      },
      ...buildBrowserTestStarterFiles(),
    ];
  } else {
    stackFiles = [];
  }

  const dockerFiles: ScaffoldFile[] = includeDocker
    ? stack === 'react'
      ? [
          { path: 'Dockerfile', content: buildReactDockerfile() },
          { path: '.dockerignore', content: buildDockerignore() },
          { path: 'nginx.conf', content: buildReactNginxConfig() },
        ]
      : [
          { path: 'Dockerfile', content: buildDockerfile(nodeVersion, stack) },
          { path: '.dockerignore', content: buildDockerignore() },
        ]
    : [];

  return [...sharedFiles, ...stackFiles, ...dockerFiles];
}

function buildMonorepoScaffold(options: BuildScaffoldOptions): ScaffoldFile[] {
  const { serviceName, stack, sonarProjectKey } = options;
  const rootPackageName = toPackageName(serviceName);
  const corePackageName = `@${rootPackageName}/core`;

  return [
    { path: '.gitignore', content: buildGitignore() },
    {
      path: 'package.json',
      content: buildMonorepoRootPackageJson(rootPackageName),
    },
    { path: 'tsconfig.json', content: buildMonorepoRootTsConfig() },
    { path: 'jest.config.ts', content: buildMonorepoRootJestConfig() },
    {
      path: 'sonar-project.properties',
      content: buildMonorepoSonarProperties(serviceName, sonarProjectKey),
    },
    { path: 'eslint.config.mjs', content: buildEslintConfig() },
    { path: '.env.example', content: buildEnvExample(stack) },
    {
      path: 'packages/core/package.json',
      content: buildPackagePackageJson(corePackageName, stack),
    },
    { path: 'packages/core/tsconfig.json', content: buildPackageTsConfig() },
    {
      path: 'packages/core/tsconfig.build.json',
      content: buildPackageBuildTsConfig(),
    },
    { path: 'packages/core/jest.config.ts', content: buildJestConfig() },
    {
      path: 'packages/core/src/index.ts',
      content: buildEntryPoint(serviceName),
    },
    { path: 'packages/core/tests/README.md', content: buildTestsReadme() },
    {
      path: 'packages/core/tests/unit/index.spec.ts',
      content: buildEntrySpec(serviceName, '../../src/index'),
    },
  ];
}

function buildMicroservicesScaffold(
  options: BuildScaffoldOptions,
): ScaffoldFile[] {
  const {
    serviceName,
    stack: backendStack,
    nodeVersion = '22',
    frontendStack = 'nextjs',
    frontendServiceName,
    backendServiceName,
    sonarProjectKey,
  } = options;

  const beName = backendServiceName ?? serviceName;
  const feName = frontendServiceName ?? `${serviceName}-fe`;
  const includeDocker =
    options.includeDocker ?? defaultIncludeDocker(backendStack);

  const rootFiles: ScaffoldFile[] = [
    { path: '.gitignore', content: buildGitignore() },
    {
      path: 'sonar-project.properties',
      content: buildMicroservicesSonarProperties(serviceName, sonarProjectKey),
    },
  ];

  if (includeDocker) {
    rootFiles.push({
      path: 'docker-compose.yml',
      content: buildDockerCompose(backendStack, frontendStack),
    });
  }

  return [
    ...rootFiles,
    ...buildServiceSubdirFiles(
      'backend',
      beName,
      backendStack,
      nodeVersion,
      includeDocker,
    ),
    ...buildServiceSubdirFiles(
      'frontend',
      feName,
      frontendStack,
      nodeVersion,
      includeDocker,
    ),
  ];
}

export function buildProjectScaffold(
  options: BuildScaffoldOptions,
): ScaffoldFile[] {
  const normalizedOptions: BuildScaffoldOptions = {
    ...options,
    stack: normalizeProjectStack(options.stack),
    ...(options.frontendStack
      ? { frontendStack: normalizeProjectStack(options.frontendStack) }
      : {}),
  };

  switch (normalizeRepoShape(normalizedOptions.repoShape)) {
    case 'monorepo':
      return buildMonorepoScaffold(normalizedOptions);
    case 'microservices':
      return buildMicroservicesScaffold(normalizedOptions);
    default:
      return buildStandaloneScaffold(normalizedOptions);
  }
}

export function defaultIncludeDocker(stack: string): boolean {
  const normalizedStack = normalizeProjectStack(stack);
  return (
    normalizedStack === 'nestjs' ||
    normalizedStack === 'nodejs' ||
    normalizedStack === 'react' ||
    normalizedStack === 'dotnet'
  );
}
