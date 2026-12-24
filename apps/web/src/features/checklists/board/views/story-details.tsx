'use client';

import { QaProgressHistory } from '../../history';
import { SeverityBadge, VerificationBadge } from '../../items';
import {
  ItemForm,
  StoryActions,
  StoryTestCases,
  useRequirementItemsViewModel,
  type ProjectRequirementsViewModel,
} from '../../requirements';
import { QaFindings } from '../../returned';
import { useProjectRunViewModel } from '../../studio';
import type { BoardCard } from '../../model/board-rules';
import { verdictsBySourceItem } from '../../model/checklist-filter-rules';
import { agoLabel } from '../../model/qa-run-rules';
import { kindCopy, progressLabel } from '../../model/requirement-rules';
import type {
  Requirement,
  RequirementItem,
} from '../../model/requirement-types';

export interface StoryRecord {
  requirement: Requirement;
  item: RequirementItem;
}

export function storyRecord(
  requirements: ProjectRequirementsViewModel,
  card: BoardCard,
): StoryRecord | null {
  const requirement = [...requirements.functional, ...requirements.system].find(
    ({ id }) => id === card.requirementId,
  );
  const item = requirement?.items.find(({ id }) => id === card.id);
  return requirement && item ? { requirement, item } : null;
}

export function StoryEditor({
  story: { requirement, item },
  requirements,
  onChanged,
  onDeleted,
}: Readonly<{
  story: StoryRecord;
  requirements: ProjectRequirementsViewModel;
  onChanged: () => void;
  onDeleted: () => void;
}>) {
  const itemLabel = kindCopy(requirement.kind).item;
  const items = useRequirementItemsViewModel({
    requirement,
    itemLabel,
    onItem: (saved) => {
      requirements.applyItem(saved);
      onChanged();
    },
    onRemoved: (requirementId, itemId) => {
      requirements.removeItem(requirementId, itemId);
      onDeleted();
    },
    onRequirement: requirements.applyRequirement,
  });
  if (items.editing)
    return <ItemForm vm={items} itemLabel={itemLabel} submitLabel="Save" />;
  return (
    <div className="story-panel__actions">
      <StoryActions
        item={item}
        index={requirement.items.indexOf(item)}
        count={requirement.items.length}
        vm={items}
      />
      {items.error ? (
        <p className="board-error" role="alert">
          {items.error.message}
        </p>
      ) : null}
    </div>
  );
}

function StoryFindings({
  deliveryProjectId,
  storyId,
}: Readonly<{ deliveryProjectId: string; storyId: string }>) {
  const { run } = useProjectRunViewModel({ deliveryProjectId, enabled: true });
  const verdict = verdictsBySourceItem(run).get(storyId);
  if (!verdict) return null;
  return (
    <section aria-label="What QA found">
      <h3 className="story-panel__label">What QA found</h3>
      {verdict.defectSeverity ? (
        <SeverityBadge severity={verdict.defectSeverity} />
      ) : null}
      <QaFindings runItem={verdict} />
    </section>
  );
}

function ProgressLine({ item }: Readonly<{ item: RequirementItem }>) {
  if (!item.progressBy) return null;
  const ago = agoLabel(item.progressAt);
  return (
    <p className="story-panel__text">
      Progress set to {progressLabel(item.progress)} by @{item.progressBy.login}
      {ago ? ` · ${ago}` : ''}
    </p>
  );
}

export function StoryDetails({
  deliveryProjectId,
  card,
  story,
}: Readonly<{
  deliveryProjectId: string;
  card: BoardCard;
  story: StoryRecord | null;
}>) {
  return (
    <div className="story-panel__details">
      {card.qaResult === 'failed' ? (
        <StoryFindings
          deliveryProjectId={deliveryProjectId}
          storyId={card.id}
        />
      ) : null}
      <h3 className="story-panel__label">Acceptance criteria</h3>
      <p className="story-panel__text">
        {card.acceptanceCriteria ?? 'None written yet.'}
      </p>
      <h3 className="story-panel__label">Testing</h3>
      <div className="story-panel__testing">
        {story ? (
          <VerificationBadge type={story.item.verificationType} />
        ) : null}
        {story?.item.testIdentifier ? (
          <code>{story.item.testIdentifier}</code>
        ) : null}
        {card.testCaseCount === 0 ? <span>No test cases yet.</span> : null}
      </div>
      {story ? <StoryTestCases item={story.item} /> : null}
      <h3 className="story-panel__label">Activity</h3>
      {story ? <ProgressLine item={story.item} /> : null}
      <QaProgressHistory projectId={deliveryProjectId} itemId={card.id} />
    </div>
  );
}
