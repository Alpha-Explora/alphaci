export const BROWSER_TEST_DEPENDENCIES =
  '@playwright/test@^1.55.0 @axe-core/playwright@^4.10.0';

export function browserTestDevDependencies(): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const spec of BROWSER_TEST_DEPENDENCIES.split(/\s+/)) {
    const at = spec.lastIndexOf('@');
    entries[spec.slice(0, at)] = spec.slice(at + 1);
  }
  return entries;
}
