import type {
  ProjectBoard,
  ProjectSemanticCoverage,
  ProjectTodo,
  ProjectTodoList,
  QaHistoryPage,
  QaImportPreviewResponse,
  SpecialAccessResponse,
  StoryCommentList,
  StoryImageList,
  StoryImportResult,
} from '@alphaci/api-contracts';
import { z } from 'zod';

type Matches<Schema extends z.ZodType, Contract> =
  z.output<Schema> extends Contract
    ? Contract extends z.output<Schema>
      ? true
      : never
    : never;

const timestamp = z.iso.datetime({ offset: true });
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const TodoPersonSchema = z.strictObject({
  id: z.uuid(),
  login: z.string().nullable(),
  name: z.string().nullable().exactOptional(),
});

export const ProjectTodoSchema = z.strictObject({
  id: z.uuid(),
  deliveryProjectId: z.uuid(),
  title: z.string(),
  notes: z.string().nullable(),
  assignee: TodoPersonSchema.nullable(),
  dueDate: dateOnly.nullable(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).nullable(),
  status: z.enum(['open', 'done']),
  createdBy: TodoPersonSchema,
  createdAt: timestamp,
  updatedAt: timestamp,
  completedAt: timestamp.nullable(),
  completedByLogin: z.string().nullable(),
  rowVersion: z.number().int().positive(),
  canEdit: z.boolean(),
});

export const ProjectTodoListSchema = z.strictObject({
  todos: z.array(ProjectTodoSchema),
  assignees: z.array(TodoPersonSchema),
});

const boardStage = z.enum(['todo', 'in_progress', 'in_qa', 'done']);

export const ProjectBoardSchema = z.strictObject({
  iteration: z.strictObject({
    id: z.uuid(),
    number: z.number().int().positive(),
    status: z.enum(['active', 'delivered']),
    versionLabel: z.string(),
  }),
  viewerId: z.uuid(),
  columns: z.array(
    z.strictObject({
      id: z.string(),
      stage: boardStage,
      name: z.string(),
      color: z.enum([
        'neutral',
        'blue',
        'amber',
        'green',
        'red',
        'violet',
        'teal',
        'rust',
      ]),
    }),
  ),
  cards: z.array(
    z.strictObject({
      id: z.uuid(),
      requirementId: z.uuid(),
      featureName: z.string(),
      title: z.string(),
      acceptanceCriteria: z.string().nullable(),
      columnId: z.string(),
      moveStages: z.array(boardStage),
      qaResult: z.enum(['failed', 'passed', 'accepted']).nullable(),
      assignee: TodoPersonSchema.nullable(),
      dueDate: dateOnly.nullable(),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).nullable(),
      testCaseCount: z.number().int().nonnegative(),
      imageCount: z.number().int().nonnegative(),
      commentCount: z.number().int().nonnegative(),
      rowVersion: z.number().int().positive(),
    }),
  ),
  features: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  people: z.array(TodoPersonSchema),
  permissions: z.strictObject({
    canManage: z.boolean(),
    canAssign: z.boolean(),
  }),
});

const QaHistoryEventSchema = z.strictObject({
  id: z.string(),
  createdAt: timestamp,
  iterationId: z.uuid(),
  iterationNumber: z.number().int().positive(),
  runId: z.uuid().nullable(),
  itemId: z.uuid().nullable(),
  title: z.string(),
  requirementName: z.string(),
  actorLogin: z.string().nullable(),
  type: z.string(),
  fromStatus: z.string().nullable(),
  toStatus: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()),
});

export const QaHistoryPageSchema = z.strictObject({
  events: z.array(QaHistoryEventSchema),
  nextCursor: z.string().nullable(),
});

const CriterionCoverageSchema = z.strictObject({
  text: z.string(),
  status: z.enum(['covered', 'weak', 'uncovered']),
  score: z.number().min(0).max(1),
  matchedTestCase: z
    .strictObject({ id: z.uuid(), title: z.string() })
    .nullable(),
  matchedTerms: z.array(z.string()),
  missingTerms: z.array(z.string()),
});

const StoryCoverageSchema = z.strictObject({
  itemId: z.uuid(),
  title: z.string(),
  status: z.enum(['covered', 'gaps', 'untested', 'no_criteria']),
  testCaseCount: z.number().int().nonnegative(),
  criteria: z.array(CriterionCoverageSchema),
});

const count = z.number().int().nonnegative();

export const ProjectSemanticCoverageSchema = z.strictObject({
  deliveryProjectId: z.uuid(),
  generatedAt: timestamp,
  method: z.literal('keyword-overlap'),
  thresholds: z.strictObject({ covered: z.number(), weak: z.number() }),
  summary: z.strictObject({
    stories: count,
    covered: count,
    gaps: count,
    untested: count,
    noCriteria: count,
    criteria: count,
    criteriaCovered: count,
    criteriaWeak: count,
    criteriaUncovered: count,
    coverageRate: z.number().min(0).max(1).nullable(),
  }),
  features: z.array(
    z.strictObject({
      requirementId: z.uuid(),
      name: z.string(),
      stories: z.array(StoryCoverageSchema),
    }),
  ),
});

export const QaImportPreviewSchema = z.strictObject({
  sheets: z.array(
    z.strictObject({
      name: z.string(),
      headers: z.array(z.string()),
      rows: z.array(z.array(z.string())),
    }),
  ),
});

export const SpecialAccessResponseSchema = z.strictObject({
  specialAccess: z.array(z.enum(['qa_release', 'deployment_override'])),
});

export const StoryImageSchema = z.strictObject({
  id: z.uuid(),
  contentType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  byteSize: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  createdByLogin: z.string().nullable(),
  createdAt: timestamp,
  url: z.string(),
  urlExpiresAt: timestamp,
});

export const StoryImageListSchema = z.strictObject({
  items: z.array(StoryImageSchema),
});

export const StoryCommentSchema = z.strictObject({
  id: z.uuid(),
  body: z.string(),
  createdByLogin: z.string(),
  createdAt: timestamp,
  canDelete: z.boolean(),
  images: z.array(StoryImageSchema),
});

export const StoryCommentListSchema = z.strictObject({
  items: z.array(StoryCommentSchema),
});

export const StoryImportResultSchema = z.strictObject({
  added: count,
  skipped: count,
  newFeatures: count,
});

export const _projectTodo: Matches<typeof ProjectTodoSchema, ProjectTodo> =
  true;
export const _projectTodoList: Matches<
  typeof ProjectTodoListSchema,
  ProjectTodoList
> = true;
export const _projectBoard: Matches<typeof ProjectBoardSchema, ProjectBoard> =
  true;
export const _qaHistoryPage: Matches<
  typeof QaHistoryPageSchema,
  QaHistoryPage
> = true;
export const _semanticCoverage: Matches<
  typeof ProjectSemanticCoverageSchema,
  ProjectSemanticCoverage
> = true;
export const _importPreview: Matches<
  typeof QaImportPreviewSchema,
  QaImportPreviewResponse
> = true;
export const _specialAccess: Matches<
  typeof SpecialAccessResponseSchema,
  SpecialAccessResponse
> = true;
export const _storyImages: Matches<
  typeof StoryImageListSchema,
  StoryImageList
> = true;
export const _storyComments: Matches<
  typeof StoryCommentListSchema,
  StoryCommentList
> = true;
export const _storyImport: Matches<
  typeof StoryImportResultSchema,
  StoryImportResult
> = true;
