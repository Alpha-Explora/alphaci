export interface ConflictCandidate {
  path: string;
  headChanges: number;
  baseChanges: number;
}

export interface ChangedFile {
  filename: string;
  additions: number;
  deletions: number;
  previousFilename?: string | null;
}

function paths(file: ChangedFile): string[] {
  return file.previousFilename && file.previousFilename !== file.filename
    ? [file.filename, file.previousFilename]
    : [file.filename];
}

export function conflictCandidates(
  headFiles: readonly ChangedFile[],
  baseFiles: readonly ChangedFile[],
): ConflictCandidate[] {
  const base = new Map<string, ChangedFile>();
  for (const file of baseFiles) {
    for (const path of paths(file)) base.set(path, file);
  }
  const seen = new Set<string>();
  const candidates: ConflictCandidate[] = [];
  for (const file of headFiles) {
    const match = paths(file)
      .map((path) => base.get(path))
      .find(Boolean);
    if (!match || seen.has(file.filename)) continue;
    seen.add(file.filename);
    candidates.push({
      path: file.filename,
      headChanges: file.additions + file.deletions,
      baseChanges: match.additions + match.deletions,
    });
  }
  return candidates.sort(
    (a, b) =>
      b.headChanges + b.baseChanges - (a.headChanges + a.baseChanges) ||
      a.path.localeCompare(b.path),
  );
}
