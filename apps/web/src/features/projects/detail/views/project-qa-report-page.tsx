'use client';

import { ProjectQaReportView } from '@/features/checklists/report';

import { VisualEvidence } from './visual-evidence';

export function ProjectQaReportPage() {
  return (
    <ProjectQaReportView
      renderEvidence={(repository, { onSettled }) => (
        <VisualEvidence
          projectId={repository.projectId}
          headSha={repository.headSha}
          onSettled={onSettled}
        />
      )}
    />
  );
}
