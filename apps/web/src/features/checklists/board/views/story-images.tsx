'use client';

import { useState } from 'react';

import type { BoardCard } from '../../model/board-rules';
import { stepIndex } from '../../model/qa-attachment-rules';
import { EvidenceLightbox } from '../../studio';
import { useStoryImages } from '../view-models/use-story-images';
import { ImagePicker, ImageTile } from './image-picker';

const labelOf = (index: number) => `image ${String(index + 1)}`;

function RemoveQuestion({
  label,
  busy,
  onRemove,
  onKeep,
}: Readonly<{
  label: string;
  busy: boolean;
  onRemove: () => void;
  onKeep: () => void;
}>) {
  return (
    <div className="story-delete" role="group" aria-label={`Remove ${label}?`}>
      <p>Remove {label}?</p>
      <button
        type="button"
        className="hier-btn-danger"
        disabled={busy}
        onClick={onRemove}
      >
        {busy ? 'Removing…' : 'Remove'}
      </button>
      <button
        type="button"
        className="tool-button"
        disabled={busy}
        onClick={onKeep}
      >
        Keep it
      </button>
    </div>
  );
}

type Images = ReturnType<typeof useStoryImages>;

function ImageViewer({
  vm,
  title,
  index,
  onIndex,
}: Readonly<{
  vm: Images;
  title: string;
  index: number | null;
  onIndex: (index: number | null) => void;
}>) {
  if (index === null || !vm.images[index]) return null;
  return (
    <EvidenceLightbox
      attachments={vm.images}
      index={index}
      heading="Images"
      itemTitle={title}
      onClose={() => onIndex(null)}
      onStep={(delta) => onIndex(stepIndex(index, delta, vm.images.length))}
      onImageError={vm.refresh}
    />
  );
}

function ImageTiles({
  vm,
  canEdit,
  onOpen,
}: Readonly<{
  vm: Images;
  canEdit: boolean;
  onOpen: (index: number) => void;
}>) {
  const [asked, setAsked] = useState<string | null>(null);
  const askedAt = vm.images.findIndex(({ id }) => id === asked);
  if (vm.images.length === 0) return null;
  return (
    <>
      <ul className="image-tiles">
        {vm.images.map((image, index) => (
          <ImageTile
            key={image.id}
            url={image.url}
            label={labelOf(index)}
            onOpen={() => {
              vm.refresh();
              onOpen(index);
            }}
            onRemove={canEdit ? () => setAsked(image.id) : undefined}
            onError={vm.refresh}
          />
        ))}
      </ul>
      {asked && askedAt >= 0 ? (
        <RemoveQuestion
          label={labelOf(askedAt)}
          busy={vm.busy}
          onRemove={() => void vm.remove(asked).then(() => setAsked(null))}
          onKeep={() => setAsked(null)}
        />
      ) : null}
    </>
  );
}

export function StoryImages({
  card,
  canEdit,
  onChanged,
}: Readonly<{ card: BoardCard; canEdit: boolean; onChanged: () => void }>) {
  const vm = useStoryImages(card, onChanged);
  const [shown, setShown] = useState<number | null>(null);
  if (!canEdit && card.imageCount === 0) return null;
  return (
    <section className="story-panel__section" aria-label="Images">
      <header>
        <h3>Images</h3>
      </header>
      {vm.loading ? <p>Loading…</p> : null}
      <ImageTiles vm={vm} canEdit={canEdit} onOpen={setShown} />
      {vm.error ? (
        <p className="story-edit__error" role="alert">
          {vm.error}
        </p>
      ) : null}
      {canEdit && !vm.full ? (
        <ImagePicker busy={vm.busy} onFiles={(files) => void vm.add(files)} />
      ) : null}
      <ImageViewer
        vm={vm}
        title={card.title}
        index={shown}
        onIndex={setShown}
      />
    </section>
  );
}
