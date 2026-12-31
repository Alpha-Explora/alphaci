import { parseJson } from '#kernel/text/json';
import { z } from 'zod';

const NPM_REGISTRY = 'https://registry.npmjs.org/';
const NAMED = 3;

const Versions = z.record(z.string(), z.string()).optional();

const LockEntrySchema = z.object({
  name: z.string().optional(),
  version: z.string().optional(),
  resolved: z.string().optional(),
  link: z.boolean().optional(),
  dependencies: Versions,
  devDependencies: Versions,
  optionalDependencies: Versions,
});

const LockfileSchema = z.object({
  packages: z.record(z.string(), LockEntrySchema),
});

const ManifestSchema = z.object({
  dependencies: Versions,
  devDependencies: Versions,
  optionalDependencies: Versions,
});

export type NpmLockfile = z.infer<typeof LockfileSchema>;

function parsed<T>(schema: z.ZodType<T>, raw: string | null | undefined) {
  if (!raw) return null;
  try {
    return parseJson(schema, raw, 'npm file');
  } catch {
    return null;
  }
}

export function parseNpmLockfile(
  raw: string | null | undefined,
): NpmLockfile | null {
  return parsed(LockfileSchema, raw);
}

function isLocked(
  packages: NpmLockfile['packages'],
  from: string,
  name: string,
): boolean {
  let folder = from;
  for (;;) {
    if (packages[`${folder ? `${folder}/` : ''}node_modules/${name}`]) {
      return true;
    }
    if (!folder) return false;
    const parent = folder.lastIndexOf('/node_modules/');
    folder = parent >= 0 ? folder.slice(0, parent) : '';
  }
}

function missingPackages({ packages }: NpmLockfile): string[] {
  const missing = new Set<string>();
  for (const [folder, entry] of Object.entries(packages)) {
    if (entry.link || folder.startsWith('..')) continue;
    const names = Object.keys({
      ...entry.dependencies,
      ...entry.optionalDependencies,
      ...(folder === '' ? entry.devDependencies : {}),
    });
    for (const name of names) {
      if (!isLocked(packages, folder, name)) missing.add(name);
    }
  }
  return [...missing];
}

function isOutdated(
  { packages }: NpmLockfile,
  manifestRaw: string | null | undefined,
): boolean {
  const manifest = parsed(ManifestSchema, manifestRaw);
  const root = packages[''];
  if (!manifest || !root) return false;
  const wanted = (entry: z.infer<typeof ManifestSchema>) =>
    JSON.stringify(
      Object.entries({
        ...entry.dependencies,
        ...entry.devDependencies,
        ...entry.optionalDependencies,
      }).sort(([left], [right]) => left.localeCompare(right)),
    );
  return wanted(manifest) !== wanted(root);
}

export function named(names: readonly string[]): string {
  const shown = names.slice(0, NAMED).join(', ');
  const more = names.length - NAMED;
  return more > 0 ? `${shown} and ${String(more)} more` : shown;
}

export function lockfileProblem(
  file: string,
  lockfile: NpmLockfile,
  manifestRaw: string | null | undefined,
): string | null {
  if (isOutdated(lockfile, manifestRaw)) {
    return `${file} does not match package.json. Run npm install and commit it.`;
  }
  const missing = missingPackages(lockfile);
  return missing.length > 0
    ? `${file} leaves out packages for other systems, so it does not install on Linux (${named(missing)}). Delete it and node_modules, run npm install, and commit the new file.`
    : null;
}

export function publicPackages({
  packages,
}: NpmLockfile): Record<string, string[]> {
  const versions = new Map<string, Set<string>>();
  for (const [folder, entry] of Object.entries(packages)) {
    if (
      !folder ||
      !entry.version ||
      !entry.resolved?.startsWith(NPM_REGISTRY)
    ) {
      continue;
    }
    const name = entry.name ?? folder.split('node_modules/').pop() ?? folder;
    versions.set(name, (versions.get(name) ?? new Set()).add(entry.version));
  }
  return Object.fromEntries(
    [...versions].map(([name, found]) => [name, [...found]]),
  );
}
