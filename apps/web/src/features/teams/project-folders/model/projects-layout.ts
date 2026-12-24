export type ProjectsLayout = 'cards' | 'list';

export const PROJECTS_LAYOUT_KEY = 'alphaci.projects.layout';

export function projectsLayoutFrom(stored: string | null): ProjectsLayout {
  return stored === 'list' ? 'list' : 'cards';
}
