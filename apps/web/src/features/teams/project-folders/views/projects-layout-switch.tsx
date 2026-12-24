'use client';

import type { ProjectsLayout } from '../model/projects-layout';
import { useProjectsLayout } from '../view-models/use-projects-layout';
import { CardsIcon, ListIcon } from './project-folder-icons';

const LAYOUTS: ReadonlyArray<{
  id: ProjectsLayout;
  label: string;
  icon: () => React.ReactNode;
}> = [
  { id: 'cards', label: 'Show as cards', icon: CardsIcon },
  { id: 'list', label: 'Show as a list', icon: ListIcon },
];

export function ProjectsLayoutSwitch() {
  const [layout, setLayout] = useProjectsLayout();
  return (
    <div className="pf-layout-switch" role="group" aria-label="Projects layout">
      {LAYOUTS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-pressed={layout === id}
          title={label}
          onClick={() => setLayout(id)}
        >
          <Icon />
        </button>
      ))}
    </div>
  );
}
