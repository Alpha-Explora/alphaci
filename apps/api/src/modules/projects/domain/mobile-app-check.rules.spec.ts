import {
  appFilesToRead,
  appPathOf,
  checkMobileApp,
  otherMobileWorkflows,
  packageFiles,
  workflowFilesToRead,
} from './mobile-app-check.rules';

const EXPO_CONFIG = [
  'process.env.ALPHACI_APPLICATION_ID',
  'process.env.ALPHACI_VERSION_CODE',
  'process.env.ALPHACI_VERSION_NAME',
  'process.env.EXPO_PUBLIC_API_BASE_URL',
].join('\n');

const GRADLE = [
  'alphaciApplicationId',
  'alphaciVersionCode',
  'alphaciVersionName',
  'alphaciUnsigned',
].join('\n');

describe('packageFiles', () => {
  it('finds apps in folders, nearest first, without installed or native code', () => {
    expect(
      packageFiles([
        'nexus/app/build.gradle.kts',
        'apps/mobile/package.json',
        'package.json',
        'bayani-hub/package.json',
        'node_modules/expo/package.json',
        'app/android/package.json',
        'a/b/c/d/package.json',
        'notpackage.json',
      ]),
    ).toEqual([
      'package.json',
      'bayani-hub/package.json',
      'apps/mobile/package.json',
    ]);
  });

  it('names the folder of an app', () => {
    expect(appPathOf('package.json')).toBe('.');
    expect(appPathOf('apps/mobile/package.json')).toBe('apps/mobile');
  });
});

describe('appFilesToRead', () => {
  it('stays inside the folder of the app', () => {
    expect(
      appFilesToRead('damayan', [
        'app.config.ts',
        'damayan/app.config.ts',
        'damayan/src/config/appConfig.ts',
        'damayan/src/screens/Home.tsx',
        'damayan/node_modules/x/config.ts',
        'hope-card/app.config.ts',
      ]),
    ).toEqual(['damayan/app.config.ts', 'damayan/src/config/appConfig.ts']);
  });
});

describe('checkMobileApp', () => {
  const expo = (
    files: Record<string, string>,
    extra: string[] = ['package-lock.json'],
  ) =>
    checkMobileApp(
      { path: '.', framework: 'expo' },
      [...Object.keys(files), ...extra],
      files,
    ).problems;

  it('finds nothing to change in a prepared app', () => {
    expect(expo({ 'app.config.ts': EXPO_CONFIG })).toEqual([]);
    expect(
      checkMobileApp(
        { path: 'app', framework: 'react-native' },
        [
          'app/android/app/build.gradle',
          'app/babel.config.js',
          'app/yarn.lock',
        ],
        {
          'app/android/app/build.gradle': GRADLE,
          'app/babel.config.js': 'RN_PUBLIC_API_BASE_URL',
        },
      ).problems,
    ).toEqual([]);
  });

  it('lists the settings a fixed app.config.ts does not read', () => {
    expect(
      expo({
        'app.config.ts':
          "version: '1.0.0', package: 'com.x', process.env.EXPO_PUBLIC_API_BASE_URL",
      }),
    ).toEqual([
      'app.config.ts must read ALPHACI_APPLICATION_ID, ALPHACI_VERSION_CODE, ALPHACI_VERSION_NAME.',
    ]);
  });

  it('asks for app.config.ts, an API address and a lockfile', () => {
    const problems = expo({ 'app.json': '{}' }, []);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain('Add app.config.ts');
    expect(problems[1]).toContain('EXPO_PUBLIC_API_BASE_URL');
    expect(problems[2]).toContain('package-lock.json');
  });

  it('checks build.gradle when an Expo app commits android', () => {
    expect(
      expo({
        'android/app/build.gradle': 'applicationId "com.x"',
        'src/api.ts': 'EXPO_PUBLIC_API_BASE_URL',
      }),
    ).toEqual([
      'android/app/build.gradle must read alphaciApplicationId, alphaciVersionCode, alphaciVersionName.',
    ]);
  });

  it('needs the android folder of a React Native app', () => {
    expect(
      checkMobileApp({ path: 'rn', framework: 'react-native' }, [], {})
        .problems[0],
    ).toContain('Commit the rn/android folder');
  });

  it('lists the other public settings an app reads', () => {
    const files = {
      'app.config.ts': EXPO_CONFIG,
      'src/lib/apiClient.ts':
        'EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_APP_ENV EXPO_PUBLIC_SUPABASE_URL SECRET',
      '.env.example': 'EXPO_PUBLIC_MAP_KEY=',
    };
    expect(
      checkMobileApp(
        { path: '.', framework: 'expo' },
        Object.keys(files),
        files,
      ).settings,
    ).toEqual(['EXPO_PUBLIC_MAP_KEY', 'EXPO_PUBLIC_SUPABASE_URL']);
  });

  it('does not count an address that only the example file names', () => {
    const files = { '.env.example': 'EXPO_PUBLIC_API_BASE_URL=' };
    expect(
      checkMobileApp(
        { path: '.', framework: 'expo' },
        Object.keys(files),
        files,
      ).problems.join(),
    ).toContain('No use of EXPO_PUBLIC_API_BASE_URL');
  });
});

describe('otherMobileWorkflows', () => {
  it('reports mobile workflows that start by themselves', () => {
    const files = {
      '.github/workflows/mobile.yml':
        'on:\n  push:\n    branches: [main]\njobs:\n  a:\n    uses: x/master-pipeline-mobile.yml@main',
      '.github/workflows/manual.yml':
        'on:\n  workflow_dispatch:\njobs: { a: { run: npx expo export } }',
      '.github/workflows/lint.yml': 'on: [push]\njobs: { a: { run: eslint } }',
      '.github/workflows/short.yml':
        'on: [push]\njobs: { a: { run: ./gradlew build } }',
    };
    expect(otherMobileWorkflows(files)).toEqual([
      '.github/workflows/mobile.yml',
      '.github/workflows/short.yml',
    ]);
  });

  it("leaves out AlphaCI's own workflow and other folders", () => {
    expect(
      workflowFilesToRead([
        '.github/workflows/alphaci-mobile.yml',
        '.github/workflows/a.yaml',
        'docs/.github/workflows/b.yml',
      ]),
    ).toEqual(['.github/workflows/a.yaml']);
  });
});
