export interface ImportSheet {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface QaImportPreviewResponse {
  sheets: ImportSheet[];
}

export interface StoryImportResult {
  added: number;
  skipped: number;
  newFeatures: number;
}
