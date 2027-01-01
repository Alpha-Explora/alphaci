'use client';

import './story-form.css';

import { useId, useState } from 'react';

import { FormDialog } from '@/features/groups/workspace';

import type { ProjectBoard } from '../../model/board-rules';
import { blankStory } from '../../model/new-story-rules';
import type { EvidenceImage } from '../../model/qa-attachment-types';
import type { StoryDraft } from '../../model/requirement-types';
import { STORY_IMAGES_MAX } from '../../model/story-image-rules';
import {
  CriteriaField,
  PrioritySelect,
  StoryPlanFields,
} from '../../requirements';
import {
  useImageDrafts,
  type ImageDrafts,
} from '../view-models/use-image-drafts';
import type { NewStory } from '../view-models/use-project-board-view-model';
import { ImagePicker, ImageTile } from './image-picker';

function StoryImageDrafts({ images }: Readonly<{ images: ImageDrafts }>) {
  return (
    <div className="hier-field" role="group" aria-label="Images">
      <span className="hier-field-label">Images (optional)</span>
      {images.drafts.length > 0 ? (
        <ul className="image-tiles">
          {images.drafts.map(({ id, url }, index) => (
            <ImageTile
              key={id}
              url={url}
              label={`image ${String(index + 1)}`}
              onRemove={() => images.remove(id)}
            />
          ))}
        </ul>
      ) : null}
      {images.full ? null : (
        <ImagePicker
          busy={images.busy}
          onFiles={(files) => void images.add(files)}
        />
      )}
      {images.error ? (
        <p className="story-edit__error" role="alert">
          {images.error}
        </p>
      ) : null}
    </div>
  );
}

function FeatureSelect({
  features,
  value,
  onChange,
}: Readonly<{
  features: ProjectBoard['features'];
  value: string;
  onChange: (featureId: string) => void;
}>) {
  return (
    <label className="hier-field">
      <span className="hier-field-label">Feature</span>
      <select
        className="hier-select"
        value={value}
        data-autofocus={value === '' || undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled>
          Choose the Feature this story belongs to
        </option>
        {features.map((feature) => (
          <option key={feature.id} value={feature.id}>
            {feature.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function firstChoice(features: ProjectBoard['features'], asked: string) {
  if (asked) return asked;
  return features.length === 1 ? (features[0]?.id ?? '') : '';
}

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
  onAdd: (
    story: NewStory,
    images: readonly EvidenceImage[],
  ) => Promise<string | null>;
  onClose: () => void;
}>) {
  const [story, setStory] = useState<NewStory>({
    ...blankStory(),
    featureId: firstChoice(features, featureId),
  });
  const change = (patch: Partial<StoryDraft>) =>
    setStory((current) => ({ ...current, ...patch }));
  const images = useImageDrafts(STORY_IMAGES_MAX);
  const priorityId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    const failure = await onAdd(
      story,
      images.drafts.map(({ image }) => image),
    );
    setSaving(false);
    if (failure) setError(failure);
    else onClose();
  }

  return (
    <FormDialog
      open
      size="wide"
      onClose={onClose}
      title="Add story"
      submitLabel="Add story"
      submitting={saving}
      error={error}
      canSubmit={
        story.title.trim() !== '' && story.featureId !== '' && !images.busy
      }
      onSubmit={() => void save()}
    >
      <div className="story-form">
        <div className="story-form__main">
          <FeatureSelect
            features={features}
            value={story.featureId}
            onChange={(next) =>
              setStory((current) => ({ ...current, featureId: next }))
            }
          />
          <label className="hier-field">
            <span className="hier-field-label">Story</span>
            <input
              className="hier-input"
              value={story.title}
              maxLength={300}
              placeholder="As a shopper, I can pay with a saved card"
              autoComplete="off"
              data-autofocus={story.featureId !== '' || undefined}
              onChange={(event) => change({ title: event.target.value })}
            />
          </label>
          <CriteriaField
            value={story.acceptanceCriteria}
            rows={6}
            onChange={change}
          />
          <StoryImageDrafts images={images} />
        </div>
        <div className="story-form__side">
          <label className="hier-field" htmlFor={priorityId}>
            <span className="hier-field-label">Priority</span>
            <PrioritySelect
              id={priorityId}
              value={story.priority}
              none="None"
              onChange={change}
            />
          </label>
          <StoryPlanFields story={story} people={people} onChange={change} />
        </div>
      </div>
    </FormDialog>
  );
}
