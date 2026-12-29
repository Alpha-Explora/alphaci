'use client';

import { useId, useState } from 'react';

import { FormDialog } from '@/features/groups/workspace';

import type { ProjectBoard } from '../../model/board-rules';
import { blankStory } from '../../model/new-story-rules';
import type { StoryDraft } from '../../model/requirement-types';
import { PrioritySelect, StoryFields } from '../../requirements';
import type { NewStory } from '../view-models/use-project-board-view-model';

export function AddStoryDialog({
  features,
  people,
  featureId,
  onAdd,
  onClose,
}: Readonly<{
  features: ProjectBoard['features'];
  people: ProjectBoard['people'];
  featureId: string;
  onAdd: (story: NewStory) => Promise<string | null>;
  onClose: () => void;
}>) {
  const [story, setStory] = useState<NewStory>({
    ...blankStory(),
    featureId: featureId || (features[0]?.id ?? ''),
  });
  const change = (patch: Partial<StoryDraft>) =>
    setStory((current) => ({ ...current, ...patch }));
  const priorityId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    const failure = await onAdd(story);
    setSaving(false);
    if (failure) setError(failure);
    else onClose();
  }

  return (
    <FormDialog
      open
      portal
      onClose={onClose}
      title="Add story"
      submitLabel="Add story"
      submitting={saving}
      error={error}
      canSubmit={story.title.trim() !== '' && story.featureId !== ''}
      onSubmit={() => void save()}
    >
      <div className="board-form">
        <label className="hier-field">
          <span className="hier-field-label">Story</span>
          <input
            className="hier-input"
            value={story.title}
            maxLength={300}
            placeholder="As a shopper, I can pay with a saved card"
            autoComplete="off"
            data-autofocus
            onChange={(event) => change({ title: event.target.value })}
          />
        </label>
        <label className="hier-field">
          <span className="hier-field-label">Feature</span>
          <select
            className="hier-select"
            value={story.featureId}
            onChange={(event) =>
              setStory({ ...story, featureId: event.target.value })
            }
          >
            {features.map((feature) => (
              <option key={feature.id} value={feature.id}>
                {feature.name}
              </option>
            ))}
          </select>
        </label>
        <div className="rq-details">
          <label className="hier-field" htmlFor={priorityId}>
            <span className="hier-field-label">Priority</span>
            <PrioritySelect
              id={priorityId}
              value={story.priority}
              none="None"
              onChange={change}
            />
          </label>
          <StoryFields story={story} people={people} onChange={change} />
        </div>
      </div>
    </FormDialog>
  );
}
