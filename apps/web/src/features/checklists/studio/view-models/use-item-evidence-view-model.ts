'use client';

import { useEffect, useRef, useState } from 'react';

import {
  captureElement,
  imageFromFile,
  supportsScreenCapture,
} from '../../data/evidence-capture-repository';
import { qaAttachmentsRepository } from '../../data/qa-attachments-repository';
import {
  evidenceFileName,
  firstImageIndex,
} from '../../model/evidence-image-rules';
import type { ProjectQaRunItem } from '../../model/project-run-types';
import {
  attachmentErrorMessage,
  canDeleteEvidence,
  captionError,
  captionPayload,
  captureErrorMessage,
  evidenceAtLimit,
  evidenceCount,
  stepIndex,
} from '../../model/qa-attachment-rules';
import type {
  EvidenceImage,
  EvidenceUploadInput,
  QaAttachment,
} from '../../model/qa-attachment-types';
import { errorCode } from '../../model/wire-readers';
import type { PreviewCaptureTarget } from './preview-capture-target';
import { useRememberedFlag } from './use-remembered-flag';
import type { RunEvidenceViewModel } from './use-run-evidence-view-model';

export type ItemEvidenceStatus =
  'idle' | 'preparing' | 'draft' | 'saving' | 'deleting';

export type EvidenceSource = EvidenceUploadInput['source'];

export interface EvidenceDraft {
  image: EvidenceImage;
  previewUrl: string;
  source: EvidenceSource;
}

export interface ItemEvidenceViewModel {
  status: ItemEvidenceStatus;
  attachments: QaAttachment[] | undefined;
  count: number;
  canAdd: boolean;
  atLimit: boolean;
  canCapture: boolean;
  showCaptureHint: boolean;
  draft: EvidenceDraft | null;
  caption: string;
  error: string | null;
  confirmingDeleteId: string | null;
  lightboxIndex: number | null;
  canDelete: (attachment: QaAttachment) => boolean;
  capture: () => Promise<void>;
  paste: (files: ReadonlyArray<File>) => boolean;
  choose: (file: File | null | undefined) => void;
  setCaption: (caption: string) => void;
  save: () => Promise<void>;
  discard: () => void;
  askDelete: (attachmentId: string) => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  openLightbox: (index: number) => void;
  closeLightbox: () => void;
  step: (delta: number) => void;
  imageFailed: () => void;
  dismissError: () => void;
}

const PREPARE_ERROR = 'The image could not be read. Try another screenshot.';
const SAVE_ERROR = 'The screenshot could not be saved. Try again in a moment.';
const DELETE_ERROR =
  'The screenshot could not be deleted. Try again in a moment.';

const RELOAD_CODES: ReadonlySet<string> = new Set([
  'QA_ATTACHMENT_LIMIT',
  'QA_RUN_SIGNED_OFF',
]);

function useDraft(): [
  EvidenceDraft | null,
  (next: EvidenceDraft | null) => void,
] {
  const [draft, setDraftState] = useState<EvidenceDraft | null>(null);
  const current = useRef<EvidenceDraft | null>(null);
  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current.previewUrl);
    },
    [],
  );
  function setDraft(next: EvidenceDraft | null) {
    if (current.current && current.current !== next)
      URL.revokeObjectURL(current.current.previewUrl);
    current.current = next;
    setDraftState(next);
  }
  return [draft, setDraft];
}

function isBusy(status: ItemEvidenceStatus): boolean {
  return status === 'preparing' || status === 'saving' || status === 'deleting';
}

function shownIndex(index: number | null, length: number): number | null {
  return index !== null && index < length ? index : null;
}

export function useItemEvidenceViewModel(options: {
  item: ProjectQaRunItem;
  evidence: RunEvidenceViewModel;
  captureTarget: PreviewCaptureTarget | null;
}): ItemEvidenceViewModel {
  const { item, evidence, captureTarget } = options;
  const attachments = evidence.forItem(item.id);
  const count = evidenceCount(attachments, item.attachmentCount);
  const [status, setStatus] = useState<ItemEvidenceStatus>('idle');
  const [draft, setDraft] = useDraft();
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(
    null,
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [hintSeen, toggleHintSeen] = useRememberedFlag(
    'alphaci.qa.evidence.capture-hint-seen',
    false,
  );
  const canAdd = evidence.canAdd && !evidenceAtLimit(count);
  const busy = isBusy(status);

  function adopt(image: EvidenceImage, source: EvidenceSource) {
    setDraft({ image, previewUrl: URL.createObjectURL(image.blob), source });
    setStatus('draft');
  }

  function failPreparing(message: string | null) {
    setError(message);
    setStatus(draft ? 'draft' : 'idle');
  }

  async function prepare(file: Blob, source: EvidenceSource) {
    if (!canAdd || busy) return;
    setStatus('preparing');
    setError(null);
    try {
      adopt(await imageFromFile(file), source);
    } catch (cause) {
      failPreparing(attachmentErrorMessage(cause, PREPARE_ERROR));
    }
  }

  async function capture() {
    const frame = captureTarget?.current;
    if (!frame || !canAdd || busy) return;
    if (!hintSeen) toggleHintSeen();
    setStatus('preparing');
    setError(null);
    try {
      const grab = () => captureElement(frame);
      const hiding = captureTarget?.whileCapturing;
      adopt(await (hiding ? hiding(grab) : grab()), 'capture');
    } catch (cause) {
      failPreparing(captureErrorMessage(cause));
    }
  }

  function clearDraft() {
    setDraft(null);
    setCaption('');
    setStatus('idle');
  }

  async function save() {
    if (!draft || status !== 'draft') return;
    const invalid = captionError(caption);
    if (invalid) {
      setError(invalid);
      return;
    }
    setStatus('saving');
    setError(null);
    try {
      const saved = await qaAttachmentsRepository.upload(
        evidence.deliveryProjectId,
        evidence.runId,
        item.id,
        {
          file: draft.image.blob,
          fileName: evidenceFileName(draft.image.type, new Date()),
          caption: captionPayload(caption),
          source: draft.source,
        },
      );
      evidence.added(saved);
      clearDraft();
    } catch (cause) {
      setError(attachmentErrorMessage(cause, SAVE_ERROR));
      setStatus('draft');
      if (RELOAD_CODES.has(errorCode(cause))) evidence.reload();
    }
  }

  async function confirmDelete() {
    const id = confirmingDeleteId;
    if (!id || busy) return;
    setStatus('deleting');
    setError(null);
    try {
      await qaAttachmentsRepository.remove(
        evidence.deliveryProjectId,
        evidence.runId,
        id,
      );
      evidence.removed(id);
      setLightboxIndex(null);
    } catch (cause) {
      setError(attachmentErrorMessage(cause, DELETE_ERROR));
      if (RELOAD_CODES.has(errorCode(cause))) evidence.reload();
    } finally {
      setConfirmingDeleteId(null);
      setStatus(draft ? 'draft' : 'idle');
    }
  }

  const length = attachments?.length ?? 0;

  return {
    status,
    attachments,
    count,
    canAdd,
    atLimit: evidence.canAdd && evidenceAtLimit(count),
    canCapture: canAdd && captureTarget !== null && supportsScreenCapture(),
    showCaptureHint: !hintSeen,
    draft,
    caption,
    error,
    confirmingDeleteId,
    lightboxIndex: shownIndex(lightboxIndex, length),
    canDelete: (attachment) =>
      canDeleteEvidence(attachment, {
        status: evidence.open ? 'open' : 'signed_off',
      }),
    capture,
    paste: (files) => {
      const index = firstImageIndex(files.map((file) => file.type));
      if (index < 0 || !canAdd) return false;
      void prepare(files[index], 'paste');
      return true;
    },
    choose: (file) => {
      if (file) void prepare(file, 'upload');
    },
    setCaption,
    save,
    discard: () => {
      clearDraft();
      setError(null);
    },
    askDelete: (attachmentId) => {
      setError(null);
      setConfirmingDeleteId(attachmentId);
    },
    cancelDelete: () => setConfirmingDeleteId(null),
    confirmDelete,
    openLightbox: (index) => {
      evidence.refreshIfExpired();
      setLightboxIndex(index);
    },
    closeLightbox: () => setLightboxIndex(null),
    step: (delta) =>
      setLightboxIndex((current) =>
        current === null ? current : stepIndex(current, delta, length),
      ),
    imageFailed: evidence.refreshIfExpired,
    dismissError: () => setError(null),
  };
}
