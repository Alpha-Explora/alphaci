export type CriterionStatus = 'covered' | 'weak' | 'uncovered';
export type StoryCoverageStatus =
  'covered' | 'gaps' | 'untested' | 'no_criteria';

export interface CriterionCoverage {
  text: string;
  status: CriterionStatus;
  score: number;
  matchedTestCase: { id: string; title: string } | null;
  matchedTerms: string[];
  missingTerms: string[];
}

export interface StoryCoverage {
  itemId: string;
  title: string;
  status: StoryCoverageStatus;
  testCaseCount: number;
  criteria: CriterionCoverage[];
}

export interface CoverageSummary {
  stories: number;
  covered: number;
  gaps: number;
  untested: number;
  noCriteria: number;
  criteria: number;
  criteriaCovered: number;
  criteriaWeak: number;
  criteriaUncovered: number;
  coverageRate: number | null;
}

export interface ProjectSemanticCoverage {
  deliveryProjectId: string;
  generatedAt: string;
  method: 'keyword-overlap';
  thresholds: { covered: number; weak: number };
  summary: CoverageSummary;
  features: Array<{
    requirementId: string;
    name: string;
    stories: StoryCoverage[];
  }>;
}
