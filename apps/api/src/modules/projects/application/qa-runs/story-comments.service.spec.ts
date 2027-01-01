import { pngBytes } from '../../__fixtures__/qa-attachment-images';
import { StoryCommentsService } from './story-comments.service';
import { StoryImageFiles } from './story-image-files';

const REF = { requirementId: 'req-1', itemId: 'story-1' };
const ANA = { userId: 'ana', userLogin: 'ana-dev', userName: 'Ana Cruz' };
const comment = (over: Record<string, unknown> = {}) => ({
  id: 'comment-1',
  item_id: 'story-1',
  body: 'Which card?',
  created_by: 'ana',
  created_by_login: 'ana-dev',
  created_at: '2027-01-03T00:00:00.000Z',
  ...over,
});
const coded = (code: string) => ({
  response: expect.objectContaining({ code }),
});

function setup(options: { manage?: boolean; readers?: string[] } = {}) {
  const readers = options.readers ?? ['ana', 'ben', 'owner'];
  const comments = {
    listByItem: jest.fn().mockResolvedValue([comment()]),
    listImages: jest.fn().mockResolvedValue([]),
    insert: jest.fn(async (input: { body: string }) =>
      comment({ body: input.body }),
    ),
    find: jest.fn().mockResolvedValue(comment()),
    delete: jest.fn().mockResolvedValue(['stories/story-1/a.png']),
    peopleInvolved: jest
      .fn()
      .mockResolvedValue(['ana', 'ben', 'owner', 'left']),
  };
  const storage = {
    isConfigured: () => true,
    upload: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
    signedUrls: jest.fn().mockResolvedValue(new Map()),
  };
  const story = {
    requirement: {
      id: 'req-1',
      name: 'Checkout',
      workspace_id: 'ws',
      delivery_project_id: 'dp',
    },
    item: { id: 'story-1', title: 'Pay with a saved card' },
  };
  const stories = {
    readable: jest.fn().mockResolvedValue(story),
    writable: jest.fn().mockResolvedValue(story),
    canManage: jest.fn().mockResolvedValue(options.manage ?? false),
    canRead: jest.fn(async (_requirement: unknown, userId: string) =>
      readers.includes(userId),
    ),
  };
  const audit = { recordBestEffort: jest.fn().mockResolvedValue(undefined) };
  const notifications = {
    record: jest.fn((_event: { userId: string; title: string; body: string }) =>
      Promise.resolve(),
    ),
  };
  const service = new StoryCommentsService(
    comments as never,
    new StoryImageFiles(storage as never),
    stories as never,
    {
      findProject: jest
        .fn()
        .mockResolvedValue({ groupId: 'ws', name: 'Storefront' }),
      anchorProjectId: jest.fn().mockResolvedValue('project-1'),
    } as never,
    audit,
    notifications,
  );
  return { service, comments, storage, stories, audit, notifications };
}

describe('StoryCommentsService', () => {
  it('saves a comment and tells the people involved who can still open the Project', async () => {
    const { service, comments, audit, notifications } = setup();
    await service.add(REF, ANA, { body: '  Which\n card?  ', files: [] });
    expect(comments.insert).toHaveBeenCalledWith(
      expect.objectContaining({ body: 'Which\n card?', createdBy: 'ana' }),
    );
    expect(
      notifications.record.mock.calls.map(([event]) => [
        event.userId,
        event.title,
        event.body,
      ]),
    ).toEqual(
      ['ben', 'owner'].map((userId) => [
        userId,
        'Ana Cruz commented in Storefront',
        'Pay with a saved card: Which card?',
      ]),
    );
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({ eventCode: 'project.story.commented' }),
    );
  });

  it('keeps the comment when a notification fails', async () => {
    const { service, notifications } = setup();
    notifications.record.mockRejectedValue(new Error('down'));
    await expect(
      service.add(REF, ANA, { body: 'Hello', files: [] }),
    ).resolves.toMatchObject({ body: 'Hello' });
  });

  it('takes an image without text, and refuses an empty or too long comment', async () => {
    const { service, storage, comments } = setup();
    const picture = pngBytes(2, 2);
    await service.add(REF, ANA, {
      body: undefined,
      files: [{ buffer: picture, size: picture.length }],
    });
    expect(storage.upload).toHaveBeenCalledTimes(1);
    expect(comments.insert).toHaveBeenCalledTimes(1);
    await expect(
      service.add(REF, ANA, { body: '  ', files: [] }),
    ).rejects.toMatchObject(coded('STORY_COMMENT_EMPTY'));
    await expect(
      service.add(REF, ANA, { body: 'x'.repeat(4001), files: [] }),
    ).rejects.toMatchObject(coded('STORY_COMMENT_TOO_LONG'));
  });

  it('removes the images again when the comment cannot be saved', async () => {
    const { service, storage, comments } = setup();
    comments.insert.mockRejectedValue(new Error('db down'));
    const picture = pngBytes(2, 2);
    await expect(
      service.add(REF, ANA, {
        body: 'Look',
        files: [{ buffer: picture, size: picture.length }],
      }),
    ).rejects.toThrow('db down');
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('lets the writer or someone who manages stories delete, and nobody else', async () => {
    const ben = { userId: 'ben', userLogin: 'ben-dev' };
    const other = setup();
    await expect(
      other.service.remove(REF, ben, 'comment-1'),
    ).rejects.toMatchObject(coded('STORY_COMMENT_FORBIDDEN'));
    expect(other.comments.delete).not.toHaveBeenCalled();
    expect((await other.service.list(REF, 'ben')).items[0]).toMatchObject({
      canDelete: false,
    });

    const writer = setup();
    await writer.service.remove(REF, ANA, 'comment-1');
    expect(writer.storage.remove).toHaveBeenCalledWith([
      'stories/story-1/a.png',
    ]);

    const manager = setup({ manage: true });
    await manager.service.remove(REF, ben, 'comment-1');
    expect(manager.comments.delete).toHaveBeenCalled();
  });
});
