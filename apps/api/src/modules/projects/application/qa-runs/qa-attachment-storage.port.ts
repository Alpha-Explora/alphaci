export const QA_ATTACHMENT_URL_TTL_SECONDS = 5 * 60;

export const QA_ATTACHMENT_STORE_MAX_BYTES = 3 * 1024 * 1024;

export const QA_ATTACHMENT_STORAGE = Symbol('QA_ATTACHMENT_STORAGE');

export class QaAttachmentStorageError extends Error {
  constructor(operation: string, detail: string) {
    super(`qa-attachments ${operation} failed: ${detail}`);
    this.name = 'QaAttachmentStorageError';
  }
}

export interface QaAttachmentObject {
  bytes: Buffer;
  contentType: string;
}

export interface QaAttachmentStoragePort {
  isConfigured(): boolean;
  upload(path: string, bytes: Buffer, contentType: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  signedUrls(paths: string[]): Promise<Map<string, string>>;
  readSignedLink(
    path: string,
    expiresAtEpochSeconds: number,
    signature: string,
  ): Promise<QaAttachmentObject | null>;
}
