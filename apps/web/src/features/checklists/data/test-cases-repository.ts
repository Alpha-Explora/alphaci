import type { StoryTestCasesWire } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

import { normalizeTestCategories } from '../model/test-case-rules';
import type {
  TestCaseInput,
  TestCategoryDefinition,
} from '../model/test-case-types';

const enc = encodeURIComponent;

function storyPath(requirementId: string, itemId: string): string {
  return `/requirements/${enc(requirementId)}/items/${enc(itemId)}`;
}

function send(
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
): RequestInit {
  return body === undefined
    ? { method }
    : { method, body: JSON.stringify(body) };
}

async function categoriesFrom(
  promise: Promise<StoryTestCasesWire>,
): Promise<TestCategoryDefinition[]> {
  return normalizeTestCategories((await promise).testCategories);
}

export const testCasesRepository = {
  addCategory(
    requirementId: string,
    itemId: string,
    name: string,
  ): Promise<TestCategoryDefinition[]> {
    return categoriesFrom(
      request<StoryTestCasesWire>(
        `${storyPath(requirementId, itemId)}/test-categories`,
        send('POST', { name }),
      ),
    );
  },

  renameCategory(
    requirementId: string,
    itemId: string,
    categoryId: string,
    input: { name: string; expectedRowVersion: number },
  ): Promise<TestCategoryDefinition[]> {
    return categoriesFrom(
      request<StoryTestCasesWire>(
        `${storyPath(requirementId, itemId)}/test-categories/${enc(categoryId)}`,
        send('PATCH', input),
      ),
    );
  },

  deleteCategory(
    requirementId: string,
    itemId: string,
    categoryId: string,
  ): Promise<TestCategoryDefinition[]> {
    return categoriesFrom(
      request<StoryTestCasesWire>(
        `${storyPath(requirementId, itemId)}/test-categories/${enc(categoryId)}`,
        send('DELETE'),
      ),
    );
  },

  addTestCase(
    requirementId: string,
    itemId: string,
    categoryId: string,
    input: TestCaseInput,
  ): Promise<TestCategoryDefinition[]> {
    return categoriesFrom(
      request<StoryTestCasesWire>(
        `${storyPath(requirementId, itemId)}/test-categories/${enc(categoryId)}/test-cases`,
        send('POST', input),
      ),
    );
  },

  updateTestCase(
    requirementId: string,
    itemId: string,
    testCaseId: string,
    input: TestCaseInput & { expectedRowVersion: number },
  ): Promise<TestCategoryDefinition[]> {
    return categoriesFrom(
      request<StoryTestCasesWire>(
        `${storyPath(requirementId, itemId)}/test-cases/${enc(testCaseId)}`,
        send('PATCH', input),
      ),
    );
  },

  deleteTestCase(
    requirementId: string,
    itemId: string,
    testCaseId: string,
  ): Promise<TestCategoryDefinition[]> {
    return categoriesFrom(
      request<StoryTestCasesWire>(
        `${storyPath(requirementId, itemId)}/test-cases/${enc(testCaseId)}`,
        send('DELETE'),
      ),
    );
  },
};
