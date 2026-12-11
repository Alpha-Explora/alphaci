import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  ignoreBinaries: ['jq', 'openssl', 'dpkg-deb'],
  compilers: {
    css: (text: string) =>
      [...text.matchAll(/@import\s+["']([^"']+)["']/g)]
        .map(([, specifier]) => `import "${specifier}";`)
        .join('\n'),
  },
  workspaces: {
    '.': {
      entry: ['scripts/**/*.{cjs,mjs}'],
      ignore: ['docs/plans/**'],
    },
    'apps/api': {
      entry: [
        'src/main.ts',
        'src/cli/alphaci-ctl.ts',
        'src/scripts/*.ts',
        'scripts/**/*.{ts,cjs,mjs}',
        'src/modules/**/index.ts',
        'src/packs/**/index.ts',
        'tests/e2e/**/*.e2e-spec.ts',
        'tests/e2e/support/*.ts',
      ],
      project: ['src/**/*.ts', 'scripts/**/*.{ts,cjs,mjs}', 'tests/**/*.ts'],
      ignoreDependencies: [
        '@alphaci/capability-catalog',
        'oxlint-tsgolint',
      ],
    },
    'apps/web': {
      entry: [
        'scripts/**/*.{cjs,mjs}',
        'src/features/*/index.ts',
        'tests/fullstack/*.{ts,mjs}',
      ],
      project: ['src/**/*.{ts,tsx,css}', 'scripts/**/*.{cjs,mjs}', 'tests/**/*.{ts,tsx}'],
      ignore: ['tests/performance/**'],
      jest: {
        config: [],
        entry: ['tests/**/*.test.{ts,tsx}', 'src/**/*.{test,spec}.{ts,tsx}', 'jest.setup.js'],
      },
      ignoreDependencies: ['jest-environment-jsdom'],
    },
    'packages/*': {},
  },
};

export default config;
