'use client';

import Link from 'next/link';

import { ChecklistItemList } from '../../items';
import type { QaChecklist } from '../../model/checklist-types';
import {
  automatedItemCount,
  checklistOwningProjectId,
  isArchived,
  itemCountLabel,
  projectRequirementsHref,
  updatedLabel,
} from '../../model/checklist-rules';

function MovedToProject({ href }: Readonly<{ href: string }>) {
  return (
    <div className="qa-detail__moved">
      <p>
        This checklist is now a Project requirement. It applies to every
        repository in that Project and is edited there.
      </p>
      <Link className="ghost-button group-section-action" href={href}>
        Open the Project
      </Link>
    </div>
  );
}

function RetiredWithoutProject() {
  return (
    <div className="qa-detail__moved">
      <p>
        This checklist belonged to no Project, so it was archived when team
        checklists were retired. Write requirements on a Project instead.
      </p>
    </div>
  );
}

function DetailTitles({
  checklist,
  archived,
  now,
}: Readonly<{ checklist: QaChecklist; archived: boolean; now: number }>) {
  const automated = automatedItemCount(checklist.items);
  return (
    <div className="qa-detail__titles">
      <h4 className="qa-detail__title">
        {checklist.name}
        {archived ? (
          <span className="hier-badge hier-badge--muted">Archived</span>
        ) : null}
      </h4>
      <p className="qa-detail__meta">
        <span>{itemCountLabel(checklist.items.length)}</span>
        {automated > 0 ? <span>{automated} automated</span> : null}
        <span>Version {checklist.version}</span>
        <span>{updatedLabel(checklist.updatedAt, now)}</span>
      </p>
    </div>
  );
}

export function ChecklistDetail({
  checklist,
  now,
  workspaceId,
}: Readonly<{
  checklist: QaChecklist;
  now: number;
  workspaceId: string;
}>) {
  const owningProjectId = checklistOwningProjectId(checklist);
  return (
    <article className="qa-detail">
      <header className="qa-detail__head">
        <DetailTitles
          checklist={checklist}
          archived={isArchived(checklist)}
          now={now}
        />
      </header>

      {checklist.description ? (
        <p className="qa-detail__desc">{checklist.description}</p>
      ) : null}

      {owningProjectId ? (
        <MovedToProject
          href={projectRequirementsHref(workspaceId, owningProjectId)}
        />
      ) : (
        <RetiredWithoutProject />
      )}

      <section className="qa-detail__items" aria-label="Checklist items">
        <h5 className="qa-subhead">Items</h5>
        <ChecklistItemList
          items={checklist.items}
          emptyMessage="This checklist has no items yet."
        />
      </section>
    </article>
  );
}
