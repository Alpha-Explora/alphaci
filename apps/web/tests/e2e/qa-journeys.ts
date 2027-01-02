import assert from 'node:assert/strict';

import type { BrowserContext, Locator, Page, Route } from '@playwright/test';

import type {
  AppRole,
  AuthMeResponse,
  CapabilitiesResponse,
  DeliveryProjectMember,
  QaMobileAppsResponse,
  MobileBuildsResponse,
  GithubOrganization,
  Instance,
  StoryCommentWire as StoryComment,
  StoryImageWire as StoryImage,
  ProjectAuditEventsResponse,
  ProjectCommitsResponse,
  ProjectOptionsResponse,
  ProjectOverviewResponse,
  ProjectPreviewsResponse,
  ProvisionedProject,
  PullRequestCheck,
  PullRequestDetailResponse,
  PullRequestFile,
  PullRequestReview,
  PullRequestReviewInput,
  PullRequestSummary,
  WaitingPullRequestsResponse,
  WorkflowFileMetadata,
} from '../../src/shared/api/contracts';
import type {
  DeliveryProject,
  GroupMember,
  GroupSummary,
} from '../../src/features/groups/data/hierarchy-contracts';
import type {
  MoveOutcome,
  ProjectFoldersSnapshot,
  RepoRole,
} from '../../src/features/teams/project-folders/model/project-folder-types';
import type { ProjectFolderWire } from '../../src/features/projects/detail/model/project-folder-types';
import type { NotificationsListResponse } from '../../src/features/notifications/model/notifications-types';
import type {
  AdminUserDetail,
  AdminUsersPage,
  FeedbackRecord,
  NotificationSwitch,
} from '../../src/features/admin/model/admin-types';
import type { WorkspacesMeResponse } from '../../src/features/workspace/selection/model/workspace-types';
import type {
  ChecklistTargetPersona,
  ChecklistVerificationType,
  QaChecklist,
  QaChecklistListResponse,
} from '../../src/features/checklists/model/checklist-types';
import type { QaRunAutomationWire } from '../../src/features/checklists/model/qa-automation-types';
import { QA_ERROR_MESSAGES } from '../../src/features/checklists/model/qa-error-messages';
import type {
  ProjectIterationCurrentWire,
  ProjectIterationWire,
  ProjectQaRunWire,
  QaPromotionMergeWire,
  QaPromotionStatusWire,
} from '../../src/shared/api/contracts';
import type {
  QaActor,
  QaDefectSeverity,
  QaFixRequest,
  QaRunItemStatus,
  QaSignoff,
  QaVerdict,
} from '../../src/features/checklists/model/qa-run-types';
import type {
  ProjectRequirementsResponseWire,
  RequirementItemWire,
  RequirementKind,
  RequirementProgress,
  RequirementWire,
} from '../../src/features/checklists/model/requirement-types';
import type { HeadStatusWire } from '../../src/features/checklists/model/project-run-types';
import type {
  RunTestCategory,
  TestCaseStatus,
  TestCategoryDefinition,
} from '../../src/features/checklists/model/test-case-types';
import {
  canDrop,
  withCard,
  type BoardCard,
  type BoardColumn,
  type BoardStage,
  type ProjectBoard,
} from '../../src/features/checklists/model/board-rules';
import { fullBoardFeatures } from './full-board';
import { json, text } from './support';

interface QaChecklistItemInput {
  title: string;
  description?: string | null;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier?: string | null;
}

const MINUTE = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

interface Person extends QaActor {
  name: string;
  email: string;
}

const PEOPLE: Record<AppRole, Person> = {
  admin: {
    id: 'user-admin',
    login: 'ria-admin',
    name: 'Ria Admin',
    email: 'ria@example.test',
  },
  lead: {
    id: 'user-lead',
    login: 'tone-lead',
    name: 'Tone Lead',
    email: 'tone@example.test',
  },
  qa: {
    id: 'user-qa',
    login: 'ana-qa',
    name: 'Ana QA',
    email: 'ana@example.test',
  },
  member: {
    id: 'user-dev',
    login: 'miguel-dev',
    name: 'Miguel Dev',
    email: 'miguel@example.test',
  },
};

function personById(id: string): Person {
  return Object.values(PEOPLE).find((person) => person.id === id)!;
}

const ROLE_BADGES: Record<AppRole, string> = {
  admin: 'Admin',
  lead: 'Product owner',
  qa: 'QA Team',
  member: 'Developer',
};

const WORKSPACE = { id: 'ws-checkout', name: 'Checkout squad' };
const PROJECT_ID = 'project-1';
const MAIN_SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const UAT_SHA = '9f8e7d6c5b4a39281706f5e4d3c2b1a098765432';
const PREVIEW_ORIGIN = 'https://storefront-web-git-uat.vercel.app';
const MAIN_PREVIEW_ORIGIN = 'https://storefront-web.vercel.app';
const QA_BRANCH = 'uat';
const FEATURE_CHECKS: PullRequestCheck[] = (
  ['Access', 'Quality', 'Package', 'Verify'] as const
).map((stage, index) => ({
  name: `alphaci/${stage.toLowerCase()}`,
  status: 'completed',
  conclusion: 'success',
  detailsUrl: null,
  startedAt: null,
  completedAt: null,
  id: index + 1,
  workflowName: null,
  event: null,
  jobId: null,
  title: null,
  summary: null,
  description: null,
  kind: 'status',
}));
const FEATURE_FILES: PullRequestFile[] = [
  {
    filename: 'src/features/cart/restore-cart.ts',
    status: 'added',
    additions: 14,
    deletions: 0,
    changes: 14,
    patch: [
      '@@ -0,0 +1,14 @@',
      "+import { readCart, writeCart } from './cart-storage';",
      '+',
      '+export async function restoreCart(userId: string) {',
      '+  const guest = await readCart(null);',
      '+  if (guest.items.length === 0) return;',
      '+',
      '+  const saved = await readCart(userId);',
      '+  await writeCart(userId, {',
      '+    items: [...saved.items, ...guest.items],',
      '+  });',
      '+',
      '+  await writeCart(null, { items: [] });',
      '+}',
      '+',
    ].join('\n'),
  },
  {
    filename: 'src/features/auth/use-sign-in.ts',
    status: 'modified',
    additions: 6,
    deletions: 2,
    changes: 8,
    patch: [
      '@@ -8,9 +8,13 @@ export function useSignIn() {',
      '   const router = useRouter();',
      ' ',
      '   return async function signIn(form: SignInForm) {',
      '-    await authenticate(form);',
      "-    router.push('/');",
      '+    const user = await authenticate(form);',
      '+    await restoreCart(user.id);',
      '+',
      "+    const next = form.returnTo ?? '/';",
      '+    router.push(next);',
      '+    router.refresh();',
      '   };',
      ' }',
    ].join('\n'),
  },
];
const FEATURE_PR: PullRequestSummary = {
  number: 12,
  title: 'Keep the cart after sign-in',
  state: 'open',
  draft: false,
  merged: false,
  htmlUrl: 'https://github.com/tone/storefront-web/pull/12',
  headRef: 'feature/keep-cart',
  baseRef: 'dev',
  author: 'sam-dev',
  authorAvatarUrl: null,
  createdAt: '2026-12-27T08:00:00Z',
  updatedAt: '2026-12-27T09:00:00Z',
  additions: 20,
  deletions: 2,
  changedFiles: 2,
};
const PROMOTION_PR = {
  number: 42,
  url: 'https://github.com/tone/storefront-web/pull/42',
};
const MERGE_SHA = '5a5b5c5d5e5f60718293a4b5c6d7e8f901234567';
const GITHUB_REFUSAL =
  'At least 1 approving review is required by reviewers with write access.';
const VERIFY_RUN_URL =
  'https://github.com/tone/storefront-web/actions/runs/11873450921';
const QUALITY_RUN_URL =
  'https://github.com/tone/storefront-web/actions/runs/11873450377';

type TeamProject = ProvisionedProject & {
  workflowFiles: WorkflowFileMetadata[];
  workspaceId: string;
};

const PROJECTS: TeamProject[] = [
  {
    id: PROJECT_ID,
    repoFullName: 'tone/storefront-web',
    serviceName: 'storefront-web',
    templateId: 'fe-nextjs',
  },
  {
    id: 'project-2',
    repoFullName: 'tone/orders-api',
    serviceName: 'orders-api',
    templateId: 'be-nestjs',
  },
].map((entry) => ({
  ...entry,
  workflowPath: '.github/workflows/00-alphaci-access.yml',
  workflowFiles: [
    {
      stage: 'access',
      name: 'ALPHACI Access Gate',
      path: '.github/workflows/00-alphaci-access.yml',
      gated: true,
    },
    {
      stage: 'quality',
      name: 'ALPHACI Quality',
      path: '.github/workflows/10-alphaci-quality.yml',
      gated: true,
    },
  ],
  status: 'provisioned' as const,
  githubCommitSha: MAIN_SHA,
  githubCommitUrl: `https://github.com/${entry.repoFullName}/commit/${MAIN_SHA}`,
  failureReason: null,
  repoUrl: `https://github.com/${entry.repoFullName}`,
  visibility: 'private',
  repoShape: 'single',
  projectTypeId: null,
  workflowRecipeId: null,
  projectOptions: {},
  workspaceId: WORKSPACE.id,
}));

const STOREFRONT_FOLDER = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a41';
const LOYALTY_FOLDER = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a42';
const SYSTEM_ID = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a40';

interface FolderRepoRow {
  id: string;
  name: string;
  repoFullName: string;
  projectId: string | null;
  role: RepoRole;
  archived: boolean;
}

interface FolderRow {
  id: string;
  name: string;
  createdAt: string;
  archived: boolean;
  repositories: FolderRepoRow[];
}

function seedFolders(): FolderRow[] {
  return [
    {
      id: LOYALTY_FOLDER,
      name: 'loyalty',
      createdAt: ago(20 * 24 * 60 * MINUTE),
      archived: false,
      repositories: [],
    },
    {
      id: STOREFRONT_FOLDER,
      name: 'storefront',
      createdAt: ago(30 * 24 * 60 * MINUTE),
      archived: false,
      repositories: [
        {
          id: 'repo-web',
          name: 'storefront-web',
          repoFullName: 'tone/storefront-web',
          projectId: PROJECT_ID,
          role: 'frontend',
          archived: false,
        },
        {
          id: 'repo-api',
          name: 'orders-api',
          repoFullName: 'tone/orders-api',
          projectId: 'project-2',
          role: 'backend',
          archived: false,
        },
      ],
    },
  ];
}

const RELEASE_CHECKLIST = {
  name: 'Release smoke test',
  description: 'Run before every promotion to production.',
  items: [
    {
      title: 'Checkout completes with a saved card',
      description: 'Use the staging Visa ending 4242.',
      targetPersona: 'qa',
      verificationType: 'playwright',
      testIdentifier: 'e2e/checkout.spec.ts › pays with a saved card',
    },
    {
      title: 'Coupon total matches the cart lines',
      description: null,
      targetPersona: 'all',
      verificationType: 'manual',
      testIdentifier: null,
    },
    {
      title: 'Order confirmation email arrives',
      description: null,
      targetPersona: 'all',
      verificationType: 'manual',
      testIdentifier: null,
    },
  ] satisfies QaChecklistItemInput[],
};

const VERIFY_FAILURE_NAME =
  'e2e/checkout.spec.ts > checkout > pays with a saved card';
const VERIFY_FAILURE_MESSAGE =
  'Expected "Order placed" but the page said "Card declined".';

function defaultAutomation(): QaRunAutomationWire {
  return {
    verify: {
      stage: 'verify',
      status: 'failure',
      runId: 11873450921,
      runUrl: VERIFY_RUN_URL,
      reportedAt: ago(12 * MINUTE),
      tests: {
        total: 20,
        passed: 19,
        failed: 1,
        failures: [
          { name: VERIFY_FAILURE_NAME, message: VERIFY_FAILURE_MESSAGE },
        ],
        failuresTruncated: false,
      },
    },
    quality: {
      stage: 'quality',
      status: 'success',
      runId: 11873450377,
      runUrl: QUALITY_RUN_URL,
      reportedAt: ago(15 * MINUTE),
      tests: {
        total: 142,
        passed: 142,
        failed: 0,
        failures: [],
        failuresTruncated: false,
      },
    },
  };
}

const canMergePromotion = (role: AppRole) =>
  role === 'lead' || role === 'admin';
const canManageChecklists = (role: AppRole) =>
  role === 'admin' || role === 'lead';

const OPEN_DEFECT_STATUSES: ReadonlyArray<QaRunItemStatus> = [
  'failed',
  'blocked',
];

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`HTTP ${status}`);
  }
}

const REASONS: Record<number, string> = {
  400: 'Bad Request',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
};

function nestError(status: number, message: string): HttpError {
  return new HttpError(status, {
    statusCode: status,
    message,
    error: REASONS[status],
  });
}

interface RecordedCall {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  accept: string | null;
  status: number;
  at: number;
}

interface ApiRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown>;
  raw: string;
}

interface ApiReply {
  status?: number;
  body: unknown;
  expected?: boolean;
  contentType?: string;
}

type Handler = (match: RegExpExecArray, request: ApiRequest) => ApiReply;

interface RequirementItemRow {
  id: string;
  position: number;
  title: string;
  acceptanceCriteria: string | null;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
  progress: RequirementProgress;
  progressBy: QaActor | null;
  progressAt: string | null;
  rowVersion: number;
  testCategories: TestCategoryDefinition[];
  dueDate: string | null;
  priority: BoardCard['priority'];
}

interface RunTestCaseResult {
  status: TestCaseStatus;
  notes: string | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number;
}

interface RequirementRow {
  id: string;
  kind: RequirementKind;
  deliveryProjectId: string;
  name: string;
  description: string | null;
  version: number;
  archivedAt: string | null;
  createdAt: string;
  items: RequirementItemRow[];
}

interface ProjectRunItemRow {
  id: string;
  position: number;
  sourceItemId: string;
  requirementId: string;
  requirementName: string;
  requirementKind: RequirementKind;
  title: string;
  description: string | null;
  acceptanceCriteria: string | null;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
  status: QaRunItemStatus;
  notes: string | null;
  defectSeverity: QaDefectSeverity | null;
  reproductionSteps: string | null;
  fixRequest: QaFixRequest | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number;
  testCaseResults: Record<string, RunTestCaseResult>;
  poAcceptance: {
    status: 'pending' | 'passed';
    acceptedBy: QaActor | null;
    acceptedAt: string | null;
  };
}

interface ProjectRunRow {
  id: string;
  deliveryProjectId: string;
  status: 'open' | 'signed_off';
  createdBy: QaActor;
  createdAt: string;
  heads: Array<{ projectId: string; repoFullName: string; sha: string }>;
  items: ProjectRunItemRow[];
  signoff: QaSignoff | null;
}

function runSummary(
  items: ReadonlyArray<{
    status: QaRunItemStatus;
    defectSeverity: QaDefectSeverity | null;
  }>,
): ProjectQaRunWire['summary'] {
  const byStatus: Record<QaRunItemStatus, number> = {
    pending: 0,
    passed: 0,
    failed: 0,
    blocked: 0,
  };
  for (const item of items) byStatus[item.status] += 1;
  const open = items.filter(
    (item) => item.status === 'failed' || item.status === 'blocked',
  );
  return {
    total: items.length,
    byStatus,
    openDefects: open.length,
    blockers: open.filter((item) => item.defectSeverity === 'blocker').length,
  };
}

const DEFAULT_COLUMNS: BoardColumn[] = [
  { id: 'todo', stage: 'todo', name: 'To do', color: 'neutral' },
  {
    id: 'in_progress',
    stage: 'in_progress',
    name: 'In progress',
    color: 'blue',
  },
  { id: 'in_qa', stage: 'in_qa', name: 'In QA', color: 'amber' },
  { id: 'done', stage: 'done', name: 'Done', color: 'green' },
];

const STORY_IMAGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300"><rect width="480" height="300" fill="#f4efe9"/><rect x="28" y="28" width="180" height="20" rx="4" fill="#3a3532"/><rect x="28" y="72" width="424" height="60" rx="8" fill="#fff" stroke="#d8cfc6"/><rect x="28" y="146" width="424" height="60" rx="8" fill="#fff" stroke="#c8502f" stroke-width="3"/><rect x="28" y="236" width="150" height="38" rx="8" fill="#c8502f"/></svg>`;

const IMPORT_SHEET = {
  name: 'Stories',
  headers: [
    'Feature',
    'User story',
    'Acceptance criteria',
    'Priority',
    'Due date',
  ],
  rows: [
    [
      'Checkout with saved cards',
      'As a shopper, I can pay in two parts',
      'Both parts add up to the total\nEach part has its own receipt',
      'High',
      '31/01/2027',
    ],
    ['', 'As a shopper, I can see my last payment', '', '', '05/02/2027'],
    [
      'Gift cards',
      'As a shopper, I can buy a gift card',
      'The code arrives by email',
      'medium',
      '',
    ],
  ],
};

class QaMockBackend {
  private boardColumns: BoardColumn[] = DEFAULT_COLUMNS;
  private readonly boardPlaces = new Map<
    string,
    { columnId?: string; assignee?: QaActor | null }
  >();
  readonly calls: RecordedCall[] = [];
  readonly refusals: string[] = [];
  readonly checklists: QaChecklist[] = [];
  private readonly repositoryShares = new Map<string, string[]>();

  private isSharedTo(checklist: QaChecklist, projectId: string): boolean {
    return (this.repositoryShares.get(checklist.id) ?? []).includes(projectId);
  }
  automation: QaRunAutomationWire = defaultAutomation();
  mobileBuilds: MobileBuildsResponse | null = null;
  mobileApps: QaMobileAppsResponse = { apps: [], approvalHold: null };
  hasWebsite = true;
  workspaceRuns: Array<Record<string, unknown>> = [];
  readonly folders: FolderRow[] = seedFolders();
  moveConflictArmed = false;
  readonly expectedErrors: string[] = [];
  activityForbiddenArmed = false;
  mergeMode: 'merge' | 'refuse' = 'merge';
  promotionPr: { number: number; url: string } | null = PROMOTION_PR;
  readonly requirements: RequirementRow[] = [];
  readonly projectRuns: ProjectRunRow[] = [];
  private seq = 0;
  private readonly routes: Array<[string, RegExp, Handler]>;

  constructor(
    readonly role: AppRole,
    private readonly qaCapability: 'enabled' | 'absent' = 'enabled',
  ) {
    this.routes = this.buildRoutes();
  }

  get actor(): QaActor {
    const person = PEOPLE[this.role];
    return { id: person.id, login: person.login };
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  callsTo(method: string, pathPattern: RegExp): RecordedCall[] {
    return this.calls.filter(
      (call) => call.method === method && pathPattern.test(call.path),
    );
  }

  seedChecklist(
    input: {
      name: string;
      description: string | null;
      items: QaChecklistItemInput[];
    },
    sharedProjectIds: string[],
  ): QaChecklist {
    const at = ago(3 * 24 * 60 * MINUTE);
    const checklist: QaChecklist = {
      id: this.nextId('checklist'),
      workspaceId: WORKSPACE.id,
      name: input.name,
      description: input.description,
      version: 1,
      archivedAt: null,
      createdBy: PEOPLE.lead.id,
      createdAt: at,
      updatedAt: at,
      items: this.toChecklistItems(input.items),
    };
    this.checklists.push(checklist);
    this.repositoryShares.set(checklist.id, sharedProjectIds);
    return checklist;
  }

  private toChecklistItems(
    items: QaChecklistItemInput[],
  ): QaChecklist['items'] {
    return items.map((item, index) => ({
      id: this.nextId('checklist-item'),
      position: index,
      title: item.title,
      description: item.description ?? null,
      targetPersona: item.targetPersona,
      verificationType: item.verificationType,
      testIdentifier: item.testIdentifier ?? null,
    }));
  }

  seedRequirement(
    deliveryProjectId: string,
    input: {
      kind: RequirementKind;
      name: string;
      items: Array<{
        title: string;
        acceptanceCriteria?: string;
        progress?: RequirementProgress;
        priority?: BoardCard['priority'];
        assigneeId?: string | null;
        dueDate?: string | null;
      }>;
    },
  ): RequirementRow {
    const row: RequirementRow = {
      id: this.nextId('req'),
      kind: input.kind,
      deliveryProjectId,
      name: input.name,
      description: null,
      version: 1,
      archivedAt: null,
      createdAt: ago((10 - this.requirements.length) * 60 * MINUTE),
      items: input.items.map((item, position) =>
        this.requirementItemRow(item, position),
      ),
    };
    this.requirements.push(row);
    return row;
  }

  seedProjectRun(
    deliveryProjectId: string,
    options: {
      verdict?: QaVerdict;
      accepted?: boolean;
      failFirst?: boolean;
    } = {},
  ): ProjectRunRow {
    this.seedingAsQa = true;
    const reply = (() => {
      try {
        return this.startProjectRun(deliveryProjectId, {});
      } finally {
        this.seedingAsQa = false;
      }
    })();
    assert.equal(reply.status, 201, 'the seeded Project run started');
    const run = this.projectRuns.at(-1)!;
    for (const item of run.items) {
      Object.assign(item, {
        status: 'passed',
        verifiedBy: { id: PEOPLE.qa.id, login: PEOPLE.qa.login },
        verifiedAt: ago(30 * MINUTE),
      });
    }
    if (options.verdict) {
      run.status = 'signed_off';
      run.signoff = {
        id: this.nextId('signoff'),
        verdict: options.verdict,
        summary: 'Good job',
        conditions: null,
        signedBy: { id: PEOPLE.qa.id, login: PEOPLE.qa.login },
        signedAt: ago(20 * MINUTE),
      };
    }
    if (options.failFirst) {
      const [first] = run.items;
      Object.assign(first, {
        status: 'failed',
        notes: 'The saved card is not offered at checkout.',
        defectSeverity: 'major',
        rowVersion: first.rowVersion + 1,
      });
      const source = this.requirements
        .flatMap((row) => row.items)
        .find((entry) => entry.id === first.sourceItemId);
      if (source)
        Object.assign(source, {
          progress: 'in_progress',
          rowVersion: source.rowVersion + 1,
        });
    }
    if (options.accepted)
      for (const item of run.items)
        item.poAcceptance = {
          status: 'passed',
          acceptedBy: { id: PEOPLE.lead.id, login: PEOPLE.lead.login },
          acceptedAt: ago(10 * MINUTE),
        };
    return run;
  }

  private requirementItemRow(
    item: {
      title: string;
      acceptanceCriteria?: string | null;
      verificationType?: ChecklistVerificationType;
      testIdentifier?: string | null;
      progress?: RequirementProgress;
      dueDate?: string | null;
      priority?: BoardCard['priority'];
      assigneeId?: string | null;
    },
    position: number,
  ): RequirementItemRow {
    const id = this.nextId('req-item');
    const assignee =
      Object.values(PEOPLE).find((person) => person.id === item.assigneeId) ??
      null;
    if (assignee) this.boardPlaces.set(id, { assignee });
    return {
      id,
      position,
      title: item.title,
      acceptanceCriteria: item.acceptanceCriteria ?? null,
      verificationType: item.verificationType ?? 'manual',
      testIdentifier: item.testIdentifier ?? null,
      progress: item.progress ?? 'todo',
      progressBy: null,
      progressAt: null,
      rowVersion: 1,
      testCategories: [],
      dueDate: item.dueDate ?? null,
      priority: item.priority ?? null,
    };
  }

  private absent(): ApiReply {
    return {
      status: 404,
      body: { statusCode: 404, message: 'Cannot GET', error: 'Not Found' },
      expected: true,
    };
  }

  private coded(status: number, code: string, message: string): HttpError {
    return new HttpError(status, {
      statusCode: status,
      code,
      message,
      error: REASONS[status],
    });
  }

  private requireRequirement(id: string): RequirementRow {
    const row = this.requirements.find((entry) => entry.id === id);
    if (!row) throw nestError(404, 'Requirement not found');
    return row;
  }

  private canManageRequirements(): boolean {
    return this.role === 'lead' || this.role === 'admin';
  }

  private canMoveProgress(): boolean {
    return (
      this.role === 'member' || this.role === 'lead' || this.role === 'admin'
    );
  }

  private seedingAsQa = false;

  private canVerify(): boolean {
    return (
      this.seedingAsQa ||
      this.role === 'qa' ||
      this.role === 'lead' ||
      this.role === 'admin'
    );
  }

  private canWriteTestCases(): boolean {
    return this.role === 'qa' || this.role === 'admin';
  }

  private mayAccept(run: ProjectRunRow): boolean {
    return (
      this.canManageRequirements() &&
      run.status === 'signed_off' &&
      (run.signoff?.verdict === 'APPROVED' ||
        run.signoff?.verdict === 'CONDITIONAL')
    );
  }

  private requirementItemWire(row: RequirementItemRow): RequirementItemWire {
    return { ...row, canSetProgress: this.canMoveProgress() };
  }

  private requirementWire(row: RequirementRow): RequirementWire {
    const items = [...row.items]
      .sort((a, b) => a.position - b.position)
      .map((item) => this.requirementItemWire(item));
    const counts = { todo: 0, in_progress: 0, done: 0 };
    for (const item of items) counts[item.progress] += 1;
    return {
      id: row.id,
      kind: row.kind,
      deliveryProjectId: row.deliveryProjectId,
      workspaceId: WORKSPACE.id,
      name: row.name,
      description: row.description,
      version: row.version,
      archivedAt: row.archivedAt,
      createdBy: PEOPLE.lead.id,
      createdAt: row.createdAt,
      updatedAt: row.createdAt,
      legacyChecklistId: null,
      items,
      progressCounts: counts,
    };
  }

  private liveRequirements(deliveryProjectId: string): RequirementRow[] {
    return this.requirements
      .filter(
        (row) =>
          row.deliveryProjectId === deliveryProjectId &&
          row.archivedAt === null,
      )
      .sort((a, b) =>
        a.kind === b.kind
          ? a.createdAt.localeCompare(b.createdAt)
          : a.kind === 'functional'
            ? -1
            : 1,
      );
  }

  private projectRequirements(deliveryProjectId: string): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const folder = this.requireFolder(deliveryProjectId);
    const body: ProjectRequirementsResponseWire = {
      deliveryProject: {
        id: folder.id,
        name: folder.name,
        groupId: WORKSPACE.id,
      },
      requirements: this.liveRequirements(folder.id).map((row) =>
        this.requirementWire(row),
      ),
      permissions: {
        canManage: this.canManageRequirements(),
        canSetProgress: this.canMoveProgress(),
        canManageTestCases: this.canWriteTestCases(),
      },
    };
    return { body };
  }

  private createRequirement(
    deliveryProjectId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    this.requireFolder(deliveryProjectId);
    if (!this.canManageRequirements())
      throw this.coded(
        403,
        'REQUIREMENT_MANAGE_FORBIDDEN',
        'Only leads and admins manage requirements',
      );
    const kind =
      body.kind === 'functional' || body.kind === 'system' ? body.kind : null;
    if (!kind)
      throw this.coded(
        400,
        'REQUIREMENT_KIND_INVALID',
        'kind must be functional or system',
      );
    const name = String(body.name ?? '').trim();
    if (
      this.liveRequirements(deliveryProjectId).some(
        (row) =>
          row.kind === kind && row.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw this.coded(
        409,
        'REQUIREMENT_NAME_TAKEN',
        'A requirement with that name exists',
      );
    }
    const items = Array.isArray(body.items)
      ? (body.items as Array<{ title: string; acceptanceCriteria?: string }>)
      : [];
    const row = this.seedRequirement(deliveryProjectId, { kind, name, items });
    row.description =
      typeof body.description === 'string' ? body.description : null;
    row.createdAt = new Date().toISOString();
    return { status: 201, body: this.requirementWire(row) };
  }

  private createRequirementBatch(
    deliveryProjectId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    this.requireFolder(deliveryProjectId);
    if (!this.canManageRequirements())
      throw this.coded(
        403,
        'REQUIREMENT_MANAGE_FORBIDDEN',
        'Only leads and admins manage requirements',
      );
    const kind =
      body.kind === 'functional' || body.kind === 'system' ? body.kind : null;
    const entries = Array.isArray(body.requirements)
      ? (body.requirements as Array<Record<string, unknown>>)
      : [];
    const names = entries.map((entry) => String(entry?.name ?? '').trim());
    if (
      !kind ||
      entries.length < 1 ||
      entries.length > 20 ||
      names.some((name) => !name)
    ) {
      throw this.coded(
        400,
        'REQUIREMENT_BATCH_INVALID',
        'A batch is 1 to 20 named requirements of one kind',
      );
    }
    const lower = names.map((name) => name.toLowerCase());
    const duplicate = lower.findIndex(
      (name, index) => lower.indexOf(name) !== index,
    );
    if (duplicate >= 0) {
      throw new HttpError(400, {
        statusCode: 400,
        code: 'REQUIREMENT_BATCH_DUPLICATE_NAME',
        message: 'Two requirements share a name',
        index: duplicate,
        error: REASONS[400],
      });
    }
    const taken = lower.findIndex((name) =>
      this.liveRequirements(deliveryProjectId).some(
        (row) => row.kind === kind && row.name.toLowerCase() === name,
      ),
    );
    if (taken >= 0) {
      throw new HttpError(409, {
        statusCode: 409,
        code: 'REQUIREMENT_NAME_TAKEN',
        message: 'A requirement with that name exists',
        index: taken,
        error: REASONS[409],
      });
    }
    const created = entries.map((entry, index) => {
      const items = Array.isArray(entry.items)
        ? (entry.items as Array<{ title: string; acceptanceCriteria?: string }>)
        : [];
      const row = this.seedRequirement(deliveryProjectId, {
        kind,
        name: names[index],
        items,
      });
      row.description =
        typeof entry.description === 'string' ? entry.description : null;
      row.createdAt = new Date(Date.now() + index).toISOString();
      return this.requirementWire(row);
    });
    return { status: 201, body: { requirements: created } };
  }

  private featureCount(deliveryProjectId: string): number {
    return this.liveRequirements(deliveryProjectId).filter(
      (row) => row.kind === 'functional',
    ).length;
  }

  private addRequirementItem(
    requirementId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const row = this.requireRequirement(requirementId);
    if (!this.canManageRequirements())
      throw this.coded(
        403,
        'REQUIREMENT_MANAGE_FORBIDDEN',
        'Only leads and admins manage requirements',
      );
    const item = this.requirementItemRow(
      body as { title: string },
      row.items.length,
    );
    row.items.push(item);
    return { status: 201, body: this.requirementItemWire(item) };
  }

  private deleteRequirementItem(requirementId: string, itemId: string) {
    if (!this.canManageRequirements())
      throw this.coded(403, 'REQUIREMENT_MANAGE_FORBIDDEN', 'Not allowed');
    const row = this.requireRequirement(requirementId);
    row.items = row.items.filter((entry) => entry.id !== itemId);
    return { body: {} };
  }

  private setProgress(
    requirementId: string,
    itemId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const item = this.requireRequirement(requirementId).items.find(
      (entry) => entry.id === itemId,
    );
    if (!item) throw nestError(404, 'Requirement item not found');
    if (!this.canMoveProgress())
      throw this.coded(403, 'PROGRESS_FORBIDDEN', 'QA cannot set Progress');
    if (body.expectedRowVersion !== item.rowVersion)
      throw this.coded(409, 'REQUIREMENT_ITEM_STALE', 'The item changed');
    const progress = body.progress as RequirementProgress;
    Object.assign(item, {
      progress,
      progressBy: this.actor,
      progressAt: new Date().toISOString(),
      rowVersion: item.rowVersion + 1,
    });
    return {
      body: {
        item: this.requirementItemWire(item),
        readyForQaNotified: progress === 'done',
      },
    };
  }

  readonly storyImages = new Map<string, string[]>();

  private storyImageWire(id: string): StoryImage {
    return {
      id,
      contentType: 'image/webp',
      byteSize: 48_000,
      width: 1440,
      height: 900,
      createdByLogin: PEOPLE.lead.login,
      createdAt: ago(5 * MINUTE),
      url: `http://localhost:4173/api/v1/story-image/${id}`,
      urlExpiresAt: ago(-5 * MINUTE),
    };
  }

  readonly storyComments = new Map<string, StoryComment[]>();

  addStoryComment(
    itemId: string,
    login: string,
    body: string,
    pictures = 0,
    minutesAgo = 0,
  ): StoryComment {
    const comment: StoryComment = {
      id: this.nextId('comment'),
      body,
      createdByLogin: login,
      createdAt: ago(minutesAgo * MINUTE),
      canDelete:
        this.canManageRequirements() || login === PEOPLE[this.role].login,
      images: Array.from({ length: pictures }, () =>
        this.storyImageWire(this.nextId('image')),
      ),
    };
    this.storyComments.set(itemId, [
      ...(this.storyComments.get(itemId) ?? []),
      comment,
    ]);
    return comment;
  }

  seedStoryImages(itemId: string, count: number) {
    this.storyImages.set(
      itemId,
      Array.from({ length: count }, () => this.nextId('image')),
    );
  }

  private importStories(
    folderId: string,
    rows: Array<{ feature: string; title: string }>,
  ): ApiReply {
    let newFeatures = 0;
    for (const { feature, ...story } of rows) {
      const known = this.liveRequirements(folderId).find(
        ({ name }) => name.toLowerCase() === feature.toLowerCase(),
      );
      if (!known) newFeatures += 1;
      const row =
        known ??
        this.seedRequirement(folderId, {
          kind: 'functional',
          name: feature,
          items: [],
        });
      row.items.push(this.requirementItemRow(story, row.items.length));
    }
    return {
      status: 201,
      body: { added: rows.length, skipped: 0, newFeatures },
    };
  }

  private boardCard(row: RequirementRow, item: RequirementItemRow): BoardCard {
    const result = this.projectRuns
      .filter((run) => run.deliveryProjectId === row.deliveryProjectId)
      .at(-1)
      ?.items.find((entry) => entry.sourceItemId === item.id);
    const passed = item.progress === 'done' && result?.status === 'passed';
    const waiting: BoardStage =
      item.progress === 'done' ? 'in_qa' : item.progress;
    const stage: BoardStage = passed ? 'done' : waiting;
    const place = this.boardPlaces.get(item.id);
    const columns = this.boardColumns.filter((entry) => entry.stage === stage);
    const column =
      columns.find((entry) => entry.id === place?.columnId) ?? columns[0];
    return {
      id: item.id,
      requirementId: row.id,
      featureName: row.name,
      title: item.title,
      acceptanceCriteria: item.acceptanceCriteria,
      columnId: column.id,
      moveStages:
        this.canMoveProgress() && !passed
          ? ['todo', 'in_progress', 'in_qa']
          : [],
      qaResult: passed
        ? 'passed'
        : result?.status === 'failed'
          ? 'failed'
          : null,
      assignee: place?.assignee
        ? {
            ...place.assignee,
            name: this.nameOf(personById(place.assignee.id)),
          }
        : null,
      dueDate: item.dueDate,
      priority: item.priority,
      imageCount: this.storyImages.get(item.id)?.length ?? 0,
      commentCount: this.storyComments.get(item.id)?.length ?? 0,
      testCaseCount: item.testCategories.flatMap(({ testCases }) => testCases)
        .length,
      rowVersion: item.rowVersion,
    };
  }

  private projectBoard(folderId: string): ProjectBoard {
    const rows = this.liveRequirements(folderId);
    return {
      iteration: this.folderIteration(this.requireFolder(folderId)),
      viewerId: this.actor.id,
      columns: this.boardColumns,
      cards: rows.flatMap((row) =>
        row.items.map((item) => this.boardCard(row, item)),
      ),
      features: rows.map(({ id, name }) => ({ id, name })),
      people: Object.values(PEOPLE).map((person) => ({
        id: person.id,
        login: person.login,
        name: this.nameOf(person),
      })),
      permissions: {
        canManage: this.canManageRequirements(),
        canAssign: true,
      },
    };
  }

  private updateStory(
    requirementId: string,
    itemId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const row = this.requireRequirement(requirementId);
    const item = row.items.find(({ id }) => id === itemId);
    if (!item) throw nestError(404, 'Requirement item not found');
    const column = this.boardColumns.find(({ id }) => id === body.columnId);
    if (column) {
      if (!canDrop(this.boardCard(row, item), column))
        throw this.coded(403, 'BOARD_MOVE_FORBIDDEN', 'Not allowed');
      this.setProgress(requirementId, itemId, {
        progress: column.stage === 'in_qa' ? 'done' : column.stage,
        expectedRowVersion: body.expectedRowVersion,
      });
    } else if (body.progress) {
      this.setProgress(requirementId, itemId, body);
    }
    this.boardPlaces.set(itemId, {
      ...this.boardPlaces.get(itemId),
      ...(column ? { columnId: column.id } : {}),
      ...('assigneeId' in body
        ? {
            assignee:
              Object.values(PEOPLE).find(({ id }) => id === body.assigneeId) ??
              null,
          }
        : {}),
    });
    return { body: this.requirementItemWire(item) };
  }

  private saveBoardColumns(
    folderId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (!this.canManageRequirements())
      throw this.coded(403, 'BOARD_COLUMNS_FORBIDDEN', 'Not allowed');
    this.boardColumns = (body.columns as BoardColumn[]).map((column) => ({
      ...column,
      id: column.id ?? this.nextId('column'),
    }));
    return { body: this.projectBoard(folderId) };
  }

  private requirementsOverview(): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    return {
      body: {
        groups: this.folders
          .filter((folder) => !folder.archived)
          .map((folder) => ({
            deliveryProject: { id: folder.id, name: folder.name },
            requirements: this.liveRequirements(folder.id).map((row) => ({
              id: row.id,
              kind: row.kind,
              name: row.name,
              itemCount: 0,
              progressCounts: { todo: 0, in_progress: 0, done: 0 },
              verification: null,
              latestRunStatus: null,
              archivedAt: null,
            })),
            latestRun: null,
            counts: {
              readyForQa: 0,
              openDefects: { blocker: 0, major: 0, minor: 0, unrated: 0 },
              members: { developer: 1, qa: 1 },
            },
            promotion: null,
            iteration: null,
            viewerMembership: this.role === 'member' ? 'developer' : null,
          })),
        unassigned: [],
        permissions: { canManage: this.canManageRequirements() },
      },
    };
  }

  private folderHeads(
    folder: FolderRow,
  ): Array<{ projectId: string; repoFullName: string; sha: string }> {
    return folder.repositories
      .filter((repo) => !repo.archived && repo.projectId)
      .map((repo) => ({
        projectId: repo.projectId as string,
        repoFullName: repo.repoFullName ?? repo.name,
        sha: UAT_SHA,
      }));
  }

  private projectRunWire(run: ProjectRunRow): ProjectQaRunWire {
    const folder = this.requireFolder(run.deliveryProjectId);
    const now = this.folderHeads(folder);
    const repositories: HeadStatusWire[] = now.map((head) => {
      const captured =
        run.heads.find((entry) => entry.projectId === head.projectId) ?? null;
      return {
        projectId: head.projectId,
        repoFullName: head.repoFullName,
        runSha: captured?.sha ?? null,
        currentSha: head.sha,
        moved: captured?.sha !== head.sha,
      };
    });
    const items = run.items.map((item) => this.projectRunItemWire(run, item));
    return {
      id: run.id,
      scope: 'project',
      deliveryProjectId: run.deliveryProjectId,
      deliveryProjectName: folder.name,
      iteration: null,
      branch: 'uat',
      status: run.status,
      createdBy: run.createdBy,
      createdAt: run.createdAt,
      updatedAt: run.signoff?.signedAt ?? run.createdAt,
      summary: runSummary(items),
      signoff: run.signoff,
      repositories,
      stale: repositories.some((head) => head.moved),
      requirementsChanged: false,
      items,
      permissions: {
        canSetVerification: run.status === 'open' && this.canVerify(),
        canSignOff: run.status === 'open' && this.canVerify(),
        canReopen: run.status !== 'open' && this.canManageRequirements(),
        canDispatch: run.status === 'open' && this.canVerify(),
        canManageTestCases: run.status === 'open' && this.canWriteTestCases(),
        canRecordTestCases: run.status === 'open' && this.canWriteTestCases(),
        canAccept: this.mayAccept(run),
      },
      attachments: { enabled: false, canAdd: false },
      automation: this.automation,
      automationByRepository: [],
    };
  }

  private projectRunItemWire(
    run: ProjectRunRow,
    item: ProjectRunItemRow,
  ): ProjectQaRunWire['items'][number] {
    const source =
      this.requirements
        .flatMap((row) => row.items)
        .find((entry) => entry.id === item.sourceItemId) ?? null;
    const { testCaseResults: _results, ...fields } = item;
    return {
      ...fields,
      runId: run.id,
      progress: source?.progress ?? null,
      canUpdate: this.canVerify(),
      previous: null,
      automated: null,
      attachmentCount: 0,
      testCategories: this.runTestCategories(item, source),
    };
  }

  private requireProjectRun(runId: string): ProjectRunRow {
    const run = this.projectRuns.find((entry) => entry.id === runId);
    if (!run) throw nestError(404, 'QA run not found');
    return run;
  }

  private currentProjectRun(deliveryProjectId: string): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const folder = this.requireFolder(deliveryProjectId);
    const run =
      this.projectRuns
        .filter((entry) => entry.deliveryProjectId === folder.id)
        .at(-1) ?? null;
    const heads = this.folderHeads(folder).map((head) => ({
      projectId: head.projectId,
      repoFullName: head.repoFullName,
      runSha: run ? head.sha : null,
      currentSha: head.sha,
      moved: false,
    }));
    return {
      body: { run: run ? this.projectRunWire(run) : null, heads, stale: false },
    };
  }

  private startProjectRun(
    deliveryProjectId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const folder = this.requireFolder(deliveryProjectId);
    assert.deepEqual(
      body,
      {},
      'a Project run is started with no body: the server reads the heads',
    );
    if (!this.canVerify()) throw nestError(403, 'Insufficient role');
    const requirements = this.liveRequirements(folder.id);
    if (requirements.length === 0)
      throw this.coded(
        409,
        'QA_NO_REQUIREMENTS',
        'This Project has no requirements',
      );
    let position = 0;
    const run: ProjectRunRow = {
      id: this.nextId('prun'),
      deliveryProjectId: folder.id,
      status: 'open',
      createdBy: this.actor,
      createdAt: new Date().toISOString(),
      heads: this.folderHeads(folder),
      signoff: null,
      items: requirements.flatMap((row) =>
        [...row.items]
          .sort((a, b) => a.position - b.position)
          .map((item) => ({
            id: this.nextId('prun-item'),
            position: position++,
            sourceItemId: item.id,
            requirementId: row.id,
            requirementName: row.name,
            requirementKind: row.kind,
            title: item.title,
            description: null,
            acceptanceCriteria: item.acceptanceCriteria,
            targetPersona: 'all' as const,
            verificationType: item.verificationType,
            testIdentifier: item.testIdentifier,
            status: 'pending' as QaRunItemStatus,
            notes: null,
            defectSeverity: null,
            reproductionSteps: null,
            fixRequest: null,
            verifiedBy: null,
            verifiedAt: null,
            rowVersion: 1,
            testCaseResults: {},
            poAcceptance: {
              status: 'pending' as const,
              acceptedBy: null,
              acceptedAt: null,
            },
          })),
      ),
    };
    this.projectRuns.push(run);
    return {
      status: 201,
      body: { created: true, run: this.projectRunWire(run) },
    };
  }

  private sourceOf(item: ProjectRunItemRow): RequirementItemRow | null {
    return (
      this.requirements
        .flatMap((row) => row.items)
        .find((entry) => entry.id === item.sourceItemId) ?? null
    );
  }

  private runTestCategories(
    item: ProjectRunItemRow,
    source: RequirementItemRow | null,
  ): RunTestCategory[] {
    return (source?.testCategories ?? []).map((category) => ({
      id: category.id,
      name: category.name,
      rowVersion: category.rowVersion,
      testCases: category.testCases.map((testCase) => {
        const result = item.testCaseResults[testCase.id];
        return {
          id: `run-${item.id}-${testCase.id}`,
          sourceTestCaseId: testCase.id,
          position: testCase.position,
          title: testCase.title,
          expectedResult: testCase.expectedResult,
          status: result?.status ?? 'pending',
          notes: result?.notes ?? null,
          verifiedBy: result?.verifiedBy ?? null,
          verifiedAt: result?.verifiedAt ?? null,
          rowVersion: result?.rowVersion ?? 1,
          definitionRowVersion: testCase.rowVersion,
        };
      }),
    }));
  }

  private openTestCases(
    item: ProjectRunItemRow,
    source: RequirementItemRow | null,
  ): number {
    return this.runTestCategories(item, source)
      .flatMap((category) => category.testCases)
      .filter(
        (testCase) =>
          testCase.status !== 'passed' && testCase.status !== 'not_applicable',
      ).length;
  }

  private requireStory(
    requirementId: string,
    itemId: string,
  ): { row: RequirementRow; item: RequirementItemRow } {
    const row = this.requirements.find((entry) => entry.id === requirementId);
    const item = row?.items.find((entry) => entry.id === itemId);
    if (!row || !item) throw nestError(404, 'Requirement item not found');
    if (!this.canWriteTestCases())
      throw this.coded(
        403,
        'TEST_CASE_MANAGE_FORBIDDEN',
        'Only the QA Team or an admin may write test cases.',
      );
    if (row.kind !== 'functional')
      throw this.coded(
        409,
        'TEST_CASES_STORY_ONLY',
        'Test cases belong to the User stories of a Feature.',
      );
    return { row, item };
  }

  private addTestCategory(
    requirementId: string,
    itemId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    const { item } = this.requireStory(requirementId, itemId);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) throw nestError(400, 'A category needs a name.');
    item.testCategories.push({
      id: this.nextId('tcat'),
      position: item.testCategories.length,
      name,
      rowVersion: 1,
      testCases: [],
    });
    return { status: 201, body: { testCategories: item.testCategories } };
  }

  private addTestCase(
    requirementId: string,
    itemId: string,
    categoryId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    const { item } = this.requireStory(requirementId, itemId);
    const category = item.testCategories.find(
      (entry) => entry.id === categoryId,
    );
    if (!category) throw nestError(404, 'Test case category not found');
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) throw nestError(400, 'A test case needs a title.');
    category.testCases.push({
      id: this.nextId('tcase'),
      position: category.testCases.length,
      title,
      expectedResult:
        typeof body.expectedResult === 'string' ? body.expectedResult : null,
      rowVersion: 1,
    });
    return { status: 201, body: { testCategories: item.testCategories } };
  }

  private setTestCaseResult(
    runId: string,
    itemId: string,
    runTestCaseId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    const run = this.requireProjectRun(runId);
    const item = run.items.find((entry) => entry.id === itemId);
    if (!item) throw nestError(404, 'QA run item not found');
    if (run.status !== 'open')
      throw nestError(
        409,
        'This run is signed off. Reopen it to make changes.',
      );
    if (!this.canWriteTestCases())
      throw this.coded(
        403,
        'TEST_CASE_RESULT_FORBIDDEN',
        'Only the QA Team or an admin may record test case results.',
      );
    const testCase = this.runTestCategories(item, this.sourceOf(item))
      .flatMap((category) => category.testCases)
      .find((entry) => entry.id === runTestCaseId);
    if (!testCase?.sourceTestCaseId)
      throw nestError(404, 'Test case not found');
    if (body.expectedRowVersion !== testCase.rowVersion)
      throw this.coded(
        409,
        'QA_TEST_CASE_STALE',
        'This test case has changed; reload and try again.',
      );
    item.testCaseResults[testCase.sourceTestCaseId] = {
      status: (body.status as TestCaseStatus | undefined) ?? testCase.status,
      notes:
        'notes' in body
          ? ((body.notes as string | null) ?? null)
          : testCase.notes,
      verifiedBy: this.actor,
      verifiedAt: new Date().toISOString(),
      rowVersion: (testCase.rowVersion ?? 1) + 1,
    };
    return { body: this.projectRunWire(run) };
  }

  private setVerification(
    runId: string,
    itemId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const run = this.requireProjectRun(runId);
    const item = run.items.find((entry) => entry.id === itemId);
    if (!item) throw nestError(404, 'QA run item not found');
    if (!this.canVerify())
      throw this.coded(
        403,
        'VERIFICATION_FORBIDDEN',
        'Developers cannot set Verification',
      );
    const status = body.status as QaRunItemStatus;
    if (!['pending', 'passed', 'failed'].includes(status))
      throw this.coded(
        400,
        'QA_VERIFICATION_STATUS_INVALID',
        `${String(status)} is not a Verification`,
      );
    if (body.expectedRowVersion !== item.rowVersion)
      throw this.coded(
        409,
        'QA_ITEM_STALE',
        'This item has changed; reload and try again.',
      );
    const source =
      this.requirements
        .flatMap((row) => row.items)
        .find((entry) => entry.id === item.sourceItemId) ?? null;
    const openCases = this.openTestCases(item, source);
    if (status === 'passed' && openCases > 0)
      throw this.coded(
        409,
        'QA_TEST_CASES_OPEN',
        `${String(openCases)} test case${openCases === 1 ? ' is' : 's are'} still pending, failed or blocked. Pass them (or mark them not applicable) before passing the story.`,
      );
    if (status === 'passed' && source?.progress !== 'done') {
      throw this.coded(
        409,
        'QA_PROGRESS_NOT_DONE',
        'A developer marks this Done before QA can pass it.',
      );
    }
    const severity =
      'defectSeverity' in body
        ? (body.defectSeverity as QaDefectSeverity | null)
        : item.defectSeverity;
    if (status === 'failed' && !severity) {
      throw nestError(
        400,
        'A defect severity is required to mark this item failed.',
      );
    }
    Object.assign(item, {
      status,
      notes: 'notes' in body ? (body.notes as string | null) : item.notes,
      defectSeverity: severity,
      reproductionSteps:
        'reproductionSteps' in body
          ? (body.reproductionSteps as string | null)
          : item.reproductionSteps,
      verifiedBy: this.actor,
      verifiedAt: new Date().toISOString(),
      rowVersion: item.rowVersion + 1,
    });
    if (status === 'failed' && source)
      Object.assign(source, {
        progress: 'in_progress',
        rowVersion: source.rowVersion + 1,
      });
    return { body: this.projectRunWire(run) };
  }

  private acceptItem(
    runId: string,
    itemId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const run = this.requireProjectRun(runId);
    const item = run.items.find((entry) => entry.id === itemId);
    if (!item) throw nestError(404, 'QA run item not found');
    if (!this.canManageRequirements())
      throw nestError(
        403,
        'Only a Product owner or an admin may accept a signed-off run.',
      );
    if (run.status !== 'signed_off')
      throw nestError(
        409,
        'QA has not signed this run off yet: the Product owner checks it after QA.',
      );
    if (!this.mayAccept(run))
      throw nestError(
        409,
        'QA signed this run off as Rejected: there is nothing to accept.',
      );
    if (body.expectedRowVersion !== item.rowVersion)
      throw this.coded(
        409,
        'QA_ITEM_STALE',
        'This item has changed; reload and try again.',
      );
    if (body.decision === 'passed') {
      Object.assign(item, {
        poAcceptance: {
          status: 'passed',
          acceptedBy: this.actor,
          acceptedAt: new Date().toISOString(),
        },
        rowVersion: item.rowVersion + 1,
      });
      return { body: this.projectRunWire(run) };
    }
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    if (!notes)
      throw nestError(
        400,
        'Say what is wrong, so the Developers know what to fix.',
      );
    run.status = 'open';
    run.signoff = null;
    Object.assign(item, {
      status: 'failed',
      notes,
      defectSeverity: item.defectSeverity ?? 'major',
      rowVersion: item.rowVersion + 1,
    });
    const source = this.requirements
      .flatMap((row) => row.items)
      .find((entry) => entry.id === item.sourceItemId);
    if (source)
      Object.assign(source, {
        progress: 'in_progress',
        rowVersion: source.rowVersion + 1,
      });
    return { body: this.projectRunWire(run) };
  }

  private signoffProjectRun(
    runId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const run = this.requireProjectRun(runId);
    const verdict = body.verdict as QaVerdict;
    const failed = run.items.filter((item) => item.status === 'failed').length;
    if (failed > 0)
      throw this.coded(
        409,
        'QA_RUN_OPEN_DEFECTS',
        `${String(failed)} item${failed === 1 ? ' is' : 's are'} failed or blocked. Sign off once QA has verified the fix${failed === 1 ? '' : 'es'}.`,
      );
    const openCases = run.items.reduce(
      (sum, item) => sum + this.openTestCases(item, this.sourceOf(item)),
      0,
    );
    if (verdict === 'APPROVED' && openCases > 0)
      throw this.coded(
        409,
        'QA_TEST_CASES_OPEN',
        `${String(openCases)} test case${openCases === 1 ? ' is' : 's are'} still pending, failed or blocked. An APPROVED sign-off needs every test case passed or not applicable.`,
      );
    if (
      verdict === 'APPROVED' &&
      run.items.some((item) => item.status !== 'passed')
    ) {
      throw nestError(
        409,
        'Every item must be passed before the run can be approved',
      );
    }
    run.status = 'signed_off';
    run.signoff = {
      id: this.nextId('signoff'),
      verdict,
      summary: typeof body.summary === 'string' ? body.summary : null,
      conditions: typeof body.conditions === 'string' ? body.conditions : null,
      signedBy: this.actor,
      signedAt: new Date().toISOString(),
    };
    return { body: this.projectRunWire(run) };
  }

  private projectMyItems(deliveryProjectId: string): ApiReply {
    if (this.qaCapability === 'absent') return this.absent();
    const folder = this.requireFolder(deliveryProjectId);
    const run =
      this.projectRuns
        .filter(
          (entry) =>
            entry.deliveryProjectId === folder.id && entry.status === 'open',
        )
        .at(-1) ?? null;
    const buckets: Record<
      'returned' | 'inProgress' | 'todo' | 'readyForQa',
      unknown[]
    > = { returned: [], inProgress: [], todo: [], readyForQa: [] };
    for (const row of this.liveRequirements(folder.id)) {
      for (const item of row.items) {
        const runItem =
          run?.items.find((entry) => entry.sourceItemId === item.id) ?? null;
        const entry = {
          requirement: { id: row.id, name: row.name, kind: row.kind },
          item: this.requirementItemWire(item),
          runId: runItem && run ? run.id : null,
          runItem:
            runItem && run ? this.projectRunItemWire(run, runItem) : null,
        };
        if (runItem && OPEN_DEFECT_STATUSES.includes(runItem.status))
          buckets.returned.push(entry);
        else if (item.progress === 'in_progress')
          buckets.inProgress.push(entry);
        else if (item.progress === 'todo') buckets.todo.push(entry);
        else if (runItem?.status === 'pending' || !runItem)
          buckets.readyForQa.push(entry);
      }
    }
    return { body: buckets };
  }

  async handle(route: Route) {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    let body: Record<string, unknown> = {};
    try {
      body = (request.postDataJSON() as Record<string, unknown> | null) ?? {};
    } catch {
      body = {};
    }
    const apiRequest: ApiRequest = {
      method: request.method(),
      path,
      query: url.searchParams,
      body,
      raw: request.postDataBuffer()?.toString('latin1') ?? '',
    };
    const reply = this.dispatch(apiRequest);
    const status = reply.status ?? 200;
    this.calls.push({
      method: apiRequest.method,
      path,
      query: url.searchParams,
      body,
      accept: (await request.allHeaders()).accept ?? null,
      status,
      at: Date.now(),
    });
    if (status >= 400) {
      const line = `${status} ${apiRequest.method} ${path}${url.search} ${JSON.stringify(reply.body)}`;
      if (reply.expected) this.expectedErrors.push(line);
      else this.refusals.push(line);
    }
    if (reply.contentType)
      return text(route, status, String(reply.body), reply.contentType);
    return json(route, reply.body, status);
  }

  private dispatch(request: ApiRequest): ApiReply {
    for (const [method, pattern, handler] of this.routes) {
      if (method !== request.method) continue;
      const match = pattern.exec(request.path);
      if (!match) continue;
      try {
        return handler(match, request);
      } catch (error) {
        if (error instanceof HttpError)
          return { status: error.status, body: error.body };
        throw error;
      }
    }
    return {
      status: 404,
      body: `No E2E fixture for ${request.method} ${request.path}`,
      contentType: 'text/plain',
    };
  }

  private buildRoutes(): Array<[string, RegExp, Handler]> {
    const P = '([^/]+)';
    return [
      ['GET', /^\/auth\/me$/, () => ({ body: this.authMe() })],
      [
        'PATCH',
        /^\/auth\/profile$/,
        (_m, req) => {
          this.chosenName = (req.body as { name: string | null }).name;
          return { body: { user: this.authMe().user } };
        },
      ],
      [
        'GET',
        /^\/directory\/names$/,
        () => ({
          body: Object.values(PEOPLE).map((person) => ({
            login: person.login,
            name: this.nameOf(person),
          })),
        }),
      ],
      ['GET', /^\/capabilities$/, () => ({ body: this.capabilities() })],
      [
        'GET',
        new RegExp(`^/projects/${P}/mobile-builds$`),
        (_m, req) => {
          const branch = req.query.get('branch');
          return {
            body: branch
              ? { ...this.mobileBuilds, sourceBranch: branch }
              : this.mobileBuilds,
          };
        },
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/mobile-builds/\\d+/download-link$`),
        () => ({ body: { url: `${PREVIEW_ORIGIN}/storefront.apk` } }),
      ],
      [
        'POST',
        new RegExp(`^/projects/${P}/mobile-builds/setup$`),
        () => {
          this.mobileBuilds = {
            ...MOBILE_NOT_SET_UP,
            setup: 'pull_request_open',
            setupPullRequestNumber: 12,
            branches: [],
          };
          return { body: { pullRequestNumber: 12 } };
        },
      ],
      ['GET', /^\/workspaces\/me$/, () => ({ body: this.workspacesMe() })],
      ['GET', /^\/groups$/, () => ({ body: [this.group()] })],
      [
        'GET',
        new RegExp(`^/groups/${P}/members$`),
        (m) => ({ body: this.groupMembers(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/groups/${P}/activity$`),
        (m) => this.groupActivity(m[1]),
      ],
      [
        'GET',
        /^\/notifications$/,
        () => ({
          body: {
            userId: PEOPLE[this.role].id,
            enabled: true,
            unreadCount: 0,
            items: [],
          } satisfies NotificationsListResponse,
        }),
      ],
      [
        'GET',
        /^\/notifications\/stream$/,
        () => ({ body: ': connected\n\n', contentType: 'text/event-stream' }),
      ],
      [
        'GET',
        /^\/admin\/users$/,
        () => ({
          body: {
            items: (['admin', 'qa'] as const).map((appRole) => ({
              ...adminUser(appRole),
            })),
            total: 2,
            limit: 50,
            offset: 0,
          } satisfies AdminUsersPage,
        }),
      ],
      [
        'GET',
        /^\/admin\/users\/user-qa$/,
        () => ({
          body: {
            ...adminUser('qa'),
            subscription: null,
            projects: [
              {
                id: 'project-1',
                repo_full_name: 'storefront-hq/storefront-web',
                service_name: 'storefront-web',
                status: 'provisioned',
                is_example: false,
                created_at: ago(20 * 24 * 60 * MINUTE),
              },
            ],
            workflows: [],
            recentErrors: [
              {
                id: 'error-1',
                repo_full_name: 'storefront-hq/storefront-web',
                branch: 'uat',
                run_id: '1',
                stage: 'verify',
                status: 'failure',
                friendly_messages: null,
                created_at: ago(90 * MINUTE),
              },
            ],
            recentActivity: [
              {
                id: 'activity-1',
                event_code: 'qa.run.signed_off',
                message: 'Signed off QA run 12',
                created_at: ago(30 * MINUTE),
              },
            ],
          } satisfies AdminUserDetail,
        }),
      ],
      [
        'GET',
        /^\/admin\/admins$/,
        () => ({
          body: [...this.superAdminIds].map((userId) => ({
            userId,
            login: userId,
            displayName: null,
            role: 'super_admin',
            grantedBy: null,
            grantedAt: ago(60 * MINUTE),
          })),
        }),
      ],
      [
        'POST',
        /^\/admin\/users\/([\w-]+)\/role$/,
        (match) => {
          this.superAdminIds.add(match[1]!);
          return { status: 201, body: {} };
        },
      ],
      ['GET', /^\/admin\/feedback$/, () => ({ body: this.feedback })],
      [
        'GET',
        /^\/admin\/instances$/,
        () => ({ body: { items: this.instances } }),
      ],
      [
        'POST',
        /^\/admin\/instances$/,
        (_m, req) => {
          const added = watchedInstance(
            (req.body as Pick<Instance, 'name'>).name,
            { upPercent: null, answeredAt: ago(0) },
          );
          this.instances.push(added);
          return { status: 201, body: added };
        },
      ],
      [
        'PATCH',
        /^\/admin\/feedback\/([\w-]+)$/,
        (match, req) => {
          const item = this.feedback.find(({ id }) => id === match[1])!;
          item.status = (req.body as Pick<FeedbackRecord, 'status'>).status;
          return { body: item };
        },
      ],
      [
        'GET',
        /^\/admin\/notification-switch$/,
        () => ({ body: this.notificationSwitch() }),
      ],
      [
        'GET',
        /^\/admin\/github-organizations$/,
        () => ({
          body: {
            items: this.githubOrganizations,
            installUrl: 'https://github.com/apps/alphaci/installations/new',
          },
        }),
      ],
      [
        'POST',
        /^\/admin\/github-organizations$/,
        (_m, req) => {
          const { login } = req.body as { login: string };
          const added = githubOrganization(login, {
            access: 'selected_repositories',
          });
          this.githubOrganizations.push(added);
          return { status: 201, body: added };
        },
      ],
      [
        'PUT',
        /^\/admin\/notification-switch$/,
        (_m, req) => {
          this.notificationsOn = (req.body as { enabled: boolean }).enabled;
          return { body: this.notificationSwitch() };
        },
      ],
      [
        'GET',
        /^\/deployment-providers$/,
        () => ({
          body: {
            providers: [
              {
                id: 'vercel',
                label: 'Vercel',
                enabled: true,
                supportedSlots: ['frontend'],
                capabilities: HOSTED_PROVIDER_CAPABILITIES,
              },
              {
                id: 'render',
                label: 'Render',
                enabled: true,
                supportedSlots: ['frontend', 'backend'],
                capabilities: HOSTED_PROVIDER_CAPABILITIES,
              },
              {
                id: 'onprem-compose',
                label: 'On-prem',
                enabled: false,
                reason: 'On-prem hosting is not enabled on this server.',
                supportedSlots: ['frontend', 'backend'],
                capabilities: ONPREM_PROVIDER_CAPABILITIES,
              },
            ],
          },
        }),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/iterations/current$`),
        (m) => ({ body: this.currentIteration(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/board$`),
        (m) => ({ body: this.projectBoard(m[1]) }),
      ],
      [
        'PUT',
        new RegExp(`^/delivery-projects/${P}/board/columns$`),
        (m, req) => this.saveBoardColumns(m[1], req.body),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/qa-history$`),
        () => ({ body: { events: [], nextCursor: null } }),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/semantic-coverage$`),
        () => ({ body: { features: [] } }),
      ],
      ['GET', /^\/ci\/runs$/, () => ({ body: { runs: [] } })],
      [
        'GET',
        new RegExp(`^/projects/${P}/deployment-targets$`),
        () => ({ body: [] }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/environments$`),
        () => ({ body: [] }),
      ],
      ['GET', new RegExp(`^/projects/${P}/releases$`), () => ({ body: [] })],
      [
        'GET',
        new RegExp(`^/projects/${P}/workspace/runs$`),
        (m) => ({
          body: {
            repoFullName: this.requireProject(m[1]).repoFullName,
            actionsUrl: `https://github.com/${this.requireProject(m[1]).repoFullName}/actions`,
            runs: this.workspaceRuns,
          },
        }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/workspace/browser-tests$`),
        () => ({
          body: {
            installed: false,
            branch: 'dev',
            missingFiles: ['playwright.config.ts', 'tests/e2e/smoke.spec.ts'],
            presentFiles: [],
            hasLockfile: true,
            playwrightVersion: null,
            frontend: true,
            canAdd: this.role === 'member' || this.role === 'admin',
            reason: null,
            visual: null,
            ownTests: { count: 0, paths: [] },
          },
        }),
      ],
      [
        'GET',
        new RegExp(`^/workspaces/${P}/members$`),
        (m) => ({
          body: (Object.keys(PEOPLE) as AppRole[]).map((role) => ({
            id: `member-${role}`,
            workspaceId: m[1],
            userId: PEOPLE[role].id,
            role: role === 'admin' ? 'admin' : 'member',
            login: PEOPLE[role].login,
            name: PEOPLE[role].name,
            email: PEOPLE[role].email,
            avatarUrl: null,
            createdAt: ago(30 * 24 * 60 * MINUTE),
          })),
        }),
      ],
      [
        'GET',
        /^\/catalog\/project-options$/,
        () => ({ body: this.projectOptions() }),
      ],
      [
        'GET',
        /^\/projects$/,
        (_m, req) => ({
          body: { items: this.projectsFor(req.query.get('workspaceId')) },
        }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/overview$`),
        (m) => ({ body: this.overview(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/drift$`),
        (m) => ({ body: this.drift(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/previews$`),
        (m) => ({
          body: this.hasWebsite
            ? this.previews(m[1])
            : { ...this.previews(m[1]), branches: [] },
        }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/audit$`),
        (m, req) => this.audit(m[1], req.query),
      ],
      [
        'POST',
        new RegExp(`^/projects/${P}/audit/sync$`),
        (m) => this.syncAudit(m[1]),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/commits$`),
        (m, req) => this.commits(m[1], req.query),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/requirements$`),
        (m) => this.projectRequirements(m[1]),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/requirements$`),
        (m, req) => this.createRequirement(m[1], req.body),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/requirements/batch$`),
        (m, req) => this.createRequirementBatch(m[1], req.body),
      ],
      [
        'POST',
        new RegExp(`^/requirements/${P}/items$`),
        (m, req) => this.addRequirementItem(m[1], req.body),
      ],
      [
        'GET',
        new RegExp(`^/requirements/${P}/items/${P}/images$`),
        (m) => ({
          body: {
            items: (this.storyImages.get(m[2]) ?? []).map((id) =>
              this.storyImageWire(id),
            ),
          },
        }),
      ],
      [
        'POST',
        new RegExp(`^/requirements/${P}/items/${P}/images$`),
        (m) => {
          const id = this.nextId('image');
          this.storyImages.set(m[2], [
            ...(this.storyImages.get(m[2]) ?? []),
            id,
          ]);
          return { status: 201, body: this.storyImageWire(id) };
        },
      ],
      [
        'DELETE',
        new RegExp(`^/requirements/${P}/items/${P}/images/${P}$`),
        (m) => {
          this.storyImages.set(
            m[2],
            (this.storyImages.get(m[2]) ?? []).filter((id) => id !== m[3]),
          );
          return { status: 204, body: '', contentType: 'text/plain' };
        },
      ],
      [
        'GET',
        new RegExp(`^/requirements/${P}/items/${P}/comments$`),
        (m) => ({ body: { items: this.storyComments.get(m[2]) ?? [] } }),
      ],
      [
        'POST',
        new RegExp(`^/requirements/${P}/items/${P}/comments$`),
        (m, req) => ({
          status: 201,
          body: this.addStoryComment(
            m[2],
            PEOPLE[this.role].login,
            /name="body"\r\n\r\n([\s\S]*?)\r\n--/.exec(req.raw)?.[1] ?? '',
            req.raw.split('name="images"').length - 1,
          ),
        }),
      ],
      [
        'DELETE',
        new RegExp(`^/requirements/${P}/items/${P}/comments/${P}$`),
        (m) => {
          this.storyComments.set(
            m[2],
            (this.storyComments.get(m[2]) ?? []).filter(
              ({ id }) => id !== m[3],
            ),
          );
          return { status: 204, body: '', contentType: 'text/plain' };
        },
      ],
      [
        'GET',
        new RegExp(`^/story-image/${P}$`),
        () => ({ body: STORY_IMAGE, contentType: 'image/svg+xml' }),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/qa-import-preview$`),
        () => ({ body: { sheets: [IMPORT_SHEET] } }),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/requirements/import$`),
        (m, req) =>
          this.importStories(
            m[1],
            req.body.rows as Array<{ feature: string; title: string }>,
          ),
      ],
      [
        'DELETE',
        new RegExp(`^/requirements/${P}/items/${P}$`),
        (m) => this.deleteRequirementItem(m[1], m[2]),
      ],
      [
        'PATCH',
        new RegExp(`^/requirements/${P}/items/${P}$`),
        (m, req) => this.updateStory(m[1], m[2], req.body),
      ],
      [
        'GET',
        new RegExp(`^/workspaces/${P}/qa-requirements/overview$`),
        () => this.requirementsOverview(),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/qa/my-items$`),
        (m) => this.projectMyItems(m[1]),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/mobile-apps$`),
        () => ({ body: this.mobileApps }),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/qa-runs/current$`),
        (m) => this.currentProjectRun(m[1]),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/qa-runs$`),
        (m, req) => this.startProjectRun(m[1], req.body),
      ],
      [
        'PATCH',
        new RegExp(`^/delivery-projects/${P}/qa-runs/${P}/items/${P}$`),
        (m, req) => this.setVerification(m[2], m[3], req.body),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/qa-runs/${P}/signoff$`),
        (m, req) => this.signoffProjectRun(m[2], req.body),
      ],
      [
        'PATCH',
        new RegExp(
          `^/delivery-projects/${P}/qa-runs/${P}/items/${P}/acceptance$`,
        ),
        (m, req) => this.acceptItem(m[2], m[3], req.body),
      ],
      [
        'PATCH',
        new RegExp(
          `^/delivery-projects/${P}/qa-runs/${P}/items/${P}/test-cases/${P}$`,
        ),
        (m, req) => this.setTestCaseResult(m[2], m[3], m[4], req.body),
      ],
      [
        'POST',
        new RegExp(`^/requirements/${P}/items/${P}/test-categories$`),
        (m, req) => this.addTestCategory(m[1], m[2], req.body),
      ],
      [
        'POST',
        new RegExp(
          `^/requirements/${P}/items/${P}/test-categories/${P}/test-cases$`,
        ),
        (m, req) => this.addTestCase(m[1], m[2], m[3], req.body),
      ],
      [
        'GET',
        new RegExp(`^/workspaces/${P}/qa-checklists$`),
        (m, req) => ({ body: this.listWorkspaceChecklists(m[1], req.query) }),
      ],
      [
        'GET',
        new RegExp(`^/qa-checklists/${P}$`),
        (m) => ({ body: this.requireChecklist(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/qa-checklists$`),
        (m) => ({ body: this.listProjectChecklists(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/groups/${P}/project-folders$`),
        (m) => ({ body: this.projectFolders(m[1]) }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/folder$`),
        (m) => ({ body: this.projectFolder(m[1]) }),
      ],
      [
        'POST',
        new RegExp(`^/groups/${P}/projects$`),
        (m, req) => ({ status: 201, body: this.createFolder(m[1], req.body) }),
      ],
      [
        'POST',
        new RegExp(`^/repositories/${P}/move$`),
        (m, req) => this.moveRepository(m[1], req.body),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}$`),
        (m) => ({ body: this.deliveryProject(this.requireFolder(m[1])) }),
      ],
      [
        'GET',
        new RegExp(`^/delivery-projects/${P}/members$`),
        (m) => this.projectMembers(m[1]),
      ],
      [
        'PUT',
        new RegExp(`^/delivery-projects/${P}/dev-lead$`),
        (m, req) => this.setDevLead(m[1], req.body),
      ],
      [
        'GET',
        /^\/pull-request-reviews\/waiting$/,
        () => ({ body: this.waitingReviews() }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/workspace/pull-requests$`),
        () => ({
          body: {
            repoFullName: 'tone/storefront-web',
            pullsUrl: 'https://github.com/tone/storefront-web/pulls',
            pullRequests: [FEATURE_PR],
          },
        }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/workspace/pull-requests/12$`),
        () => ({ body: this.featurePullRequest() }),
      ],
      [
        'GET',
        new RegExp(`^/projects/${P}/workspace/pull-requests/12/files$`),
        () => ({ body: FEATURE_FILES }),
      ],
      [
        'POST',
        new RegExp(`^/projects/${P}/workspace/pull-requests/12/review$`),
        (_m, req) => this.reviewFeature(req.body),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/archive$`),
        (m, req) => ({ body: this.archiveFolder(m[1], true, req.body) }),
      ],
      [
        'POST',
        new RegExp(`^/delivery-projects/${P}/reopen$`),
        (m) => ({ body: this.archiveFolder(m[1], false) }),
      ],
      [
        'PATCH',
        new RegExp(`^/delivery-projects/${P}$`),
        (m, req) => {
          const folder = this.requireFolder(m[1]);
          folder.name = String(req.body.name);
          return { body: this.deliveryProject(folder) };
        },
      ],
      [
        'PATCH',
        new RegExp(`^/repositories/${P}$`),
        (m, req) =>
          this.changeRepository(m[1], (repo) => {
            repo.name = String(req.body.name);
            repo.repoFullName = `tone/${repo.name}`;
          }),
      ],
      [
        'POST',
        new RegExp(`^/repositories/${P}/(archive|restore)$`),
        (m) =>
          this.changeRepository(m[1], (repo) => {
            repo.archived = m[2] === 'archive';
          }),
      ],
      ['GET', /^\/catalog\/categories$/, () => ({ body: { categories: [] } })],
      ['GET', /^\/catalog\/templates$/, () => ({ body: { templates: [] } })],
      ['GET', /^\/workflows\/history$/, () => ({ body: { items: [] } })],
      ['GET', /^\/usage\/me$/, () => ({ body: { enabled: false, items: [] } })],
      [
        'GET',
        /^\/github\/app\/install-url$/,
        () => ({
          body: {
            installUrl: 'https://github.com/apps/alphaci/installations/new',
            appSlug: 'alphaci',
          },
        }),
      ],
      [
        'GET',
        /^\/github\/installations\/accounts$/,
        () => ({ body: { accounts: [] } }),
      ],
      [
        'GET',
        /^\/github\/installations\/repos$/,
        () => ({ body: { repos: [] } }),
      ],
      ['GET', /^\/provider-connections$/, () => ({ body: [] })],
      [
        'GET',
        new RegExp(`^/projects/${P}/qa/promotion$`),
        (m) => ({ body: this.promotion(m[1]) }),
      ],
      [
        'POST',
        new RegExp(`^/projects/${P}/qa/promotion/merge$`),
        (m) => ({ body: this.mergePromotion(m[1]) }),
      ],
    ];
  }

  private authMe(): AuthMeResponse {
    const person = PEOPLE[this.role];
    return {
      authenticated: true,
      user: {
        id: person.id,
        login: person.login,
        name: this.nameOf(person),
        ...(this.chosenName ? { chosenName: this.chosenName } : {}),
        email: person.email,
        onboardingCompleted: true,
        isInternal: false,
      },
      subscription: {
        plan: 'pro',
        status: 'active',
        provider: 'manual',
        updatedAt: ago(90 * 24 * 60 * MINUTE),
      },
      platformRole: this.superAdmin ? 'super_admin' : null,
      appRole: this.role,
      appRoleSource: 'github_team',
      specialAccess: [],
    };
  }

  private capabilities(): CapabilitiesResponse {
    const qa = this.qaCapability === 'enabled';
    return {
      edition: 'enterprise',
      capabilityKeys: [],
      clientComposition: {
        enabled: false,
        clientId: null,
        displayName: null,
        edition: null,
        disabledCapabilities: [],
      },
      envProvisioning: {
        enabled: true,
        providers: ['render', 'vercel'],
        environments: ['test', 'uat', 'production'],
        modes: ['flowci_managed'],
      },
      managedHostDelivery: { enabled: true },
      releaseGovernance: { enabled: qa },
      projectSyncSnapshots: {
        enabled: true,
        liveGithubEnabled: false,
        liveProvidersEnabled: false,
        mode: 'local_snapshot',
      },
      workflowSettingsPreview: { enabled: true },
      workflowUpdatePr: { enabled: true },
      qaChecklists: { enabled: qa },
      mobileBuilds: { enabled: this.mobileBuilds !== null },
      githubOrganizations: { enabled: this.githubOrganizations.length > 0 },
      instanceOverview: { enabled: this.instances.length > 0 },
      projectTargetManagement: { enabled: true },
      ciRunTracking: {
        enabled: true,
        liveGithubEnabled: false,
        mode: 'local_mock',
      },
      deploymentHistory: {
        enabled: true,
        liveProvidersEnabled: true,
        mode: 'local_mock',
      },
      previewDeployments: { enabled: true, providers: ['vercel'] },
      driftDetection: {
        enabled: true,
        liveProviderChecksEnabled: false,
        mode: 'local_snapshot',
      },
      driftRepair: {
        enabled: true,
        liveRepairEnabled: false,
        mode: 'local_safe',
      },
      usageQuotas: { enabled: true },
      workspaces: { enabled: true },
      auditEvents: { enabled: true },
      notifications: { enabled: true },
      hierarchy: { enabled: true, githubSyncMode: 'stub' },
    };
  }

  private workspacesMe(): WorkspacesMeResponse {
    return {
      enabled: true,
      items: [
        {
          id: WORKSPACE.id,
          name: WORKSPACE.name,
          kind: 'team',
          role:
            this.role === 'lead' || this.role === 'admin' ? 'admin' : 'member',
        },
      ],
    };
  }

  private group(): GroupSummary {
    return {
      id: WORKSPACE.id,
      name: WORKSPACE.name,
      description: 'Storefront checkout and payments.',
      businessUnit: null,
      status: 'active',
      role: this.role === 'lead' || this.role === 'admin' ? 'admin' : 'member',
      memberCount: 3,
      systemCount: 0,
      createdAt: ago(120 * 24 * 60 * MINUTE),
      archivedAt: null,
      archivedBy: null,
    };
  }

  private groupMembers(groupId: string): GroupMember[] {
    if (groupId !== WORKSPACE.id) throw nestError(404, 'Group not found');
    const roster: Array<[AppRole, GroupMember['role']]> = [
      ['lead', 'admin'],
      ['qa', 'member'],
      ['member', 'member'],
    ];
    return roster.map(([appRole, role]) => {
      const person = PEOPLE[appRole];
      return {
        id: `gm-${person.id}`,
        groupId,
        userId: person.id,
        role,
        appRole,
        memberStatus: 'active',
        login: person.login,
        name: person.name,
        email: person.email,
        avatarUrl: null,
        invitedBy: null,
        invitedAt: null,
        removedAt: null,
        removedBy: null,
        removalReason: null,
        createdAt: ago(100 * 24 * 60 * MINUTE),
      };
    });
  }

  private projectOptions(): ProjectOptionsResponse {
    const options = {
      lint: true,
      unit: true,
      build: true,
      coverage: true,
      security: true,
      docker: false,
    };
    return {
      repoShapes: [
        {
          id: 'single-app',
          label: 'Single App',
          enabled: true,
          description: 'One repository contains one app or service.',
        },
      ],
      projectTypes: [
        {
          id: 'nextjs-app',
          label: 'Next.js App',
          kind: 'frontend',
          runtime: 'node',
          language: 'typescript',
          framework: 'nextjs',
          starterPath: 'starter-templates/nextjs-app',
          repoShapes: ['single-app'],
          defaultRecipe: 'frontend-standard-ci',
          allowedRecipes: ['frontend-standard-ci'],
          defaultOptions: options,
        },
      ],
      recipes: [
        {
          id: 'frontend-standard-ci',
          label: 'Frontend Standard CI',
          description: 'Validate and build frontend apps.',
          supportedProjectTypes: ['nextjs-app'],
          templateByProjectType: { 'nextjs-app': 'fe-nextjs' },
          mandatoryJobs: ['validate-access'],
          supportedOptions: options,
          optionJobs: {
            lint: 'lint',
            unit: 'unit-tests',
            build: 'build',
            coverage: 'unit-tests',
            security: 'security',
          },
        },
      ],
      nodeVersions: [{ value: '24', label: 'Node.js 24' }],
      enforcedOrg: 'tone',
    } as unknown as ProjectOptionsResponse;
  }

  private projectsFor(workspaceId: string | null): ProvisionedProject[] {
    return PROJECTS.filter(
      (project) => !workspaceId || project.workspaceId === workspaceId,
    ).map((project) =>
      project.id === this.stalePipelineId
        ? { ...project, healthProblems: ['ci_api_url_stale'] }
        : project,
    );
  }

  private drift(projectId: string) {
    const finding = {
      id: 'finding-1',
      projectId,
      targetId: null,
      source: 'github_live',
      severity: 'error',
      code: 'ci_api_url_stale',
      message:
        'CI workflows still point at https://old.alphaci.test instead of https://api.alphaci.test.',
      details: {
        baseBranch: 'dev',
        files: [
          { branch: 'dev', path: '.github/workflows/00-alphaci-access.yml' },
        ],
      },
      status: 'active',
      detectedAt: ago(60 * MINUTE),
      resolvedAt: null,
    };
    return {
      enabled: this.stalePipelineId !== null,
      mode: 'local_snapshot',
      findings: projectId === this.stalePipelineId ? [finding] : [],
    };
  }

  private requireProject(projectId: string): TeamProject {
    const project = PROJECTS.find((entry) => entry.id === projectId);
    if (!project) throw nestError(404, 'Project not found');
    return project;
  }

  private overview(projectId: string): ProjectOverviewResponse {
    const project = this.requireProject(projectId);
    return {
      project: {
        ...project,
        createdAt: ago(60 * 24 * 60 * MINUTE),
        updatedAt: ago(24 * 60 * MINUTE),
      },
      workflow: {
        path: project.workflowPath,
        files: project.workflowFiles,
        stageCount: project.workflowFiles.length,
        history: [],
      },
      deploymentTargets: { items: [], count: 0 },
      environment: { items: [], count: 0, failedCount: 0 },
      ciAuth: {
        status: 'active',
        tokenPresent: true,
        tokenPrefix: 'aci_live',
        createdAt: ago(60 * 24 * 60 * MINUTE),
        updatedAt: ago(60 * 24 * 60 * MINUTE),
        revokedAt: null,
      },
      health: { summary: 'ok', checks: [] },
      syncSnapshot: { enabled: false, mode: 'local_snapshot', latest: null },
      capabilities: {
        envProvisioning: true,
        workflowSettings: false,
        syncSnapshots: false,
        ciRunTracking: false,
        deploymentHistory: false,
        driftDetection: false,
      },
      hierarchyRepositoryId:
        this.folders
          .flatMap((folder) => folder.repositories)
          .find((repo) => repo.projectId === projectId)?.id ?? null,
      repositoryArchived: false,
    };
  }

  private audit(projectId: string, query: URLSearchParams): ApiReply {
    this.requireProject(projectId);
    const limitText = query.get('limit');
    const limit = limitText === null ? 50 : Number(limitText);
    if (!Number.isInteger(limit) || limit < 1)
      throw nestError(400, 'limit must be a positive integer');
    const before = query.get('before');
    const all: ProjectAuditEventsResponse['items'] = [
      {
        id: 'audit-3',
        eventCode: 'qa.requirement.created',
        message: 'Added Feature Checkout.',
        actorUserId: PEOPLE.lead.id,
        actorLogin: PEOPLE.lead.login,
        metadata: {},
        createdAt: '2026-10-01T09:00:00.000000+00:00',
        scope: 'project',
      },
      {
        id: 'audit-2',
        eventCode: 'pull_request_merged',
        message: 'Merged pull request #12 into dev.',
        actorUserId: PEOPLE.member.id,
        actorLogin: PEOPLE.member.login,
        metadata: {},
        createdAt: '2026-09-30T09:00:00.123456+00:00',
        scope: 'repository',
      },
      {
        id: 'audit-1',
        eventCode: 'project_created',
        message: 'Repository created',
        actorUserId: null,
        actorLogin: null,
        metadata: { backfilledFromOutbox: true },
        createdAt: '2026-09-29T09:00:00.000000+00:00',
        scope: 'repository',
      },
    ];
    const older = before ? all.filter((item) => item.createdAt < before) : all;
    const page = older.slice(0, Math.min(limit, 2));
    const next =
      older.length > page.length ? page[page.length - 1].createdAt : null;
    const githubSync = this.auditSyncedAt
      ? { status: 'ok' as const, syncedAt: this.auditSyncedAt }
      : { status: 'failed' as const, syncedAt: null };
    return {
      body: {
        enabled: true,
        items: page,
        next,
        githubSync,
      } satisfies ProjectAuditEventsResponse,
    };
  }

  private auditSyncedAt: string | null = null;

  private syncAudit(projectId: string): ApiReply {
    this.requireProject(projectId);
    this.auditSyncedAt = new Date().toISOString();
    return { body: { synced: 0 } };
  }

  private commits(projectId: string, query: URLSearchParams): ApiReply {
    this.requireProject(projectId);
    const limitText = query.get('limit');
    const limit = limitText === null ? 30 : Number(limitText);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
      throw nestError(400, 'limit must be between 1 and 100');
    const branch = query.get('branch') ?? 'dev';
    const all: ProjectCommitsResponse['items'] = [
      {
        sha: 'c0ffee1000000000000000000000000000000001',
        shortSha: 'c0ffee1',
        message: 'Hotfix copy on the banner',
        authorLogin: PEOPLE.member.login,
        authorName: 'Member',
        authoredAt: '2026-10-01T09:00:00Z',
        url: 'https://github.com/org/repo/commit/c0ffee1',
        pullRequestNumber: null,
      },
      {
        sha: 'c0ffee2000000000000000000000000000000002',
        shortSha: 'c0ffee2',
        message: 'Add checkout (#12)\n\nBody.',
        authorLogin: PEOPLE.member.login,
        authorName: 'Member',
        authoredAt: '2026-09-30T09:00:00Z',
        url: 'https://github.com/org/repo/commit/c0ffee2',
        pullRequestNumber: 12,
      },
      {
        sha: 'c0ffee3000000000000000000000000000000003',
        shortSha: 'c0ffee3',
        message: 'chore: add the ALPHACI workflow',
        authorLogin: 'alphaci-enterprise[bot]',
        authorName: 'alphaci-enterprise[bot]',
        authoredAt: '2026-09-29T09:00:00Z',
        url: 'https://github.com/org/repo/commit/c0ffee3',
        pullRequestNumber: null,
      },
      {
        sha: 'c0ffee4000000000000000000000000000000004',
        shortSha: 'c0ffee4',
        message: 'chore: install ALPHACI configuration',
        authorLogin: 'alphaci-enterprise[bot]',
        authorName: 'alphaci-enterprise[bot]',
        authoredAt: '2026-09-29T08:55:00Z',
        url: 'https://github.com/org/repo/commit/c0ffee4',
        pullRequestNumber: null,
      },
    ];
    const before = query.get('before');
    const start = before ? all.findIndex((item) => item.sha === before) + 1 : 0;
    const items = all.slice(start, start + limit);
    const next =
      start + items.length < all.length ? items[items.length - 1].sha : null;
    return {
      body: {
        branch,
        branches: ['main', 'uat', 'dev', 'feature/banner'],
        items,
        next,
      } satisfies ProjectCommitsResponse,
    };
  }

  private previews(projectId: string): ProjectPreviewsResponse {
    const project = this.requireProject(projectId);
    if (project.id !== PROJECT_ID)
      return {
        enabled: true,
        liveProvidersEnabled: true,
        providerError: null,
        branches: [],
      };
    return {
      enabled: true,
      liveProvidersEnabled: true,
      providerError: null,
      branches: [
        {
          branch: 'main',
          isProduction: true,
          deploymentId: 'dpl-main',
          targetId: 'target-web',
          targetName: 'storefront-web',
          provider: 'vercel',
          status: 'ready',
          commitSha: MAIN_SHA,
          commitMessage: 'release: storefront 2.4',
          pullRequestNumber: null,
          createdBy: PEOPLE.lead.login,
          previewUrl: MAIN_PREVIEW_ORIGIN,
          deploymentUrl: null,
          inspectorUrl: null,
          createdAt: ago(6 * 60 * MINUTE),
          readyAt: ago(6 * 60 * MINUTE - MINUTE),
          embeddable: true,
          embedBlockedReason: null,
          slot: 'frontend',
          surface: 'page',
          providerLabel: 'Vercel',
          logsAvailable: false,
          logWindow: null,
          trigger: null,
          startedAt: null,
          suspendedBy: null,
          recentDeploys: [],
        },
        {
          branch: QA_BRANCH,
          isProduction: false,
          deploymentId: 'dpl-uat',
          targetId: 'target-web',
          targetName: 'storefront-web',
          provider: 'vercel',
          status: 'ready',
          commitSha: UAT_SHA,
          commitMessage: 'fix(cart): apply coupons per line',
          pullRequestNumber: null,
          createdBy: PEOPLE.member.login,
          previewUrl: PREVIEW_ORIGIN,
          deploymentUrl: null,
          inspectorUrl: null,
          createdAt: ago(40 * MINUTE),
          readyAt: ago(38 * MINUTE),
          embeddable: true,
          embedBlockedReason: null,
          slot: 'frontend',
          surface: 'page',
          providerLabel: 'Vercel',
          logsAvailable: false,
          logWindow: null,
          trigger: null,
          startedAt: null,
          suspendedBy: null,
          recentDeploys: [],
        },
      ],
    };
  }

  private isLead(): boolean {
    return this.role === 'lead' || this.role === 'admin';
  }

  private groupActivity(groupId: string): ApiReply {
    if (groupId !== WORKSPACE.id) throw nestError(404, 'Group not found');
    if (!this.isLead()) {
      return {
        status: 403,
        body: {
          statusCode: 403,
          message: 'Insufficient group role',
          error: 'Forbidden',
        },
        expected: this.activityForbiddenArmed,
      };
    }
    return { body: { items: [], nextCursor: null } };
  }

  private requireFolder(folderId: string): FolderRow {
    const folder = this.folders.find((entry) => entry.id === folderId);
    if (!folder) throw nestError(404, 'Delivery project not found');
    return folder;
  }

  private projectMembers(folderId: string): ApiReply {
    this.requireFolder(folderId);
    if (this.role !== 'lead' && this.role !== 'admin')
      throw nestError(403, 'Only a Product owner or admin manages members');
    return { body: { items: this.members(folderId) } };
  }

  devLeadId: string | null = null;
  stalePipelineId: string | null = null;
  notificationsOn = false;
  superAdmin = false;
  instances: Instance[] = [];
  superAdminIds = new Set<string>();
  githubOrganizations: GithubOrganization[] = [];
  feedback: FeedbackRecord[] = [
    {
      id: 'feedback-1',
      userId: 'user-member',
      userLogin: 'miguel-dev',
      category: 'feature_request',
      subject: 'Show the failed step in the notification',
      body: 'I open the pipeline each time to see which step failed.\nThe name of the step would be enough.',
      status: 'open',
      adminResponse: null,
      respondedBy: null,
      respondedAt: null,
      createdAt: ago(3 * 60 * MINUTE),
      updatedAt: ago(3 * 60 * MINUTE),
    },
    {
      id: 'feedback-2',
      userId: 'user-qa',
      userLogin: 'mia-qa',
      category: 'bug',
      subject: 'Export is empty on Safari',
      body: 'The CSV has only its headers.',
      status: 'resolved',
      adminResponse: null,
      respondedBy: null,
      respondedAt: null,
      createdAt: ago(50 * 60 * MINUTE),
      updatedAt: ago(20 * 60 * MINUTE),
    },
  ];
  private chosenName: string | null = null;

  private nameOf(person: Person): string {
    return person.id === PEOPLE[this.role].id && this.chosenName
      ? this.chosenName
      : person.name;
  }

  private notificationSwitch(): NotificationSwitch {
    return {
      available: true,
      enabled: this.notificationsOn,
      changedAt: ago(60 * MINUTE),
      changedBy: PEOPLE.admin.login,
    };
  }
  private featureReview: PullRequestReview['state'] = 'waiting';
  private featureNote: string | null = null;

  private members(folderId: string): DeliveryProjectMember[] {
    return (['member', 'qa'] as const).map((role) => ({
      id: `dpm-${PEOPLE[role].id}`,
      deliveryProjectId: folderId,
      userId: PEOPLE[role].id,
      memberKind: role === 'qa' ? 'qa' : 'developer',
      isDevLead: PEOPLE[role].id === this.devLeadId,
      status: 'active',
      addedBy: PEOPLE.lead.id,
      createdAt: ago(60 * MINUTE),
      updatedAt: ago(60 * MINUTE),
      login: PEOPLE[role].login,
      name: PEOPLE[role].name,
      avatarUrl: null,
    }));
  }

  private setDevLead(folderId: string, body: unknown): ApiReply {
    this.devLeadId = (body as { userId: string | null }).userId;
    return { body: { items: this.members(folderId) } };
  }

  private featurePullRequest(): PullRequestDetailResponse {
    const viewerIsDevLead = PEOPLE[this.role].id === this.devLeadId;
    const canMerge = viewerIsDevLead || this.featureReview === 'approved';
    return {
      repoFullName: 'tone/storefront-web',
      pullRequest: {
        ...FEATURE_PR,
        mergeable: true,
        mergeableState: 'clean',
        headSha: UAT_SHA,
        body: null,
      },
      checks: FEATURE_CHECKS,
      checksUnavailable: false,
      viewerIsAuthor: false,
      conflicts: null,
      review: this.devLeadId
        ? {
            devLead: PEOPLE.member,
            state: this.featureReview,
            note: this.featureNote,
            viewerIsDevLead,
            canReview: viewerIsDevLead,
            canMerge,
            canOverride: this.role === 'admin' && !canMerge,
          }
        : null,
    };
  }

  private reviewFeature(body: unknown): ApiReply {
    const input = body as PullRequestReviewInput;
    this.featureReview =
      input.decision === 'approve' ? 'approved' : 'changes_requested';
    this.featureNote = input.note ?? null;
    return { body: this.featurePullRequest().review };
  }

  private waitingReviews(): WaitingPullRequestsResponse {
    const waits =
      PEOPLE[this.role].id === this.devLeadId &&
      this.featureReview === 'waiting';
    return {
      items: waits
        ? [
            {
              projectId: PROJECT_ID,
              projectName: 'storefront',
              repository: 'storefront-web',
              number: FEATURE_PR.number,
              title: FEATURE_PR.title,
              headRef: FEATURE_PR.headRef,
              baseRef: FEATURE_PR.baseRef,
              author: FEATURE_PR.author,
              updatedAt: FEATURE_PR.updatedAt,
              state: 'waiting',
            },
          ]
        : [],
      incomplete: false,
    };
  }

  private deliveryProject(folder: FolderRow): DeliveryProject {
    return {
      id: folder.id,
      systemId: SYSTEM_ID,
      groupId: WORKSPACE.id,
      name: folder.name,
      description: null,
      managerId: null,
      status: folder.archived ? 'archived' : 'active',
      archivedAt: folder.archived ? folder.createdAt : null,
      repositoryCount: folder.repositories.filter((repo) => !repo.archived)
        .length,
      createdAt: folder.createdAt,
      updatedAt: folder.createdAt,
    };
  }

  private projectFolders(groupId: string): ProjectFoldersSnapshot {
    if (groupId !== WORKSPACE.id) throw nestError(404, 'Group not found');
    const live = this.folders
      .filter((folder) => !folder.archived)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const filed = new Set(
      live.flatMap((folder) =>
        folder.repositories.map((repo) => repo.projectId),
      ),
    );
    return {
      groupId,
      canManage: this.isLead(),
      canCreateProject: this.role === 'lead' || this.role === 'admin',
      canCreateRepository: this.role === 'member' || this.role === 'admin',
      folders: live.map((folder) => ({
        deliveryProjectId: folder.id,
        systemId: SYSTEM_ID,
        name: folder.name,
        createdAt: folder.createdAt,
        featureCount:
          this.qaCapability === 'enabled' ? this.featureCount(folder.id) : 0,
        repositories: this.folderRepositories(folder, false),
        archivedRepositories: this.folderRepositories(folder, true),
      })),
      archivedProjects: this.folders
        .filter((folder) => folder.archived)
        .map(({ id, name }) => ({ deliveryProjectId: id, name })),
      unfiled: PROJECTS.filter((project) => !filed.has(project.id)).map(
        (project) => ({
          id: project.id,
          name: project.serviceName,
          repoFullName: project.repoFullName,
          role: 'app' as const,
          status: 'provisioned',
          repoShape: 'standalone',
        }),
      ),
    };
  }

  private folderRepositories(folder: FolderRow, archived: boolean) {
    return folder.repositories
      .filter((repo) => repo.archived === archived)
      .map((repo) => ({
        repositoryId: repo.id,
        name: repo.name,
        repoFullName: repo.repoFullName,
        status: archived ? ('archived' as const) : ('active' as const),
        project: repo.projectId
          ? {
              id: repo.projectId,
              role: repo.role,
              status: 'provisioned',
              repoShape: 'multi',
            }
          : null,
      }));
  }

  private changeRepository(
    repositoryId: string,
    change: (repo: FolderRow['repositories'][number]) => void,
  ): ApiReply {
    if (!this.isLead()) throw nestError(403, 'Not allowed');
    const repo = this.folders
      .flatMap((folder) => folder.repositories)
      .find(({ id }) => id === repositoryId);
    if (!repo) throw nestError(404, 'Repository not found');
    change(repo);
    return { body: { id: repo.id, name: repo.name } };
  }

  private projectFolder(projectId: string): ProjectFolderWire {
    const project = PROJECTS.find((entry) => entry.id === projectId);
    if (!project) throw nestError(404, 'Project not found');
    const folder = this.folders.find(
      (entry) =>
        !entry.archived &&
        entry.repositories.some(
          (repo) => !repo.archived && repo.projectId === projectId,
        ),
    );
    if (!folder) {
      return {
        deliveryProjectId: null,
        groupId: WORKSPACE.id,
        name: project.serviceName,
        repositories: [
          {
            projectId,
            name: project.serviceName,
            repoFullName: project.repoFullName,
            role: 'app',
            status: 'provisioned',
          },
        ],
      };
    }
    const order: RepoRole[] = ['frontend', 'backend', 'service', 'app'];
    return {
      deliveryProjectId: folder.id,
      groupId: WORKSPACE.id,
      name: folder.name,
      repositories: folder.repositories
        .filter((repo) => !repo.archived)
        .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
        .map((repo) => ({
          projectId: repo.projectId,
          name: repo.name,
          repoFullName: repo.repoFullName,
          role: repo.role,
          status: repo.projectId ? 'provisioned' : null,
        })),
    };
  }

  private createFolder(
    groupId: string,
    body: Record<string, unknown>,
  ): DeliveryProject {
    if (groupId !== WORKSPACE.id) throw nestError(404, 'Group not found');
    if (!this.isLead())
      throw nestError(403, 'Only a team lead can create projects');
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 200)
      throw nestError(400, 'name must be between 1 and 200 characters');
    const folder: FolderRow = {
      id: this.nextId('folder'),
      name,
      createdAt: new Date().toISOString(),
      archived: false,
      repositories: [],
    };
    this.folders.push(folder);
    return this.deliveryProject(folder);
  }

  private moveRepository(
    repositoryId: string,
    body: Record<string, unknown>,
  ): ApiReply {
    if (!this.isLead())
      throw nestError(403, 'Only a team lead can move repositories');
    const source = this.folders.find((folder) =>
      folder.repositories.some((repo) => repo.id === repositoryId),
    );
    const repo = source?.repositories.find(
      (entry) => entry.id === repositoryId,
    );
    if (!source || !repo) throw nestError(404, 'Repository not found');
    const target = this.requireFolder(String(body.deliveryProjectId ?? ''));
    if (repo.archived || target.archived)
      throw nestError(
        400,
        'Archived repositories and projects cannot be moved',
      );
    if (this.moveConflictArmed) {
      this.moveConflictArmed = false;
      source.repositories.splice(source.repositories.indexOf(repo), 1);
      target.repositories.push(repo);
      return {
        status: 409,
        body: {
          statusCode: 409,
          message: 'Repository was moved concurrently',
          error: 'Conflict',
        },
        expected: true,
      };
    }
    if (source === target) {
      return {
        body: {
          repository: { id: repo.id },
          moved: false,
          sourceDeliveryProjectId: source.id,
          sourceDeliveryProjectEmpty: false,
        },
      };
    }
    source.repositories.splice(source.repositories.indexOf(repo), 1);
    target.repositories.push(repo);
    const reply: MoveOutcome & { repository: Record<string, unknown> } = {
      repository: { id: repo.id, deliveryProjectId: target.id },
      moved: true,
      sourceDeliveryProjectId: source.id,
      sourceDeliveryProjectEmpty:
        source.repositories.filter((entry) => !entry.archived).length === 0,
    };
    return { body: reply };
  }

  private archiveFolder(
    folderId: string,
    archived: boolean,
    body: Record<string, unknown> = {},
  ): DeliveryProject {
    if (!this.isLead())
      throw nestError(403, 'Only a team lead can archive projects');
    const folder = this.folders.find(({ id }) => id === folderId);
    if (!folder) throw nestError(404, 'Project not found');
    folder.archived = archived;
    if (body.archiveRepositories === true) {
      folder.repositories.forEach((repo) => {
        repo.archived = true;
      });
    }
    return this.deliveryProject(folder);
  }

  private requireChecklist(checklistId: string): QaChecklist {
    const checklist = this.checklists.find((entry) => entry.id === checklistId);
    if (!checklist) throw nestError(404, 'Checklist not found');
    return checklist;
  }

  private listWorkspaceChecklists(
    workspaceId: string,
    query: URLSearchParams,
  ): QaChecklistListResponse {
    if (workspaceId !== WORKSPACE.id)
      throw nestError(404, 'Checklist not found');
    const includeArchived = query.get('includeArchived') === 'true';
    return {
      items: this.checklists.filter(
        (entry) => includeArchived || entry.archivedAt === null,
      ),
      canManage: canManageChecklists(this.role),
    };
  }

  private listProjectChecklists(projectId: string): QaChecklistListResponse {
    const project = this.requireProject(projectId);
    return {
      items: this.checklists
        .filter(
          (entry) =>
            entry.archivedAt === null && this.isSharedTo(entry, project.id),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      canManage: Boolean(project.workspaceId) && canManageChecklists(this.role),
    };
  }

  readonly deliveredRepositories = new Set<string>();

  private folderOfRepository(projectId: string): FolderRow | null {
    return (
      this.folders.find(
        (folder) =>
          !folder.archived &&
          folder.repositories.some(
            (repo) => !repo.archived && repo.projectId === projectId,
          ),
      ) ?? null
    );
  }

  private latestSignedOffRun(folderId: string): ProjectRunRow | null {
    return (
      this.projectRuns
        .filter(
          (run) =>
            run.deliveryProjectId === folderId && run.status === 'signed_off',
        )
        .at(-1) ?? null
    );
  }

  private iterationDelivered(folder: FolderRow): boolean {
    const heads = this.folderHeads(folder);
    return (
      heads.length > 0 &&
      heads.every((head) => this.deliveredRepositories.has(head.projectId))
    );
  }

  private folderIteration(folder: FolderRow): ProjectIterationWire {
    const delivered = this.iterationDelivered(folder);
    const run = this.latestSignedOffRun(folder.id);
    const actor = { id: this.actor.id, login: this.actor.login };
    return {
      id: `iteration-${folder.id}-1`,
      number: 1,
      status: delivered ? 'delivered' : 'active',
      versionLabel: 'v1.0.0',
      deliveryProjectId: folder.id,
      goal: null,
      version: { major: 1, minor: 0, patch: 0, label: 'v1.0.0' },
      revisionType: 'major',
      startedAt: '2026-01-01T00:00:00.000Z',
      startedBy: null,
      deliveredAt: delivered ? new Date().toISOString() : null,
      deliveredBy: delivered ? actor : null,
      signoffRunId: delivered && run ? run.id : null,
    };
  }

  private currentIteration(folderId: string): ProjectIterationCurrentWire {
    const folder = this.requireFolder(folderId);
    const delivered = this.iterationDelivered(folder);
    const run = this.latestSignedOffRun(folder.id);
    const approved = run?.signoff?.verdict === 'APPROVED';
    const heads = this.folderHeads(folder);
    return {
      iteration: this.folderIteration(folder),
      canStartNext: delivered && this.canManageRequirements(),
      deliveredRepositories: heads
        .filter((head) => this.deliveredRepositories.has(head.projectId))
        .map((head) => ({
          projectId: head.projectId,
          repoFullName: head.repoFullName,
          uatHeadSha: head.sha,
          how: 'merged',
          mergeSha: MERGE_SHA,
          prNumber: PROMOTION_PR.number,
          at: new Date().toISOString(),
        })),
      coveredRepositories: approved
        ? heads.map((head) => ({
            projectId: head.projectId,
            repoFullName: head.repoFullName,
            delivered: this.deliveredRepositories.has(head.projectId),
            how: this.deliveredRepositories.has(head.projectId)
              ? 'merged'
              : null,
          }))
        : [],
      canMergeAll: false,
    };
  }

  private projectPromotion(
    projectId: string,
    folder: FolderRow,
  ): QaPromotionStatusWire {
    const run = this.latestSignedOffRun(folder.id);
    const reasons: string[] = [];
    const itemCount = this.liveRequirements(folder.id).reduce(
      (sum, row) => sum + row.items.length,
      0,
    );
    if (itemCount === 0) reasons.push('This Project has no QA requirements');
    if (!run) {
      reasons.push('No QA run covers the current uat heads');
    } else {
      if (run.signoff?.verdict === 'REJECTED')
        reasons.push('Latest sign-off is Rejected');
      else if (run.signoff?.verdict === 'CONDITIONAL')
        reasons.push('Latest sign-off is Conditional (only Approved counts)');
      const notPassed = run.items.filter(
        (item) => item.status !== 'passed',
      ).length;
      if (notPassed > 0)
        reasons.push(
          `${notPassed === 1 ? '1 item' : `${String(notPassed)} items`} not passed in the signed-off QA run: a Product owner reopens the run so QA verifies them`,
        );
      const notAccepted = run.items.filter(
        (item) => item.poAcceptance.status !== 'passed',
      ).length;
      if (notAccepted > 0)
        reasons.push(
          notAccepted === 1
            ? '1 item is waiting for the Product owner to pass it'
            : `${String(notAccepted)} items are waiting for the Product owner to pass them`,
        );
    }
    const delivered = this.iterationDelivered(folder);
    return {
      qaBranch: QA_BRANCH,
      targetBranch: 'main',
      headSha: UAT_SHA,
      scope: 'project',
      deliveryProject: { id: folder.id, name: folder.name },
      run: run?.signoff
        ? {
            id: run.id,
            verdict: run.signoff.verdict,
            signedAt: run.signoff.signedAt,
            stale: false,
          }
        : null,
      repositories: this.folderHeads(folder).map((head) => ({
        projectId: head.projectId,
        repoFullName: head.repoFullName,
        runSha: run ? head.sha : null,
        currentSha: head.sha,
        moved: false,
      })),
      requirementsChanged: false,
      eligible: reasons.length === 0 && run?.signoff?.verdict === 'APPROVED',
      reasons,
      pullRequest: this.promotionPr
        ? { ...this.promotionPr, headSha: UAT_SHA }
        : null,
      canMerge: canMergePromotion(this.role),
      canOverride: false,
      repositoryDelivered: this.deliveredRepositories.has(projectId),
      iterationDelivered: delivered,
      iteration: {
        id: `iteration-${folder.id}-1`,
        number: 1,
        status: delivered ? 'delivered' : 'active',
        versionLabel: 'v1.0.0',
        deliveredAt: delivered ? new Date().toISOString() : null,
      },
      reasonCodes: [],
    };
  }

  promotion(projectId: string): QaPromotionStatusWire {
    this.requireProject(projectId);
    const folder =
      this.qaCapability === 'enabled'
        ? this.folderOfRepository(projectId)
        : null;
    if (folder) return this.projectPromotion(projectId, folder);
    return {
      qaBranch: QA_BRANCH,
      targetBranch: 'main',
      headSha: UAT_SHA,
      scope: 'unfiled',
      deliveryProject: null,
      run: null,
      repositories: [],
      requirementsChanged: false,
      eligible: false,
      reasons: [QA_ERROR_MESSAGES.QA_PROJECT_REQUIRED],
      pullRequest: this.promotionPr
        ? { ...this.promotionPr, headSha: UAT_SHA }
        : null,
      canMerge: canMergePromotion(this.role),
      canOverride: false,
      repositoryDelivered: false,
      iterationDelivered: false,
      iteration: null,
      reasonCodes: [],
    };
  }

  private mergePromotion(projectId: string): QaPromotionMergeWire {
    if (!canMergePromotion(this.role))
      throw nestError(403, 'Only a team lead or admin may merge to main.');
    const status = this.promotion(projectId);
    if (!status.eligible) {
      throw new HttpError(409, {
        code: 'QA_PROMOTION_BLOCKED',
        message:
          'QA has not signed the Project off Approved on the current uat build.',
        reasons: status.reasons,
      });
    }
    const pullRequest = this.promotionPr ?? PROMOTION_PR;
    if (this.mergeMode === 'refuse') {
      return {
        merged: false,
        sha: null,
        message: GITHUB_REFUSAL,
        pullRequest,
        how: null,
      };
    }
    this.promotionPr = null;
    this.deliveredRepositories.add(projectId);
    return {
      merged: true,
      sha: MERGE_SHA,
      message: 'Pull Request successfully merged',
      pullRequest,
      how: 'merged',
    };
  }
}

const WAIT_MS = 15_000;

async function eventually(
  description: string,
  check: () => Promise<boolean> | boolean,
  timeout = WAIT_MS,
) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out after ${timeout}ms waiting for: ${description}`);
}

async function visible(locator: Locator, description: string) {
  try {
    await locator.first().waitFor({ state: 'visible', timeout: WAIT_MS });
  } catch (error) {
    throw new Error(`Expected to see ${description}`, { cause: error });
  }
}

async function absent(locator: Locator, description: string) {
  await eventually(
    `${description} to be absent`,
    async () => (await locator.count()) === 0,
  );
}

const API_QUIET_MS = 750;

async function neverShown(
  backend: QaMockBackend,
  locator: Locator,
  description: string,
  since = 0,
) {
  await eventually('the capabilities response to be served', () =>
    backend.calls.some(
      (call) => call.path === '/capabilities' && call.at >= since,
    ),
  );
  await eventually(
    `the app to stop calling the API for ${API_QUIET_MS}ms`,
    () => {
      const last = backend.calls.at(-1);
      return last !== undefined && Date.now() - last.at >= API_QUIET_MS;
    },
  );
  assert.equal(await locator.count(), 0, `${description} must not be shown`);
}

async function textOf(locator: Locator): Promise<string> {
  return ((await locator.first().textContent()) ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function expectText(
  locator: Locator,
  expected: string | RegExp,
  description: string,
) {
  await eventually(`${description} to read ${String(expected)}`, async () => {
    if ((await locator.count()) === 0) return false;
    const actual = await textOf(locator);
    return typeof expected === 'string'
      ? actual.includes(expected)
      : expected.test(actual);
  });
}

async function onlyCall<T>(read: () => T[], description: string): Promise<T> {
  await eventually(description, () => read().length > 0);
  const calls = read();
  assert.equal(
    calls.length,
    1,
    `expected exactly one ${description}, saw ${calls.length}`,
  );
  return calls[0];
}

async function openStudio(
  page: Page,
  baseUrl: string,
  tab: 'QA Studio' | 'PO Studio',
) {
  await openProjectTab(page, baseUrl, tab);
  const title = tab === 'QA Studio' ? 'QA checklist' : 'Acceptance';
  await page.getByRole('button', { name: `Keep ${title} open` }).click();
}

async function openProjectTab(page: Page, baseUrl: string, tab: string) {
  await page.goto(`${baseUrl}/projects/${PROJECT_ID}`, {
    waitUntil: 'domcontentloaded',
  });
  const tabs = page.getByRole('tablist', { name: 'Project sections' });
  await visible(
    tabs.getByRole('tab', { name: 'Overview' }),
    'the project section tabs',
  );
  if (tab !== 'Overview')
    await tabs.getByRole('tab', { name: tab, exact: true }).click();
}

function sidebarLink(page: Page, label: string): Locator {
  return page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: label, exact: true });
}

async function teamColumnOffersCreate(page: Page): Promise<boolean> {
  const current = page.getByRole('button', {
    name: 'Switch to ' + WORKSPACE.name,
    exact: true,
  });
  await visible(current, 'the current team in the team column');
  assert.equal(
    await current.getAttribute('aria-current'),
    'true',
    'the current team is marked',
  );
  return (
    (await page
      .getByRole('button', { name: 'Add a team', exact: true })
      .count()) === 1
  );
}

async function openSidebarPage(page: Page, label: string, pathname: string) {
  const link = sidebarLink(page, label);
  await visible(link, `the sidebar's ${label} link`);
  await link.click();
  await eventually(
    `the ${pathname} page`,
    () => new URL(page.url()).pathname === pathname,
  );
}

async function openChecklistsPage(page: Page, baseUrl: string) {
  await visible(sidebarLink(page, 'Projects'), 'the sidebar');
  assert.equal(
    await sidebarLink(page, 'Checklists').count(),
    0,
    'no Checklists entry in the sidebar',
  );
  await page.goto(`${baseUrl}/checklists`, { waitUntil: 'domcontentloaded' });
  await eventually(
    'the /checklists page',
    () => new URL(page.url()).pathname === '/checklists',
  );
}

async function expectRoleBadge(page: Page, role: AppRole) {
  const badge = page.locator(`.sidebar-identity .sidebar-role--${role}`);
  await expectText(
    badge,
    ROLE_BADGES[role],
    `the role in the left panel for ${role}`,
  );
}

interface JourneyContext {
  page: Page;
  context: BrowserContext;
  backend: QaMockBackend;
  baseUrl: string;
}

export interface Journey {
  id: string;
  title: string;
  backend: () => QaMockBackend;
  permissions?: string[];
  run: (ctx: JourneyContext) => Promise<void>;
}

const FEATURE = {
  name: 'Checkout with saved cards',
  stories: [
    'As a shopper, I can save a card',
    'As a shopper, I can pay with a saved card',
  ],
};
const SECOND_FEATURE = 'Refunds to the saved card';

async function leadWritesProjectRequirements({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/teams`, { waitUntil: 'domcontentloaded' });
  await expectRoleBadge(page, 'lead');
  assert.equal(
    await teamColumnOffersCreate(page),
    true,
    'the team column offers "Add a team" to a lead',
  );
  await visible(
    page.getByRole('heading', { name: /^Members/ }),
    'the Members section on /teams',
  );
  await openChecklistsPage(page, baseUrl);
  await visible(
    page.getByText('No QA checklists yet'),
    'the empty checklist list',
  );
  assert.equal(
    await page
      .getByRole('button', { name: 'Create the first checklist' })
      .count(),
    0,
    'no team checklist create',
  );
  await page.getByRole('link', { name: 'Open Projects' }).click();
  await eventually('the Projects page for this team', () => {
    const url = new URL(page.url());
    return (
      url.pathname === '/workflows' &&
      url.searchParams.get('group') === WORKSPACE.id
    );
  });

  await page.goto(`${baseUrl}/workflows`, { waitUntil: 'domcontentloaded' });
  const storefrontCard = page.locator('li.pf-card').filter({
    has: page.locator('.pf-card__name', { hasText: /^storefront$/ }),
  });
  await expectText(storefrontCard, 'Add a Feature', 'the Product owner nudge');
  assert.equal(
    await page.locator('.pf-card__add').count(),
    0,
    'no Add repository for a Product owner, blocked or not',
  );
  await storefrontCard
    .getByRole('link', { name: 'Add a Feature to storefront' })
    .click();
  await expectText(
    page.locator('.app-strip-title'),
    'storefront',
    'the storefront detail',
  );
  await visible(
    page.getByRole('heading', { name: 'Start with a Feature' }),
    'what to do first on an empty Board',
  );
  await shot(page, 'board-start');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByRole('button', { name: 'New Feature' }).click();
  const dialog = page.getByRole('dialog', { name: 'New Feature' });
  await visible(dialog, 'New Feature, opened from the empty Board');
  await visible(
    dialog
      .locator('.hier-dialog-footer')
      .getByRole('button', { name: 'Create feature' }),
    'the pinned Create',
  );

  const list = dialog.getByRole('tablist', { name: 'Features' });
  const tab = (name: string | RegExp, selected = true) =>
    list.getByRole('tab', { name, selected });
  const firstTab = new RegExp(`^${FEATURE.name}`);
  await visible(
    tab(/^Untitled feature/),
    'the first Feature, open and untitled',
  );
  const editor = dialog.getByRole('tabpanel');
  const name = editor.getByPlaceholder('Checkout with saved cards');
  await name.fill(FEATURE.name);
  await visible(tab(firstTab), 'the tab named as the Name is typed');
  const story = (index: number) =>
    editor.getByRole('textbox', { name: `User story ${index}`, exact: true });
  await story(1).fill(FEATURE.stories[0]);
  await story(1).press('Enter');
  await story(2).fill(FEATURE.stories[1]);
  await expectText(tab(firstTab), '2 stories', 'the story count on the tab');
  await editor.getByLabel('Priority of user story 1').selectOption('high');
  await editor.getByRole('button', { name: 'More for user story 1' }).click();
  const details = editor.getByRole('group', {
    name: 'Details of user story 1',
  });
  await details.getByLabel('Assigned to').selectOption(PEOPLE.member.id);
  await shot(page, 'board-new-feature');
  await editor.getByRole('button', { name: 'More for user story 1' }).click();
  await dialog.getByRole('button', { name: 'Add feature' }).click();
  await visible(tab(/^Untitled feature/), 'the second Feature, open');
  await name.fill(SECOND_FEATURE);
  await visible(tab(new RegExp(`^${SECOND_FEATURE}`)), 'the second tab, named');
  await name.press('Control+Enter');
  await eventually(
    'a third Feature from Ctrl+Enter',
    async () => (await list.getByRole('tab').count()) === 3,
  );
  await visible(tab(/^Untitled feature/), 'the third Feature, open');
  await list.getByRole('tab', { selected: true }).press('Home');
  await visible(tab(firstTab), 'Home opens the first Feature');
  assert.equal(
    await story(2).inputValue(),
    FEATURE.stories[1],
    'the first Feature keeps its stories',
  );
  await dialog.getByRole('button', { name: 'Create 2 features' }).click();
  await absent(dialog, 'the New Feature dialog');
  assert.equal(
    backend.callsTo(
      'POST',
      new RegExp(`^/delivery-projects/${STOREFRONT_FOLDER}/requirements$`),
    ).length,
    0,
    'never one request per Feature',
  );
  const create = await onlyCall(
    () =>
      backend.callsTo(
        'POST',
        new RegExp(
          `^/delivery-projects/${STOREFRONT_FOLDER}/requirements/batch$`,
        ),
      ),
    'batch create',
  );
  assert.equal(create.status, 201);
  assert.deepEqual(create.body, {
    kind: 'functional',
    requirements: [
      {
        name: FEATURE.name,
        items: [
          {
            title: FEATURE.stories[0],
            priority: 'high',
            assigneeId: PEOPLE.member.id,
          },
          { title: FEATURE.stories[1] },
        ],
      },
      { name: SECOND_FEATURE },
    ],
  });
  const group = page.getByRole('region', { name: FEATURE.name });
  await expectText(group, '0 of 2 done', 'the new Feature progress');
  await visible(
    page.getByRole('region', { name: SECOND_FEATURE }),
    'the second new Feature',
  );

  await group.getByRole('button', { name: /^Add a story to/ }).click();
  const addStory = page.getByRole('dialog', { name: 'Add story' });
  await addStory
    .getByLabel('Story', { exact: true })
    .fill('As a shopper, I can remove a saved card');
  await addStory
    .getByLabel('Acceptance criteria (optional)')
    .fill('Given a saved card\nWhen I remove it\nThen it is gone');
  await addStory.getByLabel('Priority').selectOption('urgent');
  await addStory.getByLabel('Assigned to').selectOption(PEOPLE.member.id);
  await addStory.getByLabel('Due date').fill('2030-01-08');
  await shot(page, 'board-add-story');
  await addStory.getByRole('button', { name: 'Add story' }).click();
  await absent(addStory, 'the Add story dialog');
  await expectText(group, '0 of 3 done', 'three stories now');
  const add = await onlyCall(
    () => backend.callsTo('POST', /^\/requirements\/[^/]+\/items$/),
    'story create',
  );
  assert.deepEqual(add.body, {
    title: 'As a shopper, I can remove a saved card',
    acceptanceCriteria: 'Given a saved card\nWhen I remove it\nThen it is gone',
    priority: 'urgent',
    dueDate: '2030-01-08',
    assigneeId: PEOPLE.member.id,
  });
  await page.getByRole('button', { name: 'Board', exact: true }).click();
  await visible(
    page.getByRole('button', { name: 'New Feature' }),
    'New Feature, still there once Features exist',
  );
  const added = boardColumn(page, 'To do')
    .getByRole('listitem')
    .filter({ hasText: 'remove a saved card' });
  await added.click();
  const story3 = page.getByRole('dialog', { name: /remove a saved card/ });
  await expectText(story3, 'Urgent', 'the priority chosen while creating');
  const strip = await page.locator('.app-strip').boundingBox();
  const panelBox = await story3.boundingBox();
  assert.ok(
    strip && panelBox && panelBox.y >= strip.y + strip.height - 1,
    'the story panel starts under the top strip',
  );
  await shot(page, 'board-story-panel');
  await story3.getByRole('button', { name: 'Close' }).click();
  assert.equal(
    backend.callsTo('PUT', /^\/qa-checklists\//).length,
    0,
    'never the legacy delete-and-reinsert',
  );

  await page.goto(`${baseUrl}/workflows`, { waitUntil: 'domcontentloaded' });
  await visible(storefrontCard, 'the storefront card again');
  await eventually(
    'the nudge to leave',
    async () => (await storefrontCard.locator('.pf-nudge__text').count()) === 0,
  );
}

const LONG_PROJECT_FEATURES = [
  'Cold-chain consignment intake & constraint definition',
  'Fleet compatibility checking & dispatch allocation',
  'Real-time cold-chain telemetry & breach alerting',
  'Geofenced delivery handoff & digital proof of delivery (POD)',
];

function watchedInstance(
  name: string,
  change: Partial<Instance> = {},
): Instance {
  const host = name.toLowerCase().replaceAll(/[^a-z]+/g, '-');
  return {
    id: `instance-${host}`,
    name,
    url: `https://${host}.example.com`,
    state: 'working',
    checkedAt: ago(1),
    answeredAt: ago(MINUTE),
    runningSince: ago(3 * 24 * 60 * MINUTE),
    version: UAT_SHA,
    upPercent: 99.98,
    outages: [],
    addedAt: ago(40 * 24 * 60 * MINUTE),
    ...change,
  };
}

function adminUser(appRole: 'admin' | 'qa'): AdminUsersPage['items'][number] {
  return {
    id: `user-${appRole}`,
    login: appRole === 'qa' ? 'mia-qa' : 'alex-admin',
    displayName: appRole === 'qa' ? 'Mia Reyes' : 'Alex Cruz',
    email: `${appRole}.with.a.long.address@example.com`,
    avatarUrl: null,
    provider: 'github',
    createdAt: ago(60 * 24 * 60 * MINUTE),
    lastLoginAt: appRole === 'qa' ? ago(45 * MINUTE) : null,
    archivedAt: null,
    onboardingCompleted: true,
    appRole,
    appRoleSource: 'github_team',
    specialAccess: [],
    projectCount: 3,
    errorCount: appRole === 'qa' ? 1 : 0,
  };
}

function githubOrganization(
  login: string,
  change: Partial<GithubOrganization> = {},
): GithubOrganization {
  return {
    id: `organization-${login}`,
    login,
    isMain: false,
    access: 'ready',
    checkedAt: ago(5 * MINUTE),
    addedAt: ago(60 * MINUTE),
    ...change,
  };
}

function seedLongProject(backend: QaMockBackend) {
  for (const name of LONG_PROJECT_FEATURES) {
    backend.seedRequirement(STOREFRONT_FOLDER, {
      kind: 'functional',
      name,
      items: [1, 2, 3].map((n) => ({
        title: `${name}: user story ${String(n)}`,
        acceptanceCriteria:
          'Given a consignment\nWhen it is registered\nThen its constraints are kept',
        progress: 'done' as const,
      })),
    });
  }
}

async function shot(page: Page, name: string) {
  const dir = process.env.E2E_QA_SHOTS;
  if (!dir) return;
  await page.evaluate(() =>
    Promise.all(
      document.getAnimations().map((animation) => animation.finished),
    ),
  );
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

async function expectRunColumnContained(
  page: Page,
  description: string,
  options: { long: boolean },
) {
  const column = await page.evaluate(() => {
    const run = document.querySelector('.qa-studio__run');
    const panel = document.querySelector(
      '.qa-studio__run > .qa-colpanel:not([hidden])',
    );
    if (!run || !panel) return null;
    return {
      overflowY: getComputedStyle(panel).overflowY,
      overflows: panel.scrollHeight > panel.clientHeight + 1,
      bottom: run.getBoundingClientRect().bottom,
      viewportBottom: window.innerHeight,
    };
  });
  assert.ok(column, `${description}: the studio column`);
  assert.equal(
    column.overflowY,
    'auto',
    `${description}: the column scrolls its overflow instead of spilling it`,
  );
  if (options.long)
    assert.ok(
      column.overflows,
      `${description}: the long run is taller than the column, so it scrolls`,
    );
  assert.ok(
    column.bottom <= column.viewportBottom + 1,
    `${description}: the column ends inside the viewport (${String(column.bottom)} vs ${String(column.viewportBottom)})`,
  );
}

async function openAllRunGroups(page: Page) {
  const folded = page.locator(
    '.qa-studio__run .pqa-group__head button[aria-expanded="false"]',
  );
  while ((await folded.count()) > 0) await folded.first().click();
}

async function qaLongProjectRunFits({ page, baseUrl }: JourneyContext) {
  await openStudio(page, baseUrl, 'QA Studio');
  await expectRoleBadge(page, 'qa');
  await eventually(
    'the four requirement groups',
    async () =>
      (await page.locator('.qa-studio__run .pqa-group').count()) === 4,
  );
  await openAllRunGroups(page);
  await expectRunColumnContained(page, 'QA Studio', { long: true });
  const head = page.locator('.pqa-group__head').first();
  const [kind, count] = [
    await head.locator('.pqa-kind').boundingBox(),
    await head.locator('.pqa-group__progress').boundingBox(),
  ];
  assert.ok(
    kind && count && Math.abs(kind.y - count.y) < 12,
    'the kind and the count share the heading row',
  );
  await shot(page, 'n-qa-studio');

  await page.getByRole('button', { name: 'Full screen' }).click();
  await expectRunColumnContained(page, 'QA Studio in full screen', {
    long: true,
  });
  const run = page.locator('.qa-studio__run');
  await run.locator('> .qa-colpanel:not([hidden])').evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  const [runBox, headBox] = [
    await run.boundingBox(),
    await run.locator('.qa-drawer__head').boundingBox(),
  ];
  assert.ok(
    runBox && headBox && Math.abs(headBox.y - runBox.y) < 2,
    'the column header stays at the top while its column scrolls',
  );
  await shot(page, 'n-qa-full-screen');
}

async function leadAcceptanceFits({ page, baseUrl }: JourneyContext) {
  await openStudio(page, baseUrl, 'PO Studio');
  await expectRoleBadge(page, 'lead');
  const column = page.locator('.qa-studio__run');
  const check = column.getByRole('region', { name: 'Your check' });
  await expectText(check, '0 of 12 passed by you', "the Product owner's check");
  await expectRunColumnContained(page, 'PO Studio', { long: true });
  const head = column.locator('.qa-drawer__head');
  await visible(
    head.getByRole('button', { name: 'Ready for production' }),
    'the readiness chip',
  );
  const merge = head.getByRole('button', { name: 'Merge to main' });
  await visible(merge, 'Merge to main');
  await column.locator('> .qa-colpanel:not([hidden])').evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  const [mergeBox, columnBox] = [
    await merge.boundingBox(),
    await column.boundingBox(),
  ];
  assert.ok(
    mergeBox &&
      columnBox &&
      mergeBox.y >= columnBox.y &&
      mergeBox.y + mergeBox.height <= columnBox.y + columnBox.height,
    'Merge to main stays inside the visible column',
  );
  await shot(page, 'o-po-studio');
}

async function developerMovesProgress({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  await expectRoleBadge(page, 'member');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const group = page.getByRole('region', { name: FEATURE.name });
  await expectText(group, '0 of 2 done', 'the seeded Feature');
  await neverShown(
    backend,
    page.getByRole('button', {
      name: /New Feature|Import|Add story|^More for/,
    }),
    'writing Features for a Developer',
  );

  await group.getByRole('button', { name: FEATURE.stories[0] }).click();
  const panel = page.getByRole('dialog', { name: FEATURE.stories[0] });
  await visible(panel, 'the story panel');
  assert.equal(
    await panel.getByRole('button', { name: /^(Edit|More for)/ }).count(),
    0,
    'no editing for a Developer',
  );
  await panel.getByLabel('Status').selectOption({ label: 'In QA' });
  await expectText(
    group.getByRole('button', { name: FEATURE.stories[0] }),
    'In QA',
    'the story in the list',
  );
  assert.deepEqual(
    (
      await onlyCall(
        () => backend.callsTo('PATCH', /^\/requirements\/[^/]+\/items\/[^/]+$/),
        'story move',
      )
    ).body,
    { columnId: 'in_qa', expectedRowVersion: 1 },
  );
}

async function qaVerifiesProject({ page, backend, baseUrl }: JourneyContext) {
  await openStudio(page, baseUrl, 'QA Studio');
  await expectRoleBadge(page, 'qa');
  await page.getByRole('button', { name: 'Start QA testing' }).click();
  const start = await onlyCall(
    () =>
      backend.callsTo(
        'POST',
        new RegExp(`^/delivery-projects/${STOREFRONT_FOLDER}/qa-runs$`),
      ),
    'Project run start',
  );
  assert.deepEqual(
    start.body,
    {},
    'no body: the server reads every repository head',
  );
  const verify = (position: number) =>
    page.getByRole('combobox', { name: `Verification of item ${position}` });
  await visible(verify(2), 'both run items');
  const offered = async (position: number) =>
    verify(position)
      .locator('option:not([disabled])')
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
  assert.ok((await offered(1)).includes('passed'), 'Passed for the Done story');
  assert.ok(!(await offered(2)).includes('passed'), 'no Passed before Done');
  await visible(
    page.getByText('A Developer marks this Done before QA can pass it.'),
    'why Passed is missing',
  );

  await verify(1).selectOption('passed');
  await eventually(
    'the Passed write',
    () =>
      backend.callsTo(
        'PATCH',
        /^\/delivery-projects\/[^/]+\/qa-runs\/[^/]+\/items\/[^/]+$/,
      ).length === 1,
  );
  const passed = backend.callsTo(
    'PATCH',
    /^\/delivery-projects\/[^/]+\/qa-runs\/[^/]+\/items\/[^/]+$/,
  )[0];
  assert.deepEqual(passed.body, { status: 'passed', expectedRowVersion: 1 });

  await verify(2).selectOption('failed');
  const editor = page.locator('.pqa-run form.qa-item-editor');
  await visible(
    editor.getByText(
      'Failed sends this story back to the Developers: its Progress returns to In progress.',
    ),
    'what Failed does',
  );
  await editor.getByLabel(/Severity/).selectOption('major');
  await editor
    .getByLabel('Notes')
    .fill('The saved card is not offered at checkout.');
  await editor.getByRole('button', { name: 'Mark Failed' }).click();
  await absent(editor, 'the item editor');
  const returned = backend.callsTo(
    'PATCH',
    /^\/delivery-projects\/[^/]+\/qa-runs\/[^/]+\/items\/[^/]+$/,
  )[1];
  assert.deepEqual(returned.body, {
    status: 'failed',
    expectedRowVersion: 1,
    notes: 'The saved card is not offered at checkout.',
    defectSeverity: 'major',
  });
  await visible(
    page.getByText('Progress: In progress'),
    'the failed story back In progress',
  );

  await visible(
    page.getByText(
      '1 item is failed or blocked. Sign off once QA has verified the fix.',
    ),
    'why sign-off waits',
  );
  assert.ok(
    await page
      .getByRole('button', { name: 'Sign off', exact: true })
      .isDisabled(),
    'Sign off held while an item is failed',
  );
}

async function qaVerifiesAndSignsOff({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openStudio(page, baseUrl, 'QA Studio');
  await expectRoleBadge(page, 'qa');
  assert.equal(
    await page.getByRole('combobox', { name: 'Environment' }).count(),
    0,
    'no environment picker for a single uat deployment',
  );
  await page.getByRole('button', { name: 'Start QA testing' }).click();
  await onlyCall(
    () => backend.callsTo('POST', /^\/delivery-projects\/[^/]+\/qa-runs$/),
    'Project run start',
  );

  await page.getByRole('button', { name: 'Create test cases' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit test suite' });
  await visible(editor, 'the test suite editor');
  const suite = editor.getByRole('group', {
    name: `Test cases for ${FEATURE.stories[0]}`,
  });
  await suite.getByRole('button', { name: '+ Add test case category' }).click();
  await suite
    .getByRole('textbox', { name: 'Category', exact: true })
    .fill('Happy path');
  await suite.getByRole('button', { name: 'Add category' }).click();
  await visible(
    suite.getByRole('heading', { name: 'Happy path' }),
    'the new category',
  );
  await absent(
    suite.getByRole('form', { name: 'New test case category' }),
    'the category form',
  );
  await suite
    .getByRole('button', { name: '+ Add test case', exact: true })
    .click();
  await suite
    .getByRole('textbox', { name: 'Test case', exact: true })
    .fill('Pay with the saved Visa');
  await suite
    .getByRole('textbox', { name: 'Expected result (optional)' })
    .fill('The order is placed with the saved card');
  await suite
    .getByRole('button', { name: 'Add test case', exact: true })
    .click();
  await expectText(
    editor.getByRole('status'),
    'All changes saved',
    'the editor saved',
  );
  assert.deepEqual(
    (
      await onlyCall(
        () => backend.callsTo('POST', /\/test-categories$/),
        'category create',
      )
    ).body,
    { name: 'Happy path' },
  );
  assert.deepEqual(
    (
      await onlyCall(
        () => backend.callsTo('POST', /\/test-categories\/[^/]+\/test-cases$/),
        'test case create',
      )
    ).body,
    {
      title: 'Pay with the saved Visa',
      expectedResult: 'The order is placed with the saved card',
    },
  );
  await editor.getByRole('button', { name: 'Done' }).click();
  await page
    .getByRole('alertdialog', { name: "Are you sure you're done?" })
    .getByRole('button', { name: "Yes, I'm done" })
    .click();
  await absent(editor, 'the test suite editor');

  const verify = (position: number) =>
    page.getByRole('combobox', { name: `Verification of item ${position}` });
  const offered = async (position: number) =>
    verify(position)
      .locator('option:not([disabled])')
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
  await visible(
    page.getByText(
      'Pass every test case of this story before passing the story.',
    ),
    'why Passed waits',
  );
  assert.ok(
    !(await offered(1)).includes('passed'),
    'no Passed while a test case is open',
  );

  await page
    .getByRole('combobox', { name: 'Result of Pay with the saved Visa' })
    .selectOption('passed');
  const result = await onlyCall(
    () =>
      backend.callsTo(
        'PATCH',
        /^\/delivery-projects\/[^/]+\/qa-runs\/[^/]+\/items\/[^/]+\/test-cases\/[^/]+$/,
      ),
    'test case result',
  );
  assert.deepEqual(result.body, { status: 'passed', expectedRowVersion: 1 });
  await eventually('Passed offered for the story', async () =>
    (await offered(1)).includes('passed'),
  );
  await verify(1).selectOption('passed');
  await verify(2).selectOption('passed');
  await expectText(
    page.locator('.qa-studio__run'),
    '2/2 passed',
    'both stories passed',
  );

  await page.getByRole('button', { name: 'Sign off', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign off this run' });
  await dialog.getByRole('radio', { name: /Approved/ }).check();
  await dialog.getByRole('button', { name: 'Sign off', exact: true }).click();
  await absent(dialog, 'the sign-off dialog');
  assert.deepEqual(
    (
      await onlyCall(
        () =>
          backend.callsTo(
            'POST',
            /^\/delivery-projects\/[^/]+\/qa-runs\/[^/]+\/signoff$/,
          ),
        'Project sign-off',
      )
    ).body,
    { verdict: 'APPROVED' },
  );
  await visible(page.locator('.qa-signoff-banner'), 'the signed-off banner');
}

async function developerRequestsRetest({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Overview');
  await expectRoleBadge(page, 'member');
  const tabs = page.getByRole('tablist', { name: 'Project sections' });
  assert.equal(
    await tabs.getByRole('tab', { name: 'QA Studio' }).count(),
    0,
    'no QA Studio tab for a Developer',
  );
  const states = page.getByRole('list', { name: 'Progress by state' });
  const count = (state: string) =>
    states.getByRole('listitem').filter({ hasText: state });
  await expectText(count('Returned'), '1', 'the story QA failed');
  await expectText(count('Ready for QA'), '1', 'the story QA has yet to check');
  await page.getByRole('button', { name: 'Open the Board' }).click();
  await visible(
    tabs.getByRole('tab', { name: 'Board', selected: true }),
    'the Board tab, opened from the summary',
  );

  const card = boardColumn(page, 'In progress')
    .getByRole('listitem')
    .filter({ hasText: FEATURE.stories[0] });
  await expectText(card, 'QA failed', 'the story QA sent back');
  await card.click();
  const panel = page.getByRole('dialog', { name: FEATURE.stories[0] });
  await visible(
    panel.getByText('The saved card is not offered at checkout.'),
    "QA's note on the failed story",
  );
  await panel.getByLabel('Status').selectOption({ label: 'In QA' });
  await expectText(
    boardColumn(page, 'In QA'),
    FEATURE.stories[0],
    'the story back with QA',
  );
  assert.deepEqual(
    (
      await onlyCall(
        () => backend.callsTo('PATCH', /^\/requirements\/[^/]+\/items\/[^/]+$/),
        'story move',
      )
    ).body,
    { columnId: 'in_qa', expectedRowVersion: 2 },
  );
  assert.equal(
    backend.callsTo('POST', /\/request-retest$/).length,
    0,
    'never the legacy per-repository re-test',
  );
}

async function qaTeamCannotCreate({ page, backend, baseUrl }: JourneyContext) {
  await page.goto(`${baseUrl}/teams`, { waitUntil: 'domcontentloaded' });
  await expectRoleBadge(page, 'qa');
  assert.equal(
    await teamColumnOffersCreate(page),
    false,
    'QA Team cannot create a workspace',
  );
  assert.equal(
    await page.getByTestId('create-workspace-button').count(),
    0,
    'no create-workspace button',
  );

  await visible(page.getByText('Tone Lead').first(), 'the team roster');
  await neverShown(
    backend,
    page.getByRole('button', { name: 'Add member' }),
    'Add member for QA Team',
  );

  await openChecklistsPage(page, baseUrl);
  const row = page
    .locator('button.qa-list-row')
    .filter({ hasText: RELEASE_CHECKLIST.name });
  await visible(row, 'the team checklist');
  await neverShown(
    backend,
    page.getByRole('button', { name: 'New checklist' }),
    'New checklist for QA Team',
  );
  await row.click();
  await expectText(
    page.locator('article.qa-detail .qa-detail__title'),
    RELEASE_CHECKLIST.name,
    'the checklist detail',
  );
  for (const action of ['Edit checklist', 'Share', 'Archive']) {
    await neverShown(
      backend,
      page.getByRole('button', { name: action, exact: true }),
      `${action} for QA Team`,
    );
  }

  await neverShown(
    backend,
    sidebarLink(page, 'Activity'),
    "the sidebar's Activity link for QA Team",
  );
  assert.equal(
    backend.callsTo('GET', /\/activity$/).length,
    0,
    'nothing asked for the activity feed',
  );
  backend.activityForbiddenArmed = true;
  await page.goto(`${baseUrl}/activity`, { waitUntil: 'domcontentloaded' });
  await visible(
    page.getByText('The activity feed is available to group leads.'),
    'the activity access message',
  );
}

async function capabilityAbsentHidesQa({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Overview');
  const tabs = page.getByRole('tablist', { name: 'Project sections' });
  await visible(
    tabs.getByRole('tab', { name: 'Settings' }),
    'the rest of the tab strip',
  );
  assert.deepEqual(
    await tabs.getByRole('tab').allTextContents(),
    ['Overview', 'Audit', 'Settings'],
    "a Product owner's tabs",
  );
  await page.goto(`${baseUrl}/projects/${PROJECT_ID}#hosting`, {
    waitUntil: 'domcontentloaded',
  });
  await visible(
    tabs.getByRole('tab', { name: 'Overview', selected: true }),
    'Overview for a #hosting deep link',
  );

  await tabs.getByRole('tab', { name: 'Audit', exact: true }).click();
  const trail = page.locator('section.audit-trail');
  const rows = trail.locator('tr.audit-trail__row');
  await eventually('two audit rows', async () => (await rows.count()) === 2);
  await expectText(
    rows.nth(0),
    'Requirement added',
    'the newest event, in words',
  );
  await expectText(
    rows.nth(0).locator('.audit-trail__actor'),
    PEOPLE.lead.name,
    'who did it',
  );
  await expectText(
    rows.nth(0).locator('.audit-trail__who small'),
    `@${PEOPLE.lead.login}`,
    'the username that proves who did it',
  );
  await shot(page, 'name-audit');
  assert.equal(
    await rows.nth(0).locator('time').getAttribute('datetime'),
    '2026-10-01T09:00:00.000000+00:00',
  );
  assert.ok(
    await rows.nth(0).locator('time').getAttribute('title'),
    'the exact time on hover',
  );
  await expectText(rows.nth(1), 'Merged', 'the second event');
  await trail.getByRole('button', { name: 'Load more' }).click();
  await eventually(
    'the older page appended',
    async () => (await rows.count()) === 3,
  );
  await expectText(rows.nth(2), 'Repository created', 'the oldest event');
  await expectText(
    rows.nth(2).locator('.audit-trail__actor'),
    'AlphaCI',
    'a system event',
  );
  await absent(
    trail.getByRole('button', { name: 'Load more' }),
    'Load more on the last page',
  );
  const auditCalls = backend.callsTo('GET', /^\/projects\/project-1\/audit$/);
  assert.deepEqual(
    auditCalls.map((call) => [
      call.query.get('limit'),
      call.query.get('before'),
    ]),
    [
      ['50', null],
      ['50', '2026-09-30T09:00:00.123456+00:00'],
    ],
    'the cursor goes back unchanged',
  );
  await expectText(
    trail.locator('.audit-trail__sync'),
    "Couldn't reach GitHub just now",
    'the GitHub sync line',
  );
  await trail.getByRole('button', { name: 'Sync now' }).click();
  await eventually(
    'the sync request',
    () =>
      backend.callsTo('POST', /^\/projects\/project-1\/audit\/sync$/).length ===
      1,
  );
  await eventually(
    'the first page re-read',
    async () => (await rows.count()) === 2,
  );
  await expectText(
    trail.locator('.audit-trail__sync'),
    'GitHub activity synced',
    'the sync line after a sync',
  );
  await tabs.getByRole('tab', { name: 'Overview', exact: true }).click();
  await eventually(
    'the capability-gated previews request',
    () =>
      backend.callsTo('GET', /^\/projects\/project-1\/previews$/).length > 0,
  );
  for (const hidden of ['Board', 'QA Studio']) {
    await neverShown(
      backend,
      tabs.getByRole('tab', { name: hidden, exact: true }),
      `the ${hidden} tab`,
    );
  }
  await neverShown(
    backend,
    page.getByRole('heading', { name: /Returned by QA/ }),
    'the Returned by QA card',
  );

  const teamsLoadedAt = Date.now();
  await page.goto(`${baseUrl}/teams`, { waitUntil: 'domcontentloaded' });
  await visible(
    page.getByRole('heading', { name: /^Members/ }),
    'the Members section',
  );
  await neverShown(
    backend,
    sidebarLink(page, 'Checklists'),
    "the sidebar's Checklists link",
    teamsLoadedAt,
  );
  await neverShown(
    backend,
    sidebarLink(page, 'Activity'),
    "the sidebar's Activity link",
    teamsLoadedAt,
  );
  await page.goto(`${baseUrl}/activity`, { waitUntil: 'domcontentloaded' });
  await eventually(
    'the /activity page',
    () => new URL(page.url()).pathname === '/activity',
  );
  await visible(
    page.getByRole('heading', { level: 2, name: 'Activity & audit' }),
    'the Activity & audit card',
  );
  await visible(page.getByText('No activity yet'), 'the empty activity feed');
  assert.equal(
    await page.locator('.workflow-page-header').count(),
    0,
    'no hero container on /activity',
  );

  await page.goto(`${baseUrl}/checklists`, { waitUntil: 'domcontentloaded' });
  await visible(
    page.getByText('QA checklists are not switched on for this deployment.'),
    'the checklists-off notice',
  );

  assert.deepEqual(
    backend.calls
      .filter((call) => /qa-/.test(call.path))
      .map((call) => call.path),
    [],
  );
}

async function leadFindsBrokenPipeline({ page, baseUrl }: JourneyContext) {
  await page.goto(`${baseUrl}/home`, { waitUntil: 'domcontentloaded' });
  const row = page.getByRole('link', {
    name: /storefront-web.*CI points at an old AlphaCI address/,
  });
  await visible(row, 'the broken pipeline on Home');
  await shot(page, 'health-home');
  await row.click();
  const panel = page.getByRole('region', { name: 'Health findings' });
  await visible(
    panel.getByText('CI points at an old AlphaCI address'),
    'the finding in Settings',
  );
  await visible(
    panel.getByRole('button', { name: 'Repair', exact: true }),
    'the Repair button',
  );
  await shot(page, 'health-settings');
}

async function developerCannotOpenAdmin({ page, baseUrl }: JourneyContext) {
  await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
  await visible(
    page.getByRole('heading', { name: 'Only admins can open this page' }),
    'why the page is closed',
  );
  assert.equal(
    await page.getByRole('navigation', { name: 'Admin pages' }).count(),
    0,
    'no Admin tabs for a Developer',
  );
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await eventually('Home', () => new URL(page.url()).pathname === '/home');
}

async function superAdminSeesInstances({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
  const tabs = page.getByRole('navigation', { name: 'Admin pages' });
  await tabs.getByRole('link', { name: 'Instances' }).click();
  await visible(
    page.getByRole('heading', { name: '2 of 3 working' }),
    'how many instances work',
  );
  const rows = page.locator('.admin-instances__list > li');
  await expectText(rows.first(), 'Not answering', 'the problem comes first');
  await rows.first().getByText('Down 2 times').click();
  await shot(page, 'instances');

  await page.getByLabel('Name').fill('New client');
  await page.getByLabel('Address').fill('new-client.example.com');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await visible(
    page.getByText('New client is on the list.'),
    'the new instance',
  );
  assert.equal(backend.instances.length, 4);

  await page.setViewportSize({ width: 390, height: 844 });
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(wide <= 0, `the phone page is ${String(wide)}px too wide`);
  const last = await tabs.getByRole('link').last().boundingBox();
  assert.ok(last && last.x + last.width <= 390, 'every tab fits a phone');
  await shot(page, 'instances-phone');
}

async function superAdminGivesRole({ page, backend, baseUrl }: JourneyContext) {
  await page.goto(`${baseUrl}/admin/users/user-qa`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('button', { name: 'Make super admin' }).click();
  await shot(page, 'super-admin-confirm');
  assert.equal(backend.superAdminIds.size, 0, 'nothing changes before yes');
  await page.getByRole('button', { name: 'Yes, make super admin' }).click();
  await visible(page.getByText('Is now a super admin.'), 'the confirmation');
  assert.ok(backend.superAdminIds.has('user-qa'));
  await shot(page, 'super-admin-on');
}

async function adminOpensEveryPage({ page, backend, baseUrl }: JourneyContext) {
  const tabs = page.getByRole('navigation', { name: 'Admin pages' });
  const open = async (tab: string, settled: Locator) => {
    await tabs.getByRole('link', { name: tab, exact: true }).click();
    await visible(settled, `the ${tab} page`);
    assert.equal(
      await tabs.locator('[aria-current="page"]').textContent(),
      tab,
      `${tab} is the current tab`,
    );
    await shot(page, `admin-${tab.toLowerCase().replaceAll(' ', '-')}`);
  };

  await page.goto(`${baseUrl}/home`, { waitUntil: 'domcontentloaded' });
  await openSidebarPage(page, 'Admin', '/admin');
  await visible(page.getByRole('heading', { name: '2 users' }), 'the users');
  await shot(page, 'admin-users');

  await page.getByRole('link', { name: 'View mia-qa' }).click();
  await visible(page.getByLabel('Global role'), 'the role of the user');
  await visible(page.getByText('Signed off QA run 12'), 'the activity');
  assert.equal(
    await tabs.locator('[aria-current="page"]').textContent(),
    'Users',
    'a user belongs to the Users tab',
  );
  await shot(page, 'admin-user');

  await open('Feedback', page.getByText('Export is empty on Safari'));
  await page.getByRole('button', { name: /^Start review/ }).click();
  await visible(
    page.getByRole('button', { name: /^Mark resolved/ }),
    'the next step of the feedback',
  );
  assert.equal(backend.feedback[0]?.status, 'in_review');
  await open('System', page.getByRole('switch', { name: 'Notifications' }));
  await open(
    'Organizations',
    page.getByRole('heading', { name: 'Add an organization' }),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    '',
    '/users/user-qa',
    '/feedback',
    '/system',
    '/organizations',
  ]) {
    await page.goto(`${baseUrl}/admin${path}`, {
      waitUntil: 'domcontentloaded',
    });
    await visible(
      page.locator('.admin-card').first(),
      `the content of /admin${path}`,
    );
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.ok(wide <= 0, `/admin${path} is ${String(wide)}px too wide`);
    const last = await tabs.getByRole('link').last().boundingBox();
    assert.ok(
      last && last.x + last.width <= 390,
      `every tab of /admin${path} fits`,
    );
    await shot(page, `admin-phone${path.replaceAll('/', '-')}`);
  }
}

async function adminAddsGithubOrganization({ page, baseUrl }: JourneyContext) {
  await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: 'Organizations' }).click();
  const main = page.getByRole('listitem').filter({ hasText: 'storefront-hq' });
  await visible(main.getByText('Connected'), 'the main organization');
  await shot(page, 'organizations');

  const name = page.getByLabel('Organization name');
  await name.fill('client a');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await visible(
    page.getByText('Enter the name as it shows in github.com/name.'),
    'why the name was refused',
  );

  await name.fill('https://github.com/client-a');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const added = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: 'client-a', exact: true }) });
  await visible(added.getByText('Limited access'), 'the added organization');
  assert.equal(
    await main.getByRole('button', { name: /^Remove/ }).count(),
    0,
    'the main organization has no Remove',
  );
  await shot(page, 'organizations-added');
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 0, `the phone page is ${String(overflow)}px too wide`);
  await shot(page, 'organizations-phone');
}

async function adminSwitchesNotifications({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/admin/system`, {
    waitUntil: 'domcontentloaded',
  });
  const control = page.getByRole('switch', { name: 'Notifications' });
  await visible(control, 'the Notifications switch');
  assert.equal(await control.getAttribute('aria-checked'), 'false');
  await shot(page, 'system-off');
  await control.click();
  await eventually(
    'the switch to be on',
    async () => (await control.getAttribute('aria-checked')) === 'true',
  );
  assert.equal(backend.notificationsOn, true);
  await shot(page, 'system-on');
}

async function developerChoosesName({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/settings`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Edit name' }).click();
  await shot(page, 'name-edit');
  await page.getByLabel('Name', { exact: true }).fill('Miguel Santos');
  await page.getByRole('button', { name: 'Save' }).click();
  await visible(
    page.getByRole('heading', { name: 'Miguel Santos' }),
    'the new name in Settings',
  );
  await expectText(
    page.locator('.sidebar-identity'),
    'Miguel Santos',
    'the new name in the left panel',
  );
  assert.deepEqual(
    (
      await onlyCall(
        () => backend.callsTo('PATCH', /^\/auth\/profile$/),
        'profile change',
      )
    ).body,
    { name: 'Miguel Santos' },
  );
  await shot(page, 'name-saved');

  await openProjectTab(page, baseUrl, 'Board');
  await boardColumn(page, 'To do').getByRole('listitem').first().click();
  const story = page.getByRole('dialog', { name: FEATURE.stories[0] });
  await story.getByLabel('Assigned to').selectOption('Miguel Santos');
  await onlyCall(
    () => backend.callsTo('PATCH', /^\/requirements\/[^/]+\/items\/[^/]+$/),
    'story assignment',
  );
  await expectText(
    story.locator('.story-fact__shown', { hasText: 'Miguel' }),
    'Miguel Santos',
    'the new name on the story',
  );
  await shot(page, 'name-board');
}

async function leadSwitchesRepositories({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/workflows`, { waitUntil: 'domcontentloaded' });
  await expectRoleBadge(page, 'lead');
  const storefront = page.locator('li.pf-card').filter({
    has: page.locator('.pf-card__name', { hasText: /^storefront$/ }),
  });
  await storefront.locator('a.pf-card__open').click();
  await eventually(
    'the storefront frontend page',
    () => new URL(page.url()).pathname === `/projects/${PROJECT_ID}`,
  );

  await expectText(
    page.locator('.app-strip-title'),
    'storefront',
    'the Project title',
  );
  await eventually("the frontend repository's clone address", async () =>
    (await page.getByLabel('HTTPS clone URL').inputValue()).includes(
      'tone/storefront-web',
    ),
  );
  const tabs = page.getByRole('tablist', { name: 'Project sections' });
  await visible(tabs, 'the sections');
  await neverShown(
    backend,
    page.getByRole('button', { name: /^Repository: / }),
    'the repository picker for a Team lead',
  );
  assert.equal(
    await page.getByRole('link', { name: 'Manage project' }).count(),
    0,
    'no Manage project for a Team lead',
  );

  await tabs.getByRole('tab', { name: 'Board', exact: true }).click();
  await visible(
    page.getByRole('heading', { name: 'Start with a Feature' }),
    "the Project's Board",
  );

  await page.goto(
    `${baseUrl}/workflows?group=${WORKSPACE.id}&project=${STOREFRONT_FOLDER}`,
    { waitUntil: 'domcontentloaded' },
  );
  await expectText(
    page.locator('.app-strip-title'),
    'storefront',
    'the Project detail',
  );
  const chips = page.locator('.pf-repo .pf-chip');
  await eventually(
    'both repository chips',
    async () => (await chips.count()) === 2,
  );
  assert.equal(
    await chips.filter({ hasText: 'storefront-web' }).getAttribute('href'),
    `/projects/${PROJECT_ID}`,
    'the frontend chip opens its page',
  );
  assert.equal(
    await page
      .locator('.pf-repo a.pf-chip')
      .filter({ hasText: 'orders-api' })
      .count(),
    0,
    'the backend chip is not a link',
  );
  assert.equal(
    backend.callsTo('GET', /^\/projects\/project-2\/overview$/).length,
    0,
    'the backend page was never opened',
  );

  await page.goto(
    `${baseUrl}/teams?workspace=${WORKSPACE.id}&section=projects&project=${STOREFRONT_FOLDER}`,
    { waitUntil: 'domcontentloaded' },
  );
  await eventually('the old /teams link to be forwarded to /workflows', () => {
    const url = new URL(page.url());
    return (
      url.pathname === '/workflows' &&
      url.searchParams.get('project') === STOREFRONT_FOLDER
    );
  });
  await expectText(
    page.locator('.app-strip-title'),
    'storefront',
    'the Project detail opened by the old link',
  );
}

async function leadOrganisesProjects({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/teams`, { waitUntil: 'domcontentloaded' });
  await expectRoleBadge(page, 'lead');
  assert.equal(
    await page.getByRole('tablist', { name: 'Team sections' }).count(),
    0,
    'no team section rail',
  );
  await visible(sidebarLink(page, 'Projects'), "the sidebar's Projects link");
  assert.equal(
    await sidebarLink(page, 'Checklists').count(),
    0,
    'no Checklists entry in the sidebar',
  );
  await openSidebarPage(page, 'Projects', '/workflows');

  const heading = page.locator('.current-projects-title');
  await expectText(
    heading,
    /Projects\s*2/,
    'the Projects heading with its count',
  );
  assert.equal(
    await page.locator("#main-content [aria-haspopup='listbox']").count(),
    0,
    'no team dropdown on the page',
  );

  const cards = page.locator('li.pf-card');
  await eventually(
    'two Project cards',
    async () => (await cards.count()) === 2,
  );
  assert.deepEqual(await page.locator('.pf-card__name').allTextContents(), [
    'loyalty',
    'storefront',
  ]);
  const storefront = cards.filter({
    has: page.locator('.pf-card__name', { hasText: /^storefront$/ }),
  });
  assert.equal(
    await cards.locator('.pf-chip').count(),
    0,
    'no repository chips on the cards',
  );
  await expectText(
    storefront.locator('.pf-card__meta'),
    '2 repositories',
    'the storefront repository count',
  );
  await expectText(
    storefront.locator('.pf-card__meta'),
    '1 requirement',
    'the storefront requirement count',
  );
  const loyalty = cards.filter({
    has: page.locator('.pf-card__name', { hasText: /^loyalty$/ }),
  });
  await expectText(loyalty, '0 repositories', 'the empty loyalty Project');
  assert.equal(
    await page.locator('.pf-unfiled').count(),
    0,
    'every repository is filed',
  );

  assert.equal(
    await page.getByTestId('create-project-button').count(),
    1,
    'one Create project',
  );
  assert.equal(
    await page.getByRole('button', { name: 'New Project' }).count(),
    0,
    'no separate New Project button',
  );
  assert.equal(
    await page.locator('a.pf-card__add').count(),
    0,
    'no Add repository on the cards',
  );
  await page.getByTestId('create-project-button').click();
  const newDialog = page.getByRole('dialog', { name: 'New Project' });
  await newDialog.getByPlaceholder('checkout').fill('payments');
  await newDialog.getByRole('button', { name: 'Create Project' }).click();
  await absent(newDialog, 'the New Project dialog');
  const create = await onlyCall(
    () => backend.callsTo('POST', /^\/groups\/ws-checkout\/projects$/),
    'Project create',
  );
  assert.deepEqual(create.body, { name: 'payments' });
  await eventually(
    'the new Project in the list',
    async () => (await cards.count()) === 3,
  );
  await expectText(heading, /Projects\s*3/, 'the heading count after creating');

  assert.equal(
    await storefront.locator('a.pf-card__open').getAttribute('href'),
    `/projects/${PROJECT_ID}`,
  );
  assert.equal(
    await loyalty.locator('a.pf-card__open').count(),
    0,
    'an empty Project has no page to open',
  );

  await storefront.getByRole('button', { name: 'Manage storefront' }).click();
  await expectText(
    page.locator('.app-strip-title'),
    'storefront',
    'the Project detail title',
  );
  assert.equal(
    await page
      .getByRole('link', { name: 'Open PO Studio' })
      .getAttribute('href'),
    `/projects/${PROJECT_ID}#po`,
  );
  assert.equal(
    await page.getByRole('link', { name: 'Add repository' }).count(),
    0,
    'no Add repository for a Product owner',
  );

  assert.equal(
    await page
      .getByRole('link', { name: 'Open the Board' })
      .getAttribute('href'),
    `/projects/${PROJECT_ID}#board`,
    'the stories are on the Board',
  );
  assert.equal(
    await page.locator('.pf-attach').count(),
    0,
    'no checklist attach',
  );
  assert.equal(
    backend.callsTo('PATCH', /^\/qa-checklists\/[^/]+\/projects$/).length,
    0,
    'never a repository share',
  );

  backend.moveConflictArmed = true;
  const foldersReads = () =>
    backend.callsTo('GET', /^\/groups\/ws-checkout\/project-folders$/).length;
  const readsBefore = foldersReads();
  await page
    .getByRole('button', { name: 'Move orders-api to another Project' })
    .click();
  const moveDialog = page.getByRole('dialog', { name: 'Move orders-api' });
  await moveDialog.getByRole('radio', { name: /loyalty/ }).check();
  await moveDialog.getByRole('button', { name: 'Move repository' }).click();
  await expectText(
    moveDialog.getByRole('alert'),
    'This repository was moved by someone else. Refresh and try again.',
    'the conflict message',
  );
  await eventually(
    'the explorer to refetch after the conflict',
    () => foldersReads() > readsBefore,
  );
  assert.equal(backend.expectedErrors.length, 1, 'exactly the armed 409');
  await moveDialog.getByRole('button', { name: 'Cancel' }).click();
  await absent(moveDialog, 'the move dialog');
  await eventually(
    'orders-api to have left storefront',
    async () =>
      (await page
        .getByRole('button', { name: 'Move orders-api to another Project' })
        .count()) === 0,
  );

  await page
    .getByRole('button', { name: 'Move storefront-web to another Project' })
    .click();
  const secondMove = page.getByRole('dialog', { name: 'Move storefront-web' });
  await secondMove.getByRole('radio', { name: /loyalty/ }).check();
  await secondMove.getByRole('button', { name: 'Move repository' }).click();
  await absent(secondMove, 'the second move dialog');
  const move = backend.callsTo('POST', /^\/repositories\/repo-web\/move$/);
  assert.equal(move.length, 1);
  assert.deepEqual(move[0].body, { deliveryProjectId: LOYALTY_FOLDER });
  const notice = page.locator('.pf-notice');
  await expectText(
    notice,
    'Moved storefront-web to loyalty. storefront has no repositories now.',
    'the emptied-Project notice',
  );

  await notice.getByRole('button', { name: 'Archive storefront' }).click();
  await expectText(notice, 'Archived storefront.', 'the archive confirmation');
  await onlyCall(
    () =>
      backend.callsTo(
        'POST',
        new RegExp(`^/delivery-projects/${STOREFRONT_FOLDER}/archive$`),
      ),
    'Project archive',
  );
  await eventually(
    'storefront to leave the list',
    async () =>
      (await page.locator('.pf-card__name').allTextContents()).join(',') ===
      'loyalty,payments',
  );
  await expectText(
    loyalty.locator('.pf-card__meta'),
    '2 repositories',
    'loyalty now holds both repositories',
  );

  await loyalty.getByRole('button', { name: 'Manage loyalty' }).click();
  await expectText(
    page.locator('.app-strip-title'),
    'loyalty',
    'the loyalty detail',
  );
  assert.equal(
    await page.getByRole('link', { name: 'Add repository' }).count(),
    0,
    'no Add repository in the detail',
  );

  await page.goto(`${baseUrl}/workflows?tab=setup&group=${WORKSPACE.id}`, {
    waitUntil: 'domcontentloaded',
  });
  await visible(
    page.getByText('Developers create repositories inside a Project.'),
    'the Product owner note in the wizard',
  );
  assert.equal(
    await page.locator('#project-type-select').count(),
    0,
    'no wizard for a Product owner',
  );
  assert.equal(
    backend.callsTo('POST', /^\/projects$/).length,
    0,
    'nothing was created',
  );
}

async function developerAddsRepositoryToProject({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(`${baseUrl}/workflows`, { waitUntil: 'domcontentloaded' });
  await expectRoleBadge(page, 'member');
  const cards = page.locator('li.pf-card');
  await eventually(
    'two Project cards',
    async () => (await cards.count()) === 2,
  );
  await neverShown(
    backend,
    page.getByTestId('create-project-button'),
    'Create project for a Developer',
  );

  const storefront = cards.filter({
    has: page.locator('.pf-card__name', { hasText: /^storefront$/ }),
  });
  const add = storefront.getByRole('link', {
    name: 'Add repository to storefront',
  });
  assert.equal(
    await add.getAttribute('href'),
    `/workflows?tab=setup&group=${WORKSPACE.id}&project=${STOREFRONT_FOLDER}`,
  );
  assert.equal(
    await storefront.locator('a.pf-card__open a').count(),
    0,
    'never nested inside the card link',
  );

  const loyalty = cards.filter({
    has: page.locator('.pf-card__name', { hasText: /^loyalty$/ }),
  });
  await loyalty.getByRole('button', { name: 'Manage loyalty' }).click();
  await expectText(
    page.locator('.app-strip-title'),
    'loyalty',
    'the loyalty detail',
  );
  await page
    .locator('.pf-detail__actions')
    .getByRole('link', { name: 'Add repository' })
    .click();
  await eventually('the wizard URL to carry ?group= and ?project=', () => {
    const url = new URL(page.url());
    return (
      url.pathname === '/workflows' &&
      url.searchParams.get('group') === WORKSPACE.id &&
      url.searchParams.get('project') === LOYALTY_FOLDER
    );
  });
  await expectText(
    page.getByTestId('setup-target-project'),
    `Project: ${WORKSPACE.name} / loyalty`,
    'the wizard Project line',
  );
  assert.ok(
    backend.callsTo('GET', new RegExp(`^/delivery-projects/${LOYALTY_FOLDER}$`))
      .length > 0,
    'the wizard Project lookup',
  );

  await page.goto(`${baseUrl}/workflows?tab=setup&group=${WORKSPACE.id}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.locator('#project-type-select').selectOption('nextjs-app');
  const choice = page.getByTestId('setup-project-choice');
  await visible(choice, 'the Project select');
  await visible(
    page.getByText('Choose the Project this repository belongs to.'),
    'the Project prompt',
  );
  assert.equal(
    await page.locator('#project-name').count(),
    0,
    'no free Project name for a Developer',
  );
  assert.equal(
    await page.getByRole('button', { name: 'Existing repository' }).count(),
    0,
    'no existing-repository onboarding for a Developer',
  );
  await eventually(
    'the team Projects in the select',
    async () =>
      (await choice.locator('option').allTextContents()).join(',') ===
      'Select a Project…,loyalty,storefront',
  );
  await page.locator('#repo-name').fill('loyalty-web');
  const next = page.getByRole('button', { name: /^Continue/ });
  assert.equal(await next.isDisabled(), true, 'Continue waits for the Project');
  await choice.selectOption({ label: 'loyalty' });
  assert.equal(
    await next.isDisabled(),
    false,
    'Continue once the Project is chosen',
  );
  assert.equal(
    backend.callsTo('POST', /^\/projects$/).length,
    0,
    'nothing was created',
  );
}

async function developerWaitsForFirstFeature({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  const note = 'Waiting for your Product owner to add the first Feature.';
  await page.goto(`${baseUrl}/workflows`, { waitUntil: 'domcontentloaded' });
  await expectRoleBadge(page, 'member');
  const cards = page.locator('li.pf-card');
  await eventually(
    'two Project cards',
    async () => (await cards.count()) === 2,
  );
  const loyalty = cards.filter({
    has: page.locator('.pf-card__name', { hasText: /^loyalty$/ }),
  });
  const storefront = cards.filter({
    has: page.locator('.pf-card__name', { hasText: /^storefront$/ }),
  });

  assert.equal(
    await storefront
      .getByRole('link', { name: 'Add repository to storefront' })
      .getAttribute('href'),
    `/workflows?tab=setup&group=${WORKSPACE.id}&project=${STOREFRONT_FOLDER}`,
  );
  await neverShown(
    backend,
    loyalty.getByLabel('Add repository to loyalty', { exact: true }),
    'Add repository on a card without Features',
  );
  assert.equal(
    await loyalty.getByText(note, { exact: true }).count(),
    0,
    'the card hides the waiting message',
  );
  assert.equal(
    await page
      .getByText('Add a Feature so Developers can add repositories.')
      .count(),
    0,
    'no nudge for a Developer',
  );

  await loyalty.getByRole('button', { name: 'Manage loyalty' }).click();
  await expectText(
    page.locator('.app-strip-title'),
    'loyalty',
    'the loyalty detail',
  );
  assert.equal(
    await page
      .locator('.pf-detail__actions')
      .getByRole('button', { name: 'Add repository' })
      .getAttribute('aria-disabled'),
    'true',
  );
  await expectText(
    page.locator('.pf-empty-folder'),
    note,
    'the empty repository list',
  );

  await page.goto(`${baseUrl}/workflows?tab=setup&group=${WORKSPACE.id}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.locator('#project-type-select').selectOption('nextjs-app');
  const choice = page.getByTestId('setup-project-choice');
  await eventually(
    'the team Projects in the select',
    async () =>
      (await choice.locator('option').allTextContents()).join(',') ===
      'Select a Project…,loyalty (no Features yet),storefront',
  );
  assert.equal(
    await choice
      .locator('option', { hasText: 'loyalty (no Features yet)' })
      .isDisabled(),
    true,
    'loyalty cannot be picked',
  );

  await page.goto(
    `${baseUrl}/workflows?tab=setup&group=${WORKSPACE.id}&project=${LOYALTY_FOLDER}`,
    { waitUntil: 'domcontentloaded' },
  );
  await page.locator('#project-type-select').selectOption('nextjs-app');
  await expectText(
    page.getByTestId('setup-project-blocker'),
    note,
    'the wizard blocker for a linked Project',
  );
  await page.locator('#repo-name').fill('loyalty-web');
  assert.equal(
    await page.getByRole('button', { name: /^Continue/ }).isDisabled(),
    true,
    'Create can never be reached',
  );

  backend.seedRequirement(LOYALTY_FOLDER, {
    kind: 'functional',
    name: 'Points on every order',
    items: [{ title: 'As a shopper, I earn points' }],
  });

  await page.goto(`${baseUrl}/workflows`, { waitUntil: 'domcontentloaded' });
  const unblocked = loyalty.getByRole('link', {
    name: 'Add repository to loyalty',
  });
  await visible(unblocked, 'Add repository on loyalty, now a link');
  assert.equal(await loyalty.getByText(note).count(), 0, 'the reason is gone');
  await unblocked.click();
  await eventually(
    'the wizard URL to carry ?project=',
    () => new URL(page.url()).searchParams.get('project') === LOYALTY_FOLDER,
  );
  await page.locator('#project-type-select').selectOption('nextjs-app');
  await page.locator('#repo-name').fill('loyalty-web');
  assert.equal(
    await page.getByTestId('setup-project-blocker').count(),
    0,
    'no blocker once the Feature exists',
  );
  assert.equal(
    await page.getByRole('button', { name: /^Continue/ }).isDisabled(),
    false,
    'the Developer goes ahead',
  );
  assert.equal(
    backend.callsTo('POST', /^\/projects$/).length,
    0,
    'nothing was created',
  );
}

function promotionCard(page: Page) {
  return {
    chip: page.locator('button.qa-promo-chip'),
    popover: page.locator('.qa-promo-pop'),
    merge: page.locator('button.qa-promo__merge'),
  };
}

async function chipSays(chip: Locator, expected: string, description: string) {
  await eventually(
    `${description} to say ${expected}`,
    async () =>
      (await chip.count()) > 0 &&
      (await chip.getAttribute('aria-label')) === expected,
  );
}

async function leadMergesToMain({ page, backend, baseUrl }: JourneyContext) {
  await openStudio(page, baseUrl, 'PO Studio');
  await expectRoleBadge(page, 'lead');
  const { chip, popover, merge } = promotionCard(page);
  await chipSays(chip, 'Not ready for production', 'the not-ready chip');
  assert.equal(
    await merge.isDisabled(),
    true,
    'Merge to main is disabled while not eligible',
  );
  await chip.click();
  await expectText(
    popover.locator('.qa-promo__reasons'),
    '2 items are waiting for the Product owner to pass them',
    'the server reason',
  );
  await page.keyboard.press('Escape');

  const check = page
    .locator('.qa-studio__run')
    .getByRole('region', { name: 'Your check' });
  await expectText(check, '0 of 2 passed by you', "the Product owner's check");

  for (const story of FEATURE.stories)
    await check
      .getByRole('group', { name: `Your decision on ${story}` })
      .getByRole('button', { name: 'Pass' })
      .click();
  await expectText(check, '2 of 2 passed by you', 'every item passed');
  const decisions = backend.callsTo(
    'PATCH',
    /^\/delivery-projects\/[^/]+\/qa-runs\/[^/]+\/items\/[^/]+\/acceptance$/,
  );
  assert.equal(decisions.length, 2, 'one decision per item');
  assert.deepEqual(decisions[0].body, {
    decision: 'passed',
    expectedRowVersion: 1,
  });

  await chipSays(chip, 'Ready for production', 'the ready chip');
  assert.equal(
    await merge.isDisabled(),
    false,
    'Merge to main is enabled once eligible',
  );

  await merge.click();
  const confirm = page.getByRole('dialog', {
    name: 'Merge tone/storefront-web into main?',
  });
  await visible(confirm, 'the merge confirmation');
  assert.equal(
    backend.callsTo('POST', /\/qa\/promotion\/merge$/).length,
    0,
    'nothing merged before confirming',
  );
  await confirm.getByRole('button', { name: 'Merge to main' }).click();
  await absent(confirm, 'the merge confirmation');
  assert.deepEqual(
    (
      await onlyCall(
        () => backend.callsTo('POST', /\/qa\/promotion\/merge$/),
        'merge',
      )
    ).body,
    {},
    'the merge sends no body: the server picks the commit and the PR',
  );
  const outcome = page.locator('.qa-promo-outcome');
  await expectText(outcome, 'Merged into main', 'the merged outcome');
  await eventually('Merge to main disabled after the merge', () =>
    merge.isDisabled(),
  );
  const whyId = await merge.getAttribute('aria-describedby');
  assert.ok(whyId, 'the disabled button is described by its reason');
  await expectText(
    page.locator(`[id="${whyId}"]`),
    'uat @ 9f8e7d6 is already merged into main.',
    'the delivered repository',
  );
}

async function leadMergeRefused({ page, backend, baseUrl }: JourneyContext) {
  await openStudio(page, baseUrl, 'PO Studio');
  const { chip, merge } = promotionCard(page);
  await chipSays(chip, 'Ready for production', 'the ready chip');
  await merge.click();
  const confirm = page.getByRole('dialog', {
    name: 'Merge tone/storefront-web into main?',
  });
  await confirm.getByRole('button', { name: 'Merge to main' }).click();
  await absent(confirm, 'the merge confirmation');
  const outcome = page.locator('.qa-studio__run .qa-promo-outcome');
  await expectText(
    outcome.locator('.qa-promo-outcome__title'),
    'GitHub refused the merge',
    'the refusal title',
  );
  assert.equal(
    await textOf(outcome.locator('blockquote')),
    GITHUB_REFUSAL,
    "GitHub's refusal, verbatim",
  );
  await expectText(
    outcome,
    'A reviewer must approve the pull request',
    'the unblock hint',
  );
  await absent(outcome.locator('.qa-promo__pr'), 'the pull request');
  await absent(outcome.locator('a'), 'any link out of the refusal');
  await onlyCall(
    () => backend.callsTo('POST', /\/qa\/promotion\/merge$/),
    'merge request',
  );
  assert.equal(
    await merge.isDisabled(),
    false,
    'still mergeable once GitHub allows it',
  );
}

async function adminUsesPhone({ page, backend, baseUrl }: JourneyContext) {
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = async (name: string) =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `${name} does not scroll sideways`,
    );
  const inView = async (target: Locator, name: string) => {
    await visible(target, name);
    const box = await target.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 390, `${name} fits`);
  };

  await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
  const person = page.locator('tbody tr').filter({ hasText: 'mia-qa' });
  await inView(person.getByText('QA Team'), 'the role of a user');
  await inView(person.getByRole('link', { name: 'View mia-qa' }), 'View');
  await inView(page.getByRole('button', { name: 'Search' }), 'Search');
  await fits('Admin');
  await shot(page, 'ae-admin');

  await page.goto(
    `${baseUrl}/workflows?group=${WORKSPACE.id}&project=${STOREFRONT_FOLDER}`,
    { waitUntil: 'domcontentloaded' },
  );
  const more = page.getByRole('button', { name: 'More actions' });
  const rename = page.getByRole('button', { name: 'Rename Project' });
  await inView(more, 'More actions');
  assert.equal(await rename.isVisible(), false, 'Rename waits under More');
  await shot(page, 'ae-project');
  await more.click();
  await inView(rename, 'Rename Project');
  await fits('The Project page');
  await shot(page, 'ae-project-open');

  backend.workspaceRuns = [
    {
      id: 1,
      name: 'Storefront pipeline',
      displayTitle: 'feat: a long commit title that would push its state away',
      headBranch: 'dev',
      headSha: UAT_SHA,
      workflowPath: '.github/workflows/ci.yml',
      event: 'push',
      status: 'completed',
      conclusion: 'failure',
      runNumber: 1,
      runAttempt: 1,
      htmlUrl: 'https://github.com/tone/storefront-web/actions/runs/1',
      actor: 'a-developer-with-a-long-name',
      createdAt: ago(30 * MINUTE),
      updatedAt: ago(20 * MINUTE),
    },
  ];
  await openProjectTab(page, baseUrl, 'Pipeline');
  await inView(page.locator('.pipe-pick__state').first(), 'the state of a run');
  await fits('Pipeline');
  await shot(page, 'ae-pipeline');
}

async function adminWalksProjectTabs({ page, baseUrl }: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Pipeline');
  await expectRoleBadge(page, 'admin');
  await visible(page.getByText('No runs yet'), 'the empty pipeline');

  const picker = page.getByRole('button', {
    name: 'Repository: storefront-web',
  });
  await picker.click();
  const sibling = page
    .getByRole('navigation', { name: 'Repositories in storefront' })
    .getByRole('link', { name: /orders-api/ });
  await visible(sibling, 'the other repository');
  assert.equal(
    await sibling.getAttribute('href'),
    '/projects/project-2#pipeline',
    'it opens on the same tab',
  );
  await page.keyboard.press('Escape');
  await absent(sibling, 'the repository list');
  const strip = page.locator('.project-tabs');
  assert.ok(
    await strip.evaluate((el) => el.scrollWidth <= el.clientWidth),
    'every tab fits without scrolling',
  );

  await openProjectTab(page, baseUrl, 'Hosting');
  await visible(
    page.getByRole('heading', { name: 'Host this repository' }),
    'the hosting setup',
  );
  await visible(
    page.getByRole('button', { name: 'Create service' }).first(),
    'a hosting target to create',
  );

  await openProjectTab(page, baseUrl, 'Audit');
  await visible(page.getByText('Requirement added'), 'an audit event');

  await page.goto(`${baseUrl}/settings`, { waitUntil: 'domcontentloaded' });
  const account = page.locator('main');
  await expectText(account, `@${PEOPLE.admin.login}`, 'the account login');
  await expectText(account, PEOPLE.admin.email, 'the account email');
}

function boardColumn(page: Page, name: string): Locator {
  return page.getByRole('region', { name, exact: true });
}

async function qaDownloadsMobileBuild({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.setViewportSize({ width: 390, height: 844 });
  await openProjectTab(page, baseUrl, 'Overview');
  const card = page.getByRole('region', { name: 'Mobile builds' });
  const download = card.getByRole('button', { name: /^Download the UAT APK/ });
  await visible(download, 'the UAT download on a phone');
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    'the phone page does not scroll sideways',
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await expectText(card, 'No build yet', 'Production without a build');
  assert.equal(
    await card.getByText('Not connected').count(),
    3,
    'Google Play is not connected for any environment',
  );
  await neverShown(
    backend,
    card.getByRole('button', { name: 'Set up builds' }),
    'Set up builds for QA',
  );
  await download.click();
  await eventually(
    'the APK address to open',
    async () => page.url() === `${PREVIEW_ORIGIN}/storefront.apk`,
  );
}

function mobileAppUnderTest(state: 'ready' | 'building'): QaMobileAppsResponse {
  const build = MOBILE_READY.builds[0];
  return {
    apps: [
      {
        projectId: PROJECT_ID,
        repoFullName: 'tone/storefront-mobile',
        commitSha: UAT_SHA,
        state,
        build: {
          ...build,
          commitSha: state === 'ready' ? UAT_SHA : 'e'.repeat(40),
        },
      },
    ],
    approvalHold:
      state === 'ready'
        ? null
        : 'The APK of storefront-mobile is still building. Approve once it is ready.',
  };
}

function seedMobileQa(state: 'ready' | 'building'): QaMockBackend {
  const backend = new QaMockBackend('qa');
  backend.mobileBuilds = MOBILE_READY;
  backend.mobileApps = mobileAppUnderTest(state);
  backend.seedRequirement(STOREFRONT_FOLDER, {
    kind: 'functional',
    name: FEATURE.name,
    items: FEATURE.stories.map((title) => ({ title, progress: 'done' })),
  });
  return backend;
}

async function qaTestsMobileApp({ page, backend, baseUrl }: JourneyContext) {
  await page.setViewportSize({ width: 390, height: 844 });
  await openProjectTab(page, baseUrl, 'QA Studio');
  const apps = page.getByRole('region', { name: 'Mobile apps under test' });
  await expectText(apps, 'A newer build is running', 'the older APK');
  await page.getByRole('button', { name: 'Start QA testing' }).click();
  for (const position of [1, 2])
    await page
      .getByRole('combobox', { name: `Verification of item ${position}` })
      .selectOption('passed');
  await expectText(
    page.locator('.qa-studio__run'),
    '2/2 passed',
    'both stories passed',
  );
  const box = async (selector: string) => {
    const found = await page.locator(selector).boundingBox();
    assert.ok(found, `${selector} is drawn`);
    return found;
  };
  const card = await box('.qa-app');
  assert.ok(
    (await box('.qa-studio__run')).y >= card.y + card.height,
    'the checklist follows under the build on a phone',
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    'the phone page does not scroll sideways',
  );
  await shot(page, 'ac-phone-building');

  const dialog = page.getByRole('dialog', { name: 'Sign off this run' });
  const approved = dialog.getByRole('radio', { name: /Approved/ });
  await page.getByRole('button', { name: 'Sign off', exact: true }).click();
  await expectText(dialog, 'is still building', 'why approval waits');
  assert.ok(await approved.isDisabled(), 'Approved waits for the APK');

  backend.mobileApps = mobileAppUnderTest('ready');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openProjectTab(page, baseUrl, 'QA Studio');
  await expectText(apps, 'This is the build you are testing', 'the new APK');
  await visible(
    page.getByRole('img', { name: 'QR code of this page' }),
    'the QR code on a desktop',
  );
  assert.ok(
    (await box('.qa-studio__run')).x > (await box('.qa-app')).x,
    'the checklist is beside the build on a desktop',
  );
  await shot(page, 'ac-desktop-ready');
  await page.setViewportSize({ width: 1384, height: 800 });
  const code = await box('.qa-apps__qr-code');
  assert.ok(
    code.y < (await box('.qa-app')).y + 40 && code.width >= 120,
    'the QR code stays beside the build in a smaller window',
  );
  await shot(page, 'ac-laptop-ready');
  await page.getByRole('button', { name: 'Sign off', exact: true }).click();
  await approved.check();
  await dialog.getByRole('button', { name: 'Sign off', exact: true }).click();
  await visible(page.locator('.qa-signoff-banner'), 'the signed-off banner');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, 'ac-phone-ready');

  await apps.getByRole('button', { name: /^Download APK of/ }).click();
  await eventually(
    'the APK address to open',
    async () => page.url() === `${PREVIEW_ORIGIN}/storefront.apk`,
  );
}

async function qaSwitchesToMobileApp({ page, baseUrl }: JourneyContext) {
  await openProjectTab(page, baseUrl, 'QA Studio');
  const choice = page.getByRole('group', { name: 'What to test' });
  const apps = page.getByRole('region', { name: 'Mobile apps under test' });
  await visible(choice, 'the choice of what to test');
  await absent(apps, 'the mobile app before it is chosen');
  await choice.getByRole('button', { name: 'Mobile app' }).click();
  await visible(apps, 'the mobile app');
  await shot(page, 'ad-mobile-app');
  await choice.getByRole('button', { name: 'Website' }).click();
  await absent(apps, 'the mobile app after the website is chosen');
}

async function developerSetsUpMobileBuilds({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Overview');
  const card = page.getByRole('region', { name: 'Mobile builds' });
  await expectText(card, 'ANDROID_APPLICATION_ID', 'the settings to fill in');
  const source = card.getByLabel('Start dev from');
  await source.selectOption('test');
  await eventually(
    'the chosen branch',
    async () =>
      (await source.isEnabled()) && (await source.inputValue()) === 'test',
  );
  await card.getByLabel('App to build').selectOption('hope-card');
  await expectText(card, 'app.config.ts must read', 'what the app must change');
  await expectText(card, 'mobile-pipeline-caller.yml', 'the other workflow');
  await card.getByRole('button', { name: 'Set up builds' }).click();
  await expectText(card, 'Pull request #12', 'the setup pull request');
  const setup = await onlyCall(
    () => backend.callsTo('POST', /\/mobile-builds\/setup$/),
    'mobile setup',
  );
  assert.deepEqual(setup.body, {
    appPath: 'hope-card',
    sourceBranch: 'test',
  });
  await visible(
    card.getByRole('button', { name: 'Open pull request' }),
    'a way to the pull request',
  );
}

async function groupRowsBy(page: Page, choice: string): Promise<void> {
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('button', { name: choice, exact: true }).click();
}

async function developerMovesOnBoard({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  const story = FEATURE.stories[0];
  const card = boardColumn(page, 'To do')
    .getByRole('listitem')
    .filter({ hasText: story });
  await visible(card, 'the first story in To do');
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await neverShown(
    backend,
    page.getByRole('button', { name: /Edit columns|Add story/ }),
    'column and story editing for a Developer',
  );
  await page.keyboard.press('Escape');

  await card.dragTo(boardColumn(page, 'In QA'));
  await expectText(boardColumn(page, 'In QA'), story, 'the story in In QA');
  const move = await onlyCall(
    () => backend.callsTo('PATCH', /^\/requirements\/[^/]+\/items\/[^/]+$/),
    'board move',
  );
  assert.deepEqual(move.body, { columnId: 'in_qa', expectedRowVersion: 1 });

  await boardColumn(page, 'In QA')
    .getByRole('listitem')
    .filter({ hasText: story })
    .click();
  const panel = page.getByRole('dialog', { name: story });
  await panel.getByLabel('Assigned to').selectOption(PEOPLE.member.id);
  await visible(
    boardColumn(page, 'In QA').getByRole('img', {
      name: `Assigned to ${PEOPLE.member.name}`,
    }),
    'the assignee on the card',
  );
  await page.keyboard.press('Escape');
  await absent(panel, 'the story panel');

  await groupRowsBy(page, 'Person');
  const cell = (lane: string, column: string) =>
    page.getByRole('group', { name: `${lane}, ${column}`, exact: true });
  const mine = PEOPLE.member.name;
  await expectText(cell(mine, 'In QA'), story, "the story in its person's row");
  await cell(mine, 'In QA')
    .getByRole('listitem')
    .dragTo(cell(mine, 'In progress'));
  await expectText(
    cell(mine, 'In progress'),
    story,
    'the story moved in its row',
  );
  await groupRowsBy(page, 'Nothing');

  await boardColumn(page, 'Done').hover();
  await page.getByRole('button', { name: 'Fold Done' }).click();
  await page.getByRole('button', { name: /^Unfold Done/ }).click();

  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('button', { name: 'My stories' }).click();
  await absent(
    page.getByRole('button', { name: FEATURE.stories[1] }),
    'a story assigned to nobody',
  );
}

async function leadNamesDevLead({ page, backend, baseUrl }: JourneyContext) {
  await page.goto(
    `${baseUrl}/workflows?group=${WORKSPACE.id}&project=${STOREFRONT_FOLDER}`,
    { waitUntil: 'domcontentloaded' },
  );
  const dev = PEOPLE.member.name;
  await page.getByRole('button', { name: `Make ${dev} the dev lead` }).click();
  await expectText(
    page.locator('.project-members__notice'),
    'is now the dev lead',
    'what changed',
  );
  await visible(
    page.locator('.project-members__kind--dev-lead'),
    'the Dev lead badge',
  );
  const named = await onlyCall(
    () => backend.callsTo('PUT', /^\/delivery-projects\/[^/]+\/dev-lead$/),
    'naming the dev lead',
  );
  assert.deepEqual(named.body, { userId: PEOPLE.member.id });
  await absent(
    page.getByRole('button', { name: `Make ${PEOPLE.qa.name} the dev lead` }),
    'the role for QA',
  );
  await shot(page, 'dev-lead-members');

  await page.getByRole('button', { name: 'Delete Project' }).click();
  const remove = page.getByRole('dialog', { name: /^Delete storefront/ });
  const box = remove.getByRole('checkbox', { name: /GitHub repositories/ });
  const label = remove.getByText('Also delete the GitHub repositories');
  await visible(label, 'the delete options');
  const [boxAt, dialogAt] = [
    await box.boundingBox(),
    await remove.boundingBox(),
  ];
  assert.ok(boxAt && dialogAt && boxAt.width < 24, 'the box is a small square');
  assert.ok(
    boxAt.x - dialogAt.x < 60,
    'the box sits at the left, by its label',
  );
  await shot(page, 'delete-project');
}

async function devLeadReviews({ page, backend, baseUrl }: JourneyContext) {
  await page.goto(`${baseUrl}/home`, { waitUntil: 'domcontentloaded' });
  const waiting = page.getByRole('region', { name: 'Waiting for your review' });
  await expectText(waiting, FEATURE_PR.title, 'the pull request on Home');
  await shot(page, 'dev-lead-home');
  await waiting.getByRole('link').click();

  await page
    .getByRole('button', { name: new RegExp(FEATURE_PR.title) })
    .click();
  const review = page.getByRole('region', { name: 'Review' });
  await expectText(review, 'Waiting for your review', 'whose turn it is');
  await absent(review.getByRole('textbox'), 'a note nobody asked for yet');
  await visible(
    page.getByRole('heading', { name: /2 files changed/ }),
    'the changes beside the decision',
  );
  await shot(page, 'dev-lead-review');
  await review.getByRole('button', { name: 'Request changes' }).click();
  const send = review.getByRole('button', { name: 'Send' });
  assert.equal(await send.isDisabled(), true, 'changes need a note');
  await review.getByRole('textbox').fill('Cover the empty cart too.');
  await shot(page, 'dev-lead-changes');
  await send.click();
  await expectText(review, 'You asked for changes', 'the request for changes');

  await review.getByRole('button', { name: 'Approve' }).click();
  await expectText(review, 'You approved this', 'the approval');
  await shot(page, 'dev-lead-approved');
  const calls = backend.callsTo('POST', /\/pull-requests\/12\/review$/);
  assert.deepEqual(
    calls.map((call) => (call.body as PullRequestReviewInput).headSha),
    [UAT_SHA, UAT_SHA],
  );
}

async function adminWaitsForDevLead({ page, baseUrl }: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Pull requests');
  await visible(
    page.getByRole('button', { name: new RegExp(FEATURE_PR.title) }),
    'the pull request in the list',
  );
  await shot(page, 'pull-list');
  await page
    .getByRole('button', { name: new RegExp(FEATURE_PR.title) })
    .click();
  const merge = page.getByRole('region', { name: 'Merge', exact: true });
  await expectText(
    merge,
    `You can merge once ${PEOPLE.member.name} approves`,
    'what the merge waits for',
  );
  await absent(merge.getByText('Ready to merge'), 'Ready to merge');
  await absent(
    merge.getByRole('button', { name: 'Merge', exact: true }),
    'the Merge button',
  );
  await merge.getByRole('button', { name: 'Merge without approval' }).click();
  const past = merge.getByRole('button', { name: 'Merge anyway' });
  assert.equal(await past.isDisabled(), true, 'a reason is needed');
  await shot(page, 'dev-lead-hold');
}

async function leadRenamesAndArchives({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await page.goto(
    `${baseUrl}/workflows?group=${WORKSPACE.id}&project=${STOREFRONT_FOLDER}`,
    {
      waitUntil: 'domcontentloaded',
    },
  );
  const title = page.locator('.app-strip-title');
  await expectText(title, 'storefront', 'the Project detail');
  await shot(page, 'project');

  await page.getByRole('button', { name: 'Rename orders-api' }).click();
  const rename = page.getByRole('dialog', { name: 'Rename orders-api' });
  const save = rename.getByRole('button', { name: 'Rename' });
  assert.equal(await save.isDisabled(), true, 'the same name is not saved');
  await rename.getByLabel('Name').fill('orders api');
  await expectText(rename, 'Use letters, numbers', 'the name rule');
  await rename.getByLabel('Name').fill('orders-service');
  await shot(page, 'rename');
  await save.click();
  await absent(rename, 'the rename dialog');
  const renamed = await onlyCall(
    () => backend.callsTo('PATCH', /^\/repositories\/repo-api$/),
    'repository rename',
  );
  assert.deepEqual(renamed.body, { name: 'orders-service' });
  await expectText(
    page.locator('.pf-repos'),
    'tone/orders-service',
    'the new name in the list',
  );

  await page.getByRole('button', { name: 'Archive orders-service' }).click();
  const archive = page.getByRole('dialog', { name: 'Archive orders-service?' });
  await expectText(archive, 'read-only', 'what archiving does');
  await archive.getByRole('button', { name: 'Archive' }).click();
  await absent(archive, 'the archive dialog');
  const restore = page.getByRole('button', { name: 'Restore orders-service' });
  await visible(restore, 'Restore on the archived repository');
  await shot(page, 'archived-repository');
  await restore.click();
  await absent(restore, 'Restore once it is back');

  await page.getByRole('button', { name: 'Rename Project' }).click();
  const project = page.getByRole('dialog', { name: 'Rename storefront' });
  await project.getByLabel('Name').fill('Shop front');
  await project.getByRole('button', { name: 'Rename' }).click();
  await expectText(title, 'Shop front', 'the renamed Project');

  await page.getByRole('button', { name: 'Archive Project' }).click();
  const whole = page.getByRole('dialog', { name: 'Archive Shop front?' });
  const also = whole.getByRole('checkbox', { name: /Also archive its 2/ });
  assert.equal(
    await also.isChecked(),
    false,
    'GitHub is left alone by default',
  );
  await also.check();
  await shot(page, 'archive-project');
  await whole.getByRole('button', { name: 'Archive' }).click();
  await absent(whole, 'the archive dialog');
  const sent = await onlyCall(
    () => backend.callsTo('POST', /^\/delivery-projects\/[^/]+\/archive$/),
    'Project archive',
  );
  assert.deepEqual(sent.body, { archiveRepositories: true });
  await page.locator('.pf-archived > summary').click();
  await shot(page, 'archived-projects');
  await page.getByRole('button', { name: 'Restore Shop front' }).click();
  await eventually('the Project to be back in the list', async () =>
    (await page.locator('.pf-card__name').allTextContents()).includes(
      'Shop front',
    ),
  );

  await openProjectTab(page, baseUrl, 'Settings');
  await visible(
    page.getByRole('region', { name: 'Repository name and archive' }),
    'rename and archive in Settings',
  );
  await shot(page, 'settings');
}

async function leadEditsBoardColumns({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('button', { name: 'Edit columns' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit columns' });
  await dialog
    .getByRole('button', { name: 'Add a column to In progress' })
    .click();
  await dialog.getByLabel('Name of new column').fill('Code review');
  await dialog.getByLabel('Colour of Code review').selectOption('violet');
  await dialog.getByRole('button', { name: 'Save columns' }).click();
  await absent(dialog, 'the columns dialog');
  await visible(boardColumn(page, 'Code review'), 'the new column');
  await onlyCall(
    () => backend.callsTo('PUT', /\/board\/columns$/),
    'columns write',
  );

  const story = FEATURE.stories[0];
  await boardColumn(page, 'To do')
    .getByRole('listitem')
    .filter({ hasText: story })
    .dragTo(boardColumn(page, 'Code review'));
  await expectText(
    boardColumn(page, 'Code review'),
    story,
    'the story in the new column',
  );

  await page.getByRole('button', { name: 'List', exact: true }).click();
  const feature = page.getByRole('region', { name: FEATURE.name });
  await expectText(feature, '0 of 2 done', 'the Feature with its progress');
  await page.getByRole('button', { name: 'New Feature' }).click();
  const create = page.getByRole('dialog', { name: 'New Feature' });
  await create.getByLabel('Name', { exact: true }).fill(SECOND_FEATURE);
  await create.getByRole('button', { name: /^Create/ }).click();
  await absent(create, 'the New Feature dialog');
  const added = page.getByRole('region', { name: SECOND_FEATURE });
  await visible(added, 'the new Feature in the list');

  await feature.getByRole('button', { name: new RegExp(story) }).click();
  const panel = page.getByRole('dialog', { name: story });
  await panel.getByRole('button', { name: 'More for this story' }).click();
  await panel.getByRole('button', { name: 'Delete' }).click();
  await panel
    .getByRole('group', { name: 'Delete this story?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await absent(panel, 'the story panel');
  await expectText(feature, '0 of 1 done', 'the Feature without the story');
}

async function qaReadsBoard({ page, backend, baseUrl }: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  const card = boardColumn(page, 'To do').getByRole('listitem').first();
  await visible(card, 'a story in To do');
  assert.equal(
    await card.getAttribute('draggable'),
    'false',
    'QA does not move a story that is being built',
  );
  await neverShown(
    backend,
    page.getByRole('button', { name: 'Edit columns' }),
    'Edit columns for QA',
  );
}

function seedDevLead(role: AppRole): QaMockBackend {
  const backend = seedBoard(role);
  backend.devLeadId = PEOPLE.member.id;
  return backend;
}

function seedFullBoard(role: AppRole): QaMockBackend {
  const backend = new QaMockBackend(role);
  for (const feature of fullBoardFeatures([PEOPLE.member.id, PEOPLE.lead.id])) {
    const { items } = backend.seedRequirement(STOREFRONT_FOLDER, feature);
    for (const [index, { id }] of items.entries())
      if (index % 4 === 0) {
        backend.seedStoryImages(id, 3);
        backend.addStoryComment(id, PEOPLE.lead.login, 'Is this in scope?');
      }
  }
  return backend;
}

async function leadReadsFullBoard({ page, baseUrl }: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  const todo = boardColumn(page, 'To do');
  await visible(todo, 'the To do column');
  await shot(page, 'full-board');
  await todo.getByRole('listitem').last().scrollIntoViewIfNeeded();
  await inViewport(
    todo.getByRole('heading', { name: 'To do' }),
    'the column name over the last story',
  );
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await shot(page, 'full-filter');
  await page.keyboard.press('Escape');
  await groupRowsBy(page, 'Feature');
  await page
    .getByRole('region', { name: 'Returns and refunds' })
    .scrollIntoViewIfNeeded();
  await inViewport(
    page.getByRole('heading', { name: 'To do' }),
    'the column name over the rows',
  );
  await shot(page, 'full-rows');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await shot(page, 'full-list');
  await page.getByRole('button', { name: 'Board', exact: true }).click();
  await page.getByRole('button', { name: 'Add story', exact: true }).click();
  await shot(page, 'full-add');
  const dialog = page.getByRole('dialog', { name: 'Add story' });
  await dialog
    .getByRole('textbox', { name: 'Story' })
    .fill('As a shopper, I can split a payment');
  assert.equal(
    await dialog.getByRole('button', { name: 'Add story' }).isEnabled(),
    false,
    'a story needs a Feature',
  );
  await page.keyboard.press('Escape');
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Pay with a' })
    .first()
    .click();
  const panel = page.getByRole('dialog', { name: /pay with a saved card/ });
  await visible(panel.getByRole('button', { name: 'Open image 3' }), 'image 3');
  await shot(page, 'full-panel');
}

async function leadAddsStoryWithImages({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  await groupRowsBy(page, 'Feature');
  await page
    .getByRole('button', { name: `Add a story to ${FEATURE.name}` })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add story' });
  assert.equal(
    await dialog.getByLabel('Feature').locator('option:checked').innerText(),
    FEATURE.name,
    'the row chose its Feature',
  );
  await dialog
    .getByRole('textbox', { name: 'Story' })
    .fill('As a shopper, I can split a payment');
  await dialog
    .getByLabel(/^Acceptance criteria/)
    .fill('Both parts add up to the total\nEach part has its own receipt');
  await dialog.getByLabel('Priority').selectOption('high');
  const picture = {
    name: 'mockup.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  };
  await dialog.getByLabel('Add images').setInputFiles([picture, picture]);
  await visible(
    dialog.getByRole('button', { name: 'Remove image 2' }),
    'the second image',
  );
  await shot(page, 'story-add');
  await dialog.getByRole('button', { name: 'Remove image 2' }).click();
  await dialog.getByRole('button', { name: 'Add story' }).click();
  await absent(dialog, 'the Add story dialog');
  await onlyCall(
    () => backend.callsTo('POST', /\/items\/[^/]+\/images$/),
    'image upload',
  );

  const card = page
    .getByRole('listitem')
    .filter({ hasText: 'Split a payment' });
  await visible(card.getByRole('img', { name: '1 image' }), 'the image count');
  await card.click();
  const panel = page.getByRole('dialog', { name: /split a payment/ });
  await panel.getByLabel('Add images').setInputFiles(picture);
  await panel.getByRole('button', { name: 'Open image 2' }).click();
  const viewer = page.getByRole('dialog', { name: /^Images/ });
  await visible(viewer, 'the image viewer');
  await shot(page, 'story-image');
  await viewer.getByRole('button', { name: 'Close' }).click();
  await visible(panel, 'the story panel behind the viewer');
  await shot(page, 'story-panel');
  await panel.getByRole('button', { name: 'Remove image 2' }).click();
  await panel
    .getByRole('group', { name: 'Remove image 2?' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await absent(
    panel.getByRole('button', { name: 'Open image 2' }),
    'the removed image',
  );
}

function seedDiscussion(role: AppRole): QaMockBackend {
  const backend = seedBoard(role);
  const [story] = backend.requirements[0]!.items;
  backend.addStoryComment(
    story!.id,
    PEOPLE.lead.login,
    'Please keep the card form on the same page as the cart. The mockup shows where.',
    1,
    180,
  );
  backend.addStoryComment(
    story!.id,
    PEOPLE.qa.login,
    'Should an expired card show an error before or after I press Save?',
    0,
    45,
  );
  return backend;
}

async function developerDiscussesStory({
  page,
  backend,
  baseUrl,
}: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  const card = page.getByRole('listitem').filter({ hasText: 'Save a card' });
  await visible(
    card.getByRole('img', { name: '2 comments' }),
    'the comment count',
  );
  await card.click();
  const panel = page.getByRole('dialog', { name: /save a card/ });
  const thread = panel.getByRole('region', { name: 'Comments' });
  await expectText(thread, 'Should an expired card show', 'the last comment');
  await absent(
    thread.getByRole('button', { name: 'Delete' }),
    "Delete on other people's comments",
  );
  await thread
    .getByLabel('Write a comment')
    .fill('Before. I check the date while you type.');
  await thread.getByLabel('Pictures of the comment').setInputFiles({
    name: 'field.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  });
  await visible(
    thread.getByRole('button', { name: 'Remove picture 1' }),
    'the picture to send',
  );
  await page.mouse.click(300, 600);
  await visible(panel, 'the panel, which keeps an unsent comment');
  await shot(page, 'comment-write');
  await thread.getByRole('button', { name: 'Comment', exact: true }).click();
  await expectText(
    thread,
    'I check the date while you type',
    'the new comment',
  );
  await onlyCall(() => backend.callsTo('POST', /\/comments$/), 'comment');
  await shot(page, 'comment-thread');
  await visible(
    card.getByRole('img', { name: '3 comments' }),
    'the new comment count',
  );
  await thread.getByRole('button', { name: 'Delete', exact: true }).click();
  await thread.getByRole('button', { name: 'Delete it' }).click();
  await absent(thread.getByText('I check the date'), 'the deleted comment');
}

async function leadImportsStories({ page, backend, baseUrl }: JourneyContext) {
  await openProjectTab(page, baseUrl, 'Board');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Import stories' });
  await visible(dialog, 'the import dialog');
  await shot(page, 'import-start');
  const href = await dialog
    .getByRole('link', { name: 'Download the template' })
    .getAttribute('href');
  const template = await page.request.get(`${baseUrl}${href ?? ''}`);
  assert.equal(template.status(), 200, 'the template downloads');
  await dialog.getByLabel('File').setInputFiles({
    name: 'stories.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Feature,User story'),
  });
  await dialog.getByLabel(/When Feature is blank/).check();
  await expectText(dialog, '3 stories in 2 Features', 'what will be imported');
  await shot(page, 'import-preview');
  await dialog.getByRole('button', { name: 'Import 3 stories' }).click();
  await expectText(
    dialog,
    '3 stories added, with 1 new Feature.',
    'the result',
  );
  const call = await onlyCall(
    () => backend.callsTo('POST', /\/requirements\/import$/),
    'story import',
  );
  assert.deepEqual(
    (call.body as { rows: Array<{ dueDate: string | null }> }).rows.map(
      ({ dueDate }) => dueDate,
    ),
    ['2027-01-31', '2027-02-05', null],
    'dates written day first are read day first',
  );
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expectText(
    boardColumn(page, 'To do'),
    'buy a gift card',
    'an imported story',
  );
}

async function inViewport(locator: Locator, description: string) {
  await eventually(`${description} is in view`, () =>
    locator.evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return top >= 0 && bottom <= window.innerHeight;
    }),
  );
}

function seedBoard(role: AppRole): QaMockBackend {
  const backend = new QaMockBackend(role);
  backend.seedRequirement(STOREFRONT_FOLDER, {
    kind: 'functional',
    name: FEATURE.name,
    items: FEATURE.stories.map((title) => ({ title })),
  });
  return backend;
}

export const JOURNEYS: Journey[] = [
  {
    id: 'images',
    title: 'Product owner: adds a story with images from its Feature row',
    backend: () => seedBoard('lead'),
    run: leadAddsStoryWithImages,
  },
  {
    id: 'comments',
    title: 'Developer: answers a comment with a picture, and deletes it',
    backend: () => seedDiscussion('member'),
    run: developerDiscussesStory,
  },
  {
    id: 'import',
    title: 'Product owner: imports stories from a file',
    backend: () => seedBoard('lead'),
    run: leadImportsStories,
  },
  {
    id: 'full',
    title: 'Product owner: a Board with eight Features and 72 stories',
    backend: () => seedFullBoard('lead'),
    run: leadReadsFullBoard,
  },
  {
    id: 'a',
    title:
      'Product owner: team checklists point to Projects; write Features with User stories on the Board',
    backend: () => new QaMockBackend('lead'),
    run: leadWritesProjectRequirements,
  },
  {
    id: 'k',
    title:
      'Developer: the Board as a list, read-only except the column; In QA from the story panel',
    backend: () => {
      const backend = new QaMockBackend('member');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: [
          { title: FEATURE.stories[0] },
          { title: FEATURE.stories[1], progress: 'in_progress' },
        ],
      });
      return backend;
    },
    run: developerMovesProgress,
  },
  {
    id: 'l',
    title:
      'QA Team: one Project run; Passed only after Done; Failed with a severity returns the story; no sign-off while it is failed',
    backend: () => {
      const backend = new QaMockBackend('qa');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: [
          { title: FEATURE.stories[0], progress: 'done' },
          { title: FEATURE.stories[1] },
        ],
      });
      return backend;
    },
    run: qaVerifiesProject,
  },
  {
    id: 'n',
    title:
      "QA Team: a twelve-item Project run scrolls inside QA Studio's column, also in full screen",
    backend: () => {
      const backend = new QaMockBackend('qa');
      seedLongProject(backend);
      backend.seedProjectRun(STOREFRONT_FOLDER, { verdict: 'APPROVED' });
      return backend;
    },
    run: qaLongProjectRunFits,
  },
  {
    id: 'o',
    title:
      'Team lead: PO Studio keeps Merge to main in view and scrolls a long acceptance inside the pane',
    backend: () => {
      const backend = new QaMockBackend('lead');
      seedLongProject(backend);
      backend.seedProjectRun(STOREFRONT_FOLDER, { verdict: 'APPROVED' });
      return backend;
    },
    run: leadAcceptanceFits,
  },
  {
    id: 'b',
    title:
      'QA Team: a test case holds its story until it passes; both stories pass; sign off Approved',
    backend: () => {
      const backend = new QaMockBackend('qa');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: FEATURE.stories.map((title) => ({ title, progress: 'done' })),
      });
      return backend;
    },
    run: qaVerifiesAndSignsOff,
  },
  {
    id: 'c',
    title:
      'Developer: Progress shows what QA failed; Done sends the fixed story back to QA; no QA Studio tab',
    backend: () => {
      const backend = new QaMockBackend('member');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: FEATURE.stories.map((title) => ({ title, progress: 'done' })),
      });
      const run = backend.seedProjectRun(STOREFRONT_FOLDER, {
        failFirst: true,
      });
      run.items[1].status = 'pending';
      return backend;
    },
    run: developerRequestsRetest,
  },
  {
    id: 'd',
    title: 'QA Team: role badge, no workspace creation, read-only checklists',
    backend: () => {
      const backend = new QaMockBackend('qa');
      backend.seedChecklist(RELEASE_CHECKLIST, [PROJECT_ID]);
      return backend;
    },
    run: qaTeamCannotCreate,
  },
  {
    id: 'f',
    title:
      'Product owner: QA approved, not ready until the Product owner passes every item; then Merge to main delivers the repository',
    backend: () => {
      const backend = new QaMockBackend('lead');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: FEATURE.stories.map((title) => ({ title, progress: 'done' })),
      });
      backend.seedProjectRun(STOREFRONT_FOLDER, { verdict: 'APPROVED' });
      return backend;
    },
    run: leadMergesToMain,
  },
  {
    id: 'g',
    title:
      'Product owner: GitHub refuses the merge, its refusal shown verbatim',
    backend: () => {
      const backend = new QaMockBackend('lead');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: FEATURE.stories.map((title) => ({ title, progress: 'done' })),
      });
      backend.seedProjectRun(STOREFRONT_FOLDER, {
        verdict: 'APPROVED',
        accepted: true,
      });
      backend.mergeMode = 'refuse';
      return backend;
    },
    run: leadMergeRefused,
  },
  {
    id: 'e',
    title:
      'Capabilities without qaChecklists: no Board / QA Studio tab, no sidebar Checklists, /checklists says off',
    backend: () => {
      return new QaMockBackend('lead', 'absent');
    },
    run: capabilityAbsentHidesQa,
  },
  {
    id: 'h',
    title:
      'Team lead: project explorer — Create project dialog, list, open, requirements and QA, move (409 + real), archive, no repository create',
    backend: () => {
      const backend = new QaMockBackend('lead');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'system',
        name: RELEASE_CHECKLIST.name,
        items: RELEASE_CHECKLIST.items,
      });
      return backend;
    },
    run: leadOrganisesProjects,
  },
  {
    id: 'j',
    title:
      'Developer: no Create project; Add repository on a card and in the detail; the wizard asks for the Project',
    backend: () => new QaMockBackend('member', 'absent'),
    run: developerAddsRepositoryToProject,
  },
  {
    id: 'm',
    title:
      'Developer: Features before repositories — cards hide Add repository until the first Feature, then show it',
    backend: () => {
      const backend = new QaMockBackend('member');
      backend.seedRequirement(STOREFRONT_FOLDER, {
        kind: 'functional',
        name: FEATURE.name,
        items: [{ title: FEATURE.stories[0] }],
      });
      return backend;
    },
    run: developerWaitsForFirstFeature,
  },
  {
    id: 'i',
    title:
      'Team lead: a Project opens on its frontend as one product (tabs on top, no switch, no Manage project), frontend-only chips',
    backend: () => new QaMockBackend('lead'),
    run: leadSwitchesRepositories,
  },
  {
    id: 'p',
    title:
      "Admin: the project's Pipeline, Hosting and Audit tabs and Settings render without a browser error",
    backend: () => new QaMockBackend('admin'),
    run: adminWalksProjectTabs,
  },
  {
    id: 'q',
    title:
      'Developer: drags a story to In QA on the Board, assigns it, moves it in rows by person, folds a column, filters to My stories; no column editing',
    backend: () => seedBoard('member'),
    run: developerMovesOnBoard,
  },
  {
    id: 'r',
    title:
      'Product owner: adds a column to the Board, moves a story into it, then adds a Feature and deletes a story in the List',
    backend: () => seedBoard('lead'),
    run: leadEditsBoardColumns,
  },
  {
    id: 's',
    title: 'QA Team: reads the Board; no column editing, no moving a To do',
    backend: () => seedBoard('qa'),
    run: qaReadsBoard,
  },
  {
    id: 't',
    title:
      'Product owner: renames and archives a repository and a Project, then restores them',
    backend: () => seedBoard('lead'),
    run: leadRenamesAndArchives,
  },
  {
    id: 'u',
    title: 'Product owner: names the dev lead of a Project',
    backend: () => seedBoard('lead'),
    run: leadNamesDevLead,
  },
  {
    id: 'v',
    title: 'Dev lead: finds, sends back and approves a pull request',
    backend: () => seedDevLead('member'),
    run: devLeadReviews,
  },
  {
    id: 'w',
    title: 'Admin: cannot merge before the dev lead without a reason',
    backend: () => seedDevLead('admin'),
    run: adminWaitsForDevLead,
  },
  {
    id: 'x',
    title:
      'Product owner: a broken pipeline shows on Home and opens its Health findings',
    backend: () => {
      const backend = seedBoard('lead');
      backend.stalePipelineId = PROJECT_ID;
      return backend;
    },
    run: leadFindsBrokenPipeline,
  },
  {
    id: 'y',
    title: 'Admin: turns notifications on for everyone from the System page',
    backend: () => new QaMockBackend('admin'),
    run: adminSwitchesNotifications,
  },
  {
    id: 'github-organizations',
    title: 'Admin: approves another GitHub organization',
    backend: () => {
      const backend = new QaMockBackend('admin');
      backend.githubOrganizations = [
        githubOrganization('storefront-hq', { isMain: true }),
      ];
      return backend;
    },
    run: adminAddsGithubOrganization,
  },
  {
    id: 'admin-pages',
    title: 'Admin: opens every Admin page from the sidebar',
    backend: () => {
      const backend = new QaMockBackend('admin');
      backend.githubOrganizations = [
        githubOrganization('storefront-hq', { isMain: true }),
        githubOrganization('client-a', { access: 'not_installed' }),
      ];
      return backend;
    },
    run: adminOpensEveryPage,
  },
  {
    id: 'admin-closed',
    title: 'Developer: is told that Admin is for admins',
    backend: () => new QaMockBackend('member'),
    run: developerCannotOpenAdmin,
  },
  {
    id: 'super-admin',
    title: 'Super admin: gives the role to another person',
    backend: () => {
      const backend = new QaMockBackend('admin');
      backend.superAdmin = true;
      return backend;
    },
    run: superAdminGivesRole,
  },
  {
    id: 'instances',
    title: 'Super admin: sees which instance is down, and adds one',
    backend: () => {
      const backend = new QaMockBackend('admin');
      backend.superAdmin = true;
      backend.githubOrganizations = [
        githubOrganization('storefront-hq', { isMain: true }),
      ];
      backend.instances = [
        watchedInstance('Internal'),
        watchedInstance('Client A', { upPercent: 100, version: 'v1.4.0' }),
        watchedInstance('Client B', {
          state: 'not_answering',
          answeredAt: ago(25 * MINUTE),
          upPercent: 99.71,
          outages: [
            {
              state: 'not_answering',
              startedAt: ago(24 * MINUTE),
              endedAt: null,
            },
            {
              state: 'problem',
              startedAt: ago(5 * 24 * 60 * MINUTE),
              endedAt: ago(5 * 24 * 60 * MINUTE - 100 * MINUTE),
            },
          ],
        }),
      ];
      return backend;
    },
    run: superAdminSeesInstances,
  },
  {
    id: 'z',
    title: 'Developer: chooses a name in Settings, and the Board shows it',
    backend: () => seedBoard('member'),
    run: developerChoosesName,
  },
  {
    id: 'aa',
    title: 'QA Team: downloads the UAT APK, on a phone and on a desktop',
    backend: () => {
      const backend = new QaMockBackend('qa');
      backend.mobileBuilds = MOBILE_READY;
      return backend;
    },
    run: qaDownloadsMobileBuild,
  },
  {
    id: 'ab',
    title: 'Developer: sets up mobile builds through a pull request',
    backend: () => {
      const backend = new QaMockBackend('member');
      backend.mobileBuilds = MOBILE_NOT_SET_UP;
      return backend;
    },
    run: developerSetsUpMobileBuilds,
  },
  {
    id: 'ac',
    title: 'QA Team: tests the UAT APK, and approves once it matches',
    backend: () => {
      const backend = seedMobileQa('building');
      backend.hasWebsite = false;
      return backend;
    },
    run: qaTestsMobileApp,
  },
  {
    id: 'ad',
    title: 'QA Team: switches between the website and the mobile app',
    backend: () => seedMobileQa('ready'),
    run: qaSwitchesToMobileApp,
  },
  {
    id: 'ae',
    title: 'Admin: users, a Project and its pipeline fit a phone',
    backend: () => new QaMockBackend('admin'),
    run: adminUsesPhone,
  },
];

const MOBILE_NOT_SET_UP: MobileBuildsResponse = {
  framework: 'expo',
  setup: 'missing',
  setupPullRequestNumber: null,
  canSetUp: true,
  sourceBranch: 'main',
  branches: ['main', 'develop', 'test'],
  apps: [
    {
      path: 'damayan',
      framework: 'expo',
      problems: [],
      settings: [],
      securityChecked: true,
    },
    {
      path: 'hope-card',
      framework: 'expo',
      problems: [
        'hope-card/app.config.ts must read ALPHACI_APPLICATION_ID, ALPHACI_VERSION_CODE, ALPHACI_VERSION_NAME.',
        'Update packages with high or critical security issues (tar, image-size). The security check fails on them.',
      ],
      settings: ['EXPO_PUBLIC_SUPABASE_ANON_KEY', 'EXPO_PUBLIC_SUPABASE_URL'],
      securityChecked: true,
    },
  ],
  otherWorkflows: ['.github/workflows/mobile-pipeline-caller.yml'],
  builds: [],
  latestRun: null,
};

const MOBILE_READY: MobileBuildsResponse = {
  ...MOBILE_NOT_SET_UP,
  setup: 'ready',
  canSetUp: false,
  sourceBranch: null,
  branches: [],
  apps: [],
  otherWorkflows: [],
  builds: [
    {
      branch: 'uat',
      commitSha: UAT_SHA,
      versionName: '1.0.0',
      versionCode: 201,
      assetId: 42,
      sizeBytes: 76_546_048,
      publishedAt: ago(3 * 60 * MINUTE),
    },
    {
      branch: 'dev',
      commitSha: 'd'.repeat(40),
      versionName: '1.1.0',
      versionCode: 214,
      assetId: 43,
      sizeBytes: 76_546_048,
      publishedAt: ago(40 * MINUTE),
    },
  ],
  latestRun: {
    branch: 'dev',
    status: 'passed',
    startedAt: ago(75 * MINUTE),
    finishedAt: ago(40 * MINUTE),
  },
};

const HOSTED_PROVIDER_CAPABILITIES = {
  envVars: true,
  logs: true,
  deployHistory: true,
  teardown: true,
  managedMode: true,
  liveStatus: true,
  connectivity: 'direct',
  enumerable: true,
  credentialCustody: 'platform',
  envProvisioning: true,
} as const;

const ONPREM_PROVIDER_CAPABILITIES = {
  envVars: false,
  logs: false,
  deployHistory: false,
  teardown: false,
  managedMode: false,
  liveStatus: false,
  connectivity: 'indirect',
  enumerable: false,
  credentialCustody: 'external',
  envProvisioning: false,
  previewDeployments: false,
} as const;

const PREVIEW_HTML =
  '<!doctype html><title>Storefront</title><h1>Checkout</h1>';

async function withFailureContext(
  error: unknown,
  page: Page,
  backend: QaMockBackend,
): Promise<Error> {
  const lines = [error instanceof Error ? error.message : String(error)];
  const frames = (error instanceof Error ? (error.stack ?? '') : '')
    .split('\n')
    .filter((line) => line.includes('qa-journeys'))
    .slice(0, 3);
  for (const frame of frames)
    lines.push(`at: ${frame.trim().replace(/^at /, '')}`);
  if (error instanceof Error && error.cause instanceof Error)
    lines.push(`cause: ${error.cause.message.split('\n')[0]}`);
  const screen = await page
    .locator('body')
    .innerText({ timeout: 2_000 })
    .catch(() => '(page unavailable)');
  lines.push(`url: ${page.url()}`, `visible text:\n${screen.slice(0, 1500)}`);
  if (backend.refusals.length > 0)
    lines.push(`mock refusals:\n${backend.refusals.join('\n')}`);
  return new Error(lines.join('\n'));
}

export async function runJourney(
  {
    page,
    context,
    baseURL,
  }: { page: Page; context: BrowserContext; baseURL: string },
  journey: Journey,
) {
  const backend = journey.backend();
  const problems: string[] = [];
  if (journey.permissions)
    await context.grantPermissions(journey.permissions, { origin: baseURL });
  await context.route('**/api/v1/**', (route) => backend.handle(route));
  for (const origin of [PREVIEW_ORIGIN, MAIN_PREVIEW_ORIGIN]) {
    await context.route(`${origin}/**`, (route) =>
      text(route, 200, PREVIEW_HTML, 'text/html'),
    );
  }
  const watch = (watched: Page) => {
    watched.on('pageerror', (error) =>
      problems.push(`page error: ${error.message}`),
    );
    watched.on('console', (message) => {
      if (message.type() === 'error')
        problems.push(`console error: ${message.text()}`);
    });
  };
  watch(page);
  context.on('page', watch);
  try {
    await journey.run({ page, context, backend, baseUrl: baseURL });
  } catch (error) {
    throw await withFailureContext(error, page, backend);
  }
  for (const expected of backend.expectedErrors) {
    const status = expected.split(' ')[0];
    const index = problems.findIndex((line) =>
      line.includes(`status of ${status}`),
    );
    if (index >= 0) problems.splice(index, 1);
  }
  problems.push(
    ...backend.refusals.map((refusal) => `unexpected API reply: ${refusal}`),
  );
  if (problems.length > 0) throw new Error(problems.join('\n'));
}
