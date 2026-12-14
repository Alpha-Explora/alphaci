import type {
  QaAttachmentContentTypeName,
  QaAttachmentSource,
  QaAttachmentWire,
  QaRunAttachmentsState,
  QaRunItemAttachmentRef,
} from '@/shared/api/contracts';

export type {
  QaAttachmentKind,
  QaAttachmentSource,
  QaAttachmentWire,
} from '@/shared/api/contracts';

export type QaImageType = QaAttachmentContentTypeName;

export interface QaAttachment extends Omit<QaAttachmentWire, 'url'> {
  url: string | null;
}

export type QaAttachmentRef = QaRunItemAttachmentRef;

export type QaRunAttachmentSettings = QaRunAttachmentsState;

export interface EvidenceUploadInput {
  file: Blob;
  fileName: string;
  caption: string | null;
  source: Exclude<QaAttachmentSource, 'playwright'>;
}

export interface EvidenceImage {
  blob: Blob;
  type: QaImageType;
  width: number;
  height: number;
}
