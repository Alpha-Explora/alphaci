import { browserTestDevDependencies } from '../workflows/browser-test-dependencies';

interface PackageJsonShape {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function parse(raw: string): PackageJsonShape | null {
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function isFrontendPackage(raw: string | null): boolean {
  const pkg = raw === null ? null : parse(raw);
  if (!pkg) return false;
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  return 'next' in all || 'react' in all;
}

export function readPlaywrightVersion(raw: string | null): string | null {
  const pkg = raw === null ? null : parse(raw);
  if (!pkg) return null;
  return (
    pkg.devDependencies?.['@playwright/test'] ??
    pkg.dependencies?.['@playwright/test'] ??
    null
  );
}

function floorOf(range: string): [number, number, number] | null {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(range);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function isOlder(existing: string, wanted: string): boolean {
  const have = floorOf(existing);
  const want = floorOf(wanted);
  if (!have || !want) return false;
  for (let i = 0; i < 3; i += 1) {
    const a = have[i] as number;
    const b = want[i] as number;
    if (a !== b) return a < b;
  }
  return false;
}

export interface PackageJsonUpdate {
  content: string;
  changed: boolean;
}

export function updatePackageJson(raw: string): PackageJsonUpdate | null {
  const pkg = parse(raw);
  if (!pkg) return null;

  let changed = false;
  const devDependencies = { ...pkg.devDependencies };
  for (const [name, wanted] of Object.entries(browserTestDevDependencies())) {
    const existing = devDependencies[name] ?? pkg.dependencies?.[name];
    if (existing === undefined) {
      devDependencies[name] = wanted;
      changed = true;
    } else if (name in devDependencies && isOlder(existing, wanted)) {
      devDependencies[name] = wanted;
      changed = true;
    }
  }

  const scripts = { ...pkg.scripts };
  if (scripts['test:e2e'] === undefined) {
    scripts['test:e2e'] = 'playwright test';
    changed = true;
  }

  if (!changed) {
    return { content: raw, changed: false };
  }

  const sorted = Object.fromEntries(
    Object.entries(devDependencies).sort(([a], [b]) => a.localeCompare(b)),
  );
  const next = { ...pkg, scripts, devDependencies: sorted };

  const indent = /^[ \t]+(?=")/m.exec(raw)?.[0] ?? '  ';
  const trailingNewline = raw.endsWith('\n') ? '\n' : '';
  return {
    content: JSON.stringify(next, null, indent) + trailingNewline,
    changed: true,
  };
}
