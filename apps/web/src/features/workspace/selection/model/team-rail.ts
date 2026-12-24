import type { WorkspaceSummary } from './workspace-types';

export const TEAM_COLOR_COUNT = 6;

export type RailTeam = Pick<WorkspaceSummary, 'id' | 'name'>;

export function teamInitials(name: string): string {
  const words = name.split(/[\s\-_./&]+/).filter(Boolean);
  const initials = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('');
  return initials.toUpperCase() || '?';
}

export function teamColorIndex(teamId: string): number {
  let hash = 0;
  for (const character of teamId)
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  return (hash % TEAM_COLOR_COUNT) + 1;
}

export function railTeams(teams: readonly RailTeam[]): RailTeam[] {
  return [...teams].sort(
    (a, b) =>
      a.name.localeCompare(b.name, undefined, {
        sensitivity: 'base',
        numeric: true,
      }) || a.id.localeCompare(b.id),
  );
}
