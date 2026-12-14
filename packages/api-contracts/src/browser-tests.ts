export interface BrowserTestsVisual {
  dev: boolean | null;
  uat: boolean | null;
}

export interface BrowserTestsOwnTests {
  count: number;
  paths: string[];
}

export interface BrowserTestsStatusResponse {
  installed: boolean;
  branch: string;
  missingFiles: string[];
  presentFiles: string[];
  hasLockfile: boolean;
  playwrightVersion: string | null;
  frontend: boolean;
  ownTests: BrowserTestsOwnTests | null;
  canAdd: boolean;
  reason: string | null;
  visual: BrowserTestsVisual;
}

export interface BrowserTestsAddResponse {
  pullRequestNumber: number;
  branch: string;
  filesAdded: string[];
  filesUpdated: string[];
  filesSkipped: string[];
  notes: string[];
}
