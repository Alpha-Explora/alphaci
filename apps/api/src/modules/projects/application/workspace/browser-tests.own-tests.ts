export const OWN_TEST_PATHS_SHOWN = 20;

const PLAYWRIGHT_CONFIG = /(^|\/)playwright\.config\.(ts|mts|cts|js|mjs|cjs)$/;

const TEST_FILE = /\.(spec|test|e2e|e2e-spec)\.(ts|tsx|mts|js|jsx|mjs|cjs)$/;

const BROWSER_TEST_PLACE = /(^|\/)(e2e|playwright)\/|\.e2e(-spec)?\.[a-z]+$/;

function hasPlaywrightDependency(packageJson: string | null): boolean {
  if (!packageJson) return false;
  try {
    const parsed = JSON.parse(packageJson) as {
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
    };
    return Boolean(
      parsed.devDependencies?.['@playwright/test'] ??
      parsed.dependencies?.['@playwright/test'],
    );
  } catch {
    return false;
  }
}

export function ownBrowserTestPaths(
  paths: readonly string[],
  packageJson: string | null,
  starterPaths: readonly string[],
): string[] {
  const usesPlaywright =
    hasPlaywrightDependency(packageJson) ||
    paths.some((path) => PLAYWRIGHT_CONFIG.test(path));
  if (!usesPlaywright) return [];
  const starter = new Set(starterPaths);
  return paths
    .filter(
      (path) =>
        !path.includes('node_modules/') &&
        !starter.has(path) &&
        TEST_FILE.test(path) &&
        BROWSER_TEST_PLACE.test(path),
    )
    .sort();
}
