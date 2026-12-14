export type QaAttachmentKind = 'evidence' | 'fix_proof' | 'automated';

export type QaAttachmentSource = 'capture' | 'paste' | 'upload' | 'playwright';

export type QaImageType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface QaAttachment {
  id: string;
  runId: string;
  runItemId: string;
  kind: QaAttachmentKind;
  contentType: QaImageType | null;
  byteSize: number | null;
  width: number | null;
  height: number | null;
  caption: string | null;
  source: QaAttachmentSource | null;
  testTitle: string | null;
  createdByLogin: string | null;
  createdAt: string | null;
  url: string | null;
  urlExpiresAt: string | null;
  canDelete: boolean;
}

export interface QaAttachmentRef {
  id: string;
  caption: string | null;
  kind: QaAttachmentKind;
  contentType: QaImageType | null;
}

export interface QaRunAttachmentSettings {
  enabled: boolean;
  canAdd: boolean;
}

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
