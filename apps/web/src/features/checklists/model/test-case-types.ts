import type { QaActor } from './qa-run-types';

export type TestCaseStatus =
  'pending' | 'passed' | 'failed' | 'blocked' | 'not_applicable';

export interface RunTestCase {
  id: string;
  sourceTestCaseId: string | null;
  position: number;
  title: string;
  expectedResult: string | null;
  status: TestCaseStatus;
  notes: string | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number | null;
  definitionRowVersion: number | null;
}

export interface RunTestCategory {
  id: string | null;
  name: string;
  rowVersion: number | null;
  testCases: RunTestCase[];
}

export interface TestCaseDefinition {
  id: string;
  position: number;
  title: string;
  expectedResult: string | null;
  rowVersion: number | null;
}

export interface TestCategoryDefinition {
  id: string;
  position: number;
  name: string;
  rowVersion: number | null;
  testCases: TestCaseDefinition[];
}

export interface TestCaseCounts {
  total: number;
  passed: number;
  notApplicable: number;
  failed: number;
  blocked: number;
  pending: number;
  open: number;
}

export interface SetTestCaseResultInput {
  expectedRowVersion: number;
  status?: TestCaseStatus;
  notes?: string | null;
}

export interface TestCaseInput {
  title: string;
  expectedResult: string | null;
}

export type TestCaseForm =
  | { mode: 'add-category'; itemId: string; name: string }
  | {
      mode: 'rename-category';
      itemId: string;
      categoryId: string;
      rowVersion: number;
      name: string;
    }
  | {
      mode: 'add-case';
      itemId: string;
      categoryId: string;
      title: string;
      expectedResult: string;
    }
  | {
      mode: 'edit-case';
      itemId: string;
      testCaseId: string;
      rowVersion: number;
      title: string;
      expectedResult: string;
    }
  | {
      mode: 'note';
      itemId: string;
      runTestCaseId: string;
      rowVersion: number;
      notes: string;
    };
