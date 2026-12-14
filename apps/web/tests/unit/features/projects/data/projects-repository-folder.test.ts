import { ApiError, request } from '../../../../../src/shared/api/request';
import { projectsRepository } from '../../../../../src/features/projects/data/projects-repository';

jest.mock('../../../../../src/shared/api/request', () => {
  const actual = jest.requireActual('../../../../../src/shared/api/request');
  return { ...actual, request: jest.fn() };
});

const mockedRequest = request as jest.MockedFunction<typeof request>;

afterEach(() => jest.clearAllMocks());

describe('projectsRepository.folder', () => {
  it('reads GET /projects/:id/folder as the server sends it', async () => {
    const reply = {
      deliveryProjectId: 'dp-1',
      groupId: 'ws-1',
      name: 'shop',
      repositories: [
        {
          projectId: 'proj-fe',
          name: 'shop-fe',
          repoFullName: 'Org/shop-fe',
          role: 'frontend' as const,
          status: 'provisioned',
        },
      ],
      canAccessQa: true,
    };
    mockedRequest.mockResolvedValue(reply);
    expect(await projectsRepository.folder('proj 1')).toEqual(reply);
    expect(mockedRequest).toHaveBeenCalledWith('/projects/proj%201/folder');
  });

  it('lets a 404 through for the view-model to read as unavailable', async () => {
    mockedRequest.mockRejectedValue(new ApiError('Not Found', 404));
    await expect(projectsRepository.folder('proj-1')).rejects.toMatchObject({
      status: 404,
    });
  });
});
