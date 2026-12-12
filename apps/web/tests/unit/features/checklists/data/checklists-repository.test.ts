import { request } from '../../../../../src/shared/api/request';
import { checklistsRepository } from '../../../../../src/features/checklists/data/checklists-repository';

jest.mock('../../../../../src/shared/api/request', () => ({
  request: jest.fn().mockResolvedValue({}),
}));

const mockRequest = request as jest.MockedFunction<typeof request>;

function lastCall(): [string, RequestInit | undefined] {
  const call = mockRequest.mock.calls[mockRequest.mock.calls.length - 1];
  return [call[0], call[1]];
}

describe('checklistsRepository', () => {
  afterEach(() => mockRequest.mockClear());

  it("lists a workspace's checklists, archived only on request", async () => {
    await checklistsRepository.listForWorkspace('ws/1');
    expect(lastCall()[0]).toBe(
      '/workspaces/ws%2F1/qa-checklists?includeArchived=false',
    );
    await checklistsRepository.listForWorkspace('ws-1', {
      includeArchived: true,
    });
    expect(lastCall()[0]).toBe(
      '/workspaces/ws-1/qa-checklists?includeArchived=true',
    );
  });

  it("lists a project's checklists and reads one", async () => {
    await checklistsRepository.listForProject('project-1');
    expect(lastCall()[0]).toBe('/projects/project-1/qa-checklists');
    await checklistsRepository.get('cl-1');
    expect(lastCall()[0]).toBe('/qa-checklists/cl-1');
  });
});
