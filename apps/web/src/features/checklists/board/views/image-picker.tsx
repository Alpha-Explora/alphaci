'use client';

import './story-images.css';

import { useEffect, useRef, useState, type DragEvent } from 'react';

import { QA_IMAGE_TYPES } from '../../model/qa-attachment-rules';
import { CloseIcon, ImageIcon } from './board-icons';

export function imagesOf(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) =>
    file.type.startsWith('image/'),
  );
}

function usePastedImages(onFiles: (files: File[]) => void, active: boolean) {
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    if (!active) return;
    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented) return;
      const files = imagesOf(event.clipboardData);
      const text = event.clipboardData?.types.includes('text/plain');
      if (files.length === 0 || text) return;
      event.preventDefault();
      latest.current(files);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [active]);
}

export function ImagePicker({
  busy,
  onFiles,
}: Readonly<{ busy: boolean; onFiles: (files: File[]) => void }>) {
  const [over, setOver] = useState(false);
  usePastedImages(onFiles, !busy);
  const drag = (inside: boolean) => (event: DragEvent) => {
    event.preventDefault();
    setOver(inside);
  };
  return (
    <label
      className="image-picker"
      data-over={over || undefined}
      data-busy={busy || undefined}
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(event) => {
        drag(false)(event);
        const files = imagesOf(event.dataTransfer);
        if (files.length > 0 && !busy) onFiles(files);
      }}
    >
      <ImageIcon />
      <span>
        {busy ? 'Adding…' : <strong>Add images</strong>}
        {busy ? null : ' or drop or paste them here'}
      </span>
      <input
        className="sr-only"
        type="file"
        aria-label="Add images"
        multiple
        accept={QA_IMAGE_TYPES.join(',')}
        disabled={busy}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </label>
  );
}

export function ImageTile({
  url,
  label,
  onOpen,
  onRemove,
  onError,
}: Readonly<{
  url: string | null;
  label: string;
  onOpen?: () => void;
  onRemove?: () => void;
  onError?: () => void;
}>) {
  const picture = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={label} onError={onError} />
  ) : null;
  return (
    <li className="image-tile">
      {onOpen ? (
        <button type="button" aria-label={`Open ${label}`} onClick={onOpen}>
          {picture}
        </button>
      ) : (
        picture
      )}
      {onRemove ? (
        <button
          type="button"
          className="image-tile__remove"
          aria-label={`Remove ${label}`}
          onClick={onRemove}
        >
          <CloseIcon />
        </button>
      ) : null}
    </li>
  );
}
