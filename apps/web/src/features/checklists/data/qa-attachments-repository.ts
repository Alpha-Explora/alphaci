import { request } from '@/shared/api/request';

import {
  normalizeAttachment,
  normalizeAttachmentList,
} from '../model/qa-attachment-rules';
import type {
  QaAttachmentListWire,
  QaAttachmentWire,
} from '@/shared/api/contracts';

import type {
  EvidenceUploadInput,
  QaAttachment,
} from '../model/qa-attachment-types';

const enc = encodeURIComponent;

function runPath(deliveryProjectId: string, runId: string): string {
  return `/delivery-projects/${enc(deliveryProjectId)}/qa-runs/${enc(runId)}`;
}

function itemAttachmentsPath(
  deliveryProjectId: string,
  runId: string,
  itemId: string,
): string {
  return `${runPath(deliveryProjectId, runId)}/items/${enc(itemId)}/attachments`;
}

export function evidenceFormData(input: EvidenceUploadInput): FormData {
  const form = new FormData();
  form.append('file', input.file, input.fileName);
  if (input.caption) form.append('caption', input.caption);
  form.append('source', input.source);
  form.append('kind', 'evidence');
  return form;
}

export const qaAttachmentsRepository = {
  async listForItem(
    deliveryProjectId: string,
    runId: string,
    itemId: string,
  ): Promise<QaAttachment[]> {
    return normalizeAttachmentList(
      await request<QaAttachmentListWire>(
        itemAttachmentsPath(deliveryProjectId, runId, itemId),
      ),
    );
  },

  async listForRun(
    deliveryProjectId: string,
    runId: string,
  ): Promise<QaAttachment[]> {
    return normalizeAttachmentList(
      await request<QaAttachmentListWire>(
        `${runPath(deliveryProjectId, runId)}/attachments`,
      ),
    );
  },

  async upload(
    deliveryProjectId: string,
    runId: string,
    itemId: string,
    input: EvidenceUploadInput,
  ): Promise<QaAttachment> {
    return normalizeAttachment(
      await request<QaAttachmentWire>(
        itemAttachmentsPath(deliveryProjectId, runId, itemId),
        {
          method: 'POST',
          body: evidenceFormData(input),
        },
      ),
    );
  },

  async remove(
    deliveryProjectId: string,
    runId: string,
    attachmentId: string,
  ): Promise<void> {
    await request<unknown>(
      `${runPath(deliveryProjectId, runId)}/attachments/${enc(attachmentId)}`,
      {
        method: 'DELETE',
      },
    );
  },
};
