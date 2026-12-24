'use client';

import Link from 'next/link';

import {
  ProjectBoardPanel,
  type ProjectBoardProps,
} from './project-board-panel';

export function ProjectStories({
  boardHref,
  ...panel
}: Readonly<ProjectBoardProps & { boardHref: string | null }>) {
  if (!boardHref) return <ProjectBoardPanel {...panel} />;
  return (
    <div className="board-link">
      <p>This Project&apos;s Features and stories are on its Board.</p>
      <Link className="ghost-button" href={boardHref}>
        Open the Board
      </Link>
    </div>
  );
}
