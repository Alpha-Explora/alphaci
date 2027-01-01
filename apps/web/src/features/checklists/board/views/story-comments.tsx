'use client';

import './story-comments.css';

import { useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react';

import { useNameOf } from '@/features/people/names';

import { personInitials, type BoardCard } from '../../model/board-rules';
import { QA_IMAGE_TYPES, stepIndex } from '../../model/qa-attachment-rules';
import { agoLabel } from '../../model/qa-run-rules';
import {
  COMMENT_IMAGES_MAX,
  COMMENT_MAX_LENGTH,
  type StoryComment,
} from '../../model/story-comment-rules';
import { EvidenceLightbox } from '../../studio';
import { useImageDrafts } from '../view-models/use-image-drafts';
import { useStoryComments } from '../view-models/use-story-comments';
import { ImageIcon } from './board-icons';
import { ImageTile, imagesOf } from './image-picker';

const pictureLabel = (index: number) => `picture ${String(index + 1)}`;

function CommentImages({
  comment,
  title,
  onStale,
}: Readonly<{ comment: StoryComment; title: string; onStale: () => void }>) {
  const [shown, setShown] = useState<number | null>(null);
  const { images } = comment;
  if (images.length === 0) return null;
  return (
    <>
      <ul className="image-tiles">
        {images.map((image, index) => (
          <ImageTile
            key={image.id}
            url={image.url}
            label={pictureLabel(index)}
            onOpen={() => {
              onStale();
              setShown(index);
            }}
            onError={onStale}
          />
        ))}
      </ul>
      {shown !== null && images[shown] ? (
        <EvidenceLightbox
          attachments={images}
          index={shown}
          heading="Comment"
          itemTitle={title}
          onClose={() => setShown(null)}
          onStep={(delta) => setShown(stepIndex(shown, delta, images.length))}
          onImageError={onStale}
        />
      ) : null}
    </>
  );
}

function DeleteComment({
  busy,
  onDelete,
}: Readonly<{ busy: boolean; onDelete: () => void }>) {
  const [asked, setAsked] = useState(false);
  if (!asked)
    return (
      <button
        type="button"
        className="story-comment__action"
        onClick={() => setAsked(true)}
      >
        Delete
      </button>
    );
  return (
    <span role="group" aria-label="Delete this comment?">
      <button
        type="button"
        className="story-comment__action"
        data-danger="true"
        disabled={busy}
        onClick={onDelete}
      >
        Delete it
      </button>
      <button
        type="button"
        className="story-comment__action"
        disabled={busy}
        onClick={() => setAsked(false)}
      >
        Keep it
      </button>
    </span>
  );
}

function CommentItem({
  comment,
  title,
  canChange,
  busy,
  onDelete,
  onStale,
}: Readonly<{
  comment: StoryComment;
  title: string;
  canChange: boolean;
  busy: boolean;
  onDelete: () => void;
  onStale: () => void;
}>) {
  const login = comment.createdByLogin;
  const name = useNameOf()(login);
  return (
    <li className="story-comment">
      <span className="board-person" aria-hidden="true">
        {personInitials({ id: login, login, name })}
      </span>
      <div>
        <p className="story-comment__by">
          <strong>{name}</strong>
          <time dateTime={comment.createdAt}>
            {agoLabel(comment.createdAt)}
          </time>
          {canChange && comment.canDelete ? (
            <DeleteComment busy={busy} onDelete={onDelete} />
          ) : null}
        </p>
        {comment.body ? (
          <p className="story-comment__text">{comment.body}</p>
        ) : null}
        <CommentImages comment={comment} title={title} onStale={onStale} />
      </div>
    </li>
  );
}

function CommentBox({
  busy,
  onSend,
}: Readonly<{
  busy: boolean;
  onSend: ReturnType<typeof useStoryComments>['add'];
}>) {
  const [text, setText] = useState('');
  const images = useImageDrafts(COMMENT_IMAGES_MAX);
  const file = useRef<HTMLInputElement>(null);
  const ready = text.trim() !== '' || images.drafts.length > 0;

  async function send() {
    if (!ready || busy || images.busy) return;
    const sent = await onSend(
      text.trim(),
      images.drafts.map(({ image }) => image),
    );
    if (!sent) return;
    setText('');
    images.clear();
  }

  function paste(event: ClipboardEvent) {
    const files = imagesOf(event.clipboardData);
    if (files.length === 0 || event.clipboardData.types.includes('text/plain'))
      return;
    event.preventDefault();
    void images.add(files);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    void images.add(files);
  }

  return (
    <div className="comment-box" data-draft={ready || undefined}>
      <textarea
        aria-label="Write a comment"
        placeholder="Write a comment"
        rows={2}
        value={text}
        maxLength={COMMENT_MAX_LENGTH}
        disabled={busy}
        onChange={(event) => setText(event.target.value)}
        onPaste={paste}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void send();
          }
        }}
      />
      {images.drafts.length > 0 ? (
        <ul className="image-tiles">
          {images.drafts.map(({ id, url }, index) => (
            <ImageTile
              key={id}
              url={url}
              label={pictureLabel(index)}
              onRemove={() => images.remove(id)}
            />
          ))}
        </ul>
      ) : null}
      {images.error ? (
        <p className="story-edit__error" role="alert">
          {images.error}
        </p>
      ) : null}
      <div className="comment-box__actions">
        <button
          type="button"
          className="board-icon-button"
          aria-label="Add pictures to the comment"
          title="Add pictures"
          disabled={busy || images.busy || images.full}
          onClick={() => file.current?.click()}
        >
          <ImageIcon />
        </button>
        <input
          ref={file}
          hidden
          type="file"
          aria-label="Pictures of the comment"
          multiple
          accept={QA_IMAGE_TYPES.join(',')}
          onChange={choose}
        />
        <button
          type="button"
          className="primary-button"
          disabled={!ready || busy || images.busy}
          onClick={() => void send()}
        >
          {busy ? 'Sending…' : 'Comment'}
        </button>
      </div>
    </div>
  );
}

export function StoryComments({
  card,
  canComment,
  onChanged,
}: Readonly<{ card: BoardCard; canComment: boolean; onChanged: () => void }>) {
  const vm = useStoryComments(card, onChanged);
  if (!canComment && card.commentCount === 0) return null;
  return (
    <section className="story-panel__section" aria-label="Comments">
      <header>
        <h3>Comments</h3>
        {vm.comments.length > 0 ? <span>{vm.comments.length}</span> : null}
      </header>
      {vm.loading ? <p>Loading…</p> : null}
      {vm.comments.length > 0 ? (
        <ul className="story-comments">
          {vm.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              title={card.title}
              canChange={canComment}
              busy={vm.busy}
              onDelete={() => void vm.remove(comment.id)}
              onStale={vm.refresh}
            />
          ))}
        </ul>
      ) : null}
      {vm.error ? (
        <p className="story-edit__error" role="alert">
          {vm.error}
        </p>
      ) : null}
      {canComment ? <CommentBox busy={vm.busy} onSend={vm.add} /> : null}
    </section>
  );
}
