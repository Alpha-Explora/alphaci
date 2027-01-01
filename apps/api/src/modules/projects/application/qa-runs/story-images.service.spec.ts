import { pngBytes } from '../../__fixtures__/qa-attachment-images';
import { StoryAccess } from './story-access';
import { StoryImageFiles } from './story-image-files';
import { STORY_IMAGES_MAX, StoryImagesService } from './story-images.service';

const PNG_1X1 = pngBytes(1, 1);
const REF = { requirementId: 'req-1', itemId: 'story-1' };
const ACTOR = { userId: 'user-1', userLogin: 'tone' };
const file = (buffer = PNG_1X1) => ({ buffer, size: buffer.length });
const row = (id: string) => ({
  id,
  item_id: 'story-1',
  storage_path: `stories/story-1/${id}.png`,
  content_type: 'image/png' as const,
  byte_size: 10,
  width: 1,
  height: 1,
  created_by_login: 'tone',
  created_at: '2027-01-02T00:00:00.000Z',
});

function setup(
  options: { manage?: boolean; visible?: boolean; archived?: boolean } = {},
) {
  const images = {
    listByItem: jest.fn().mockResolvedValue([row('one'), row('two')]),
    pathsOfStory: jest
      .fn()
      .mockResolvedValue([row('one').storage_path, row('two').storage_path]),
    insert: jest.fn(async (image: { id: string }) => row(image.id)),
    delete: jest.fn().mockResolvedValue(row('one')),
  };
  const storage = {
    isConfigured: jest.fn(() => true),
    upload: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
    signedUrls: jest.fn(
      async (paths: string[]) =>
        new Map(paths.map((path) => [path, `https://files.test/${path}`])),
    ),
  };
  const audit = { recordBestEffort: jest.fn().mockResolvedValue(undefined) };
  const stories = new StoryAccess(
    {
      findById: jest.fn().mockResolvedValue({
        id: 'req-1',
        name: 'Checkout',
        workspace_id: 'ws',
        delivery_project_id: 'dp',
        archived_at: options.archived ? '2027-01-01' : null,
      }),
    } as never,
    {
      findItem: jest.fn().mockResolvedValue({ id: 'story-1', title: 'Pay' }),
    } as never,
    {
      canAccessProject: jest.fn().mockResolvedValue(options.visible ?? true),
      canManage: jest.fn().mockResolvedValue(options.manage ?? true),
    } as never,
    { assertRowWritable: jest.fn().mockResolvedValue(undefined) } as never,
  );
  const service = new StoryImagesService(
    images as never,
    new StoryImageFiles(storage as never),
    stories,
    audit,
  );
  return { service, images, storage, audit };
}

describe('StoryImagesService', () => {
  it('lists the images of a story with short-lived links', async () => {
    const { service } = setup();
    const { items } = await service.list(REF, 'user-1');
    expect(items.map(({ id, url }) => [id, url])).toEqual([
      ['one', 'https://files.test/stories/story-1/one.png'],
      ['two', 'https://files.test/stories/story-1/two.png'],
    ]);
    expect(items[0]).not.toHaveProperty('storage_path');
  });

  it('stores an image under its story and records who added it', async () => {
    const { service, storage, images, audit } = setup();
    const image = await service.add(REF, ACTOR, file());
    const path = `stories/story-1/${image.id}.png`;
    expect(storage.upload).toHaveBeenCalledWith(path, PNG_1X1, 'image/png');
    expect(images.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        storagePath: path,
        createdBy: 'user-1',
        maxPerStory: STORY_IMAGES_MAX,
      }),
    );
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'qa.requirement.updated',
        metadata: expect.objectContaining({ change: 'image_added' }),
      }),
    );
  });

  it.each([
    [
      'someone who cannot edit stories',
      { manage: false },
      'REQUIREMENT_MANAGE_FORBIDDEN',
    ],
    [
      'someone outside the Project',
      { visible: false },
      'REQUIREMENT_NOT_FOUND',
    ],
    ['an archived Feature', { archived: true }, 'REQUIREMENT_ARCHIVED'],
  ])('stores nothing for %s', async (_who, options, code) => {
    const { service, storage } = setup(options);
    await expect(service.add(REF, ACTOR, file())).rejects.toMatchObject({
      response: expect.objectContaining({ code }),
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('refuses a file that is not an image, whatever its name says', async () => {
    const { service, storage } = setup();
    await expect(
      service.add(REF, ACTOR, file(Buffer.from('<svg onload=alert(1)>'))),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'QA_ATTACHMENT_TYPE' }),
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('removes the file again when the story is full or the row fails', async () => {
    const { service, storage, images } = setup();
    images.insert.mockResolvedValueOnce(null as never);
    await expect(service.add(REF, ACTOR, file())).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'STORY_IMAGE_LIMIT' }),
    });
    images.insert.mockRejectedValueOnce(new Error('db down'));
    await expect(service.add(REF, ACTOR, file())).rejects.toThrow('db down');
    expect(storage.remove).toHaveBeenCalledTimes(2);
  });

  it('removes an image and its file', async () => {
    const { service, storage, images } = setup();
    await service.remove(REF, ACTOR, 'one');
    expect(storage.remove).toHaveBeenCalledWith(['stories/story-1/one.png']);
    images.delete.mockResolvedValueOnce(null);
    await expect(service.remove(REF, ACTOR, 'gone')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'STORY_IMAGE_NOT_FOUND' }),
    });
  });

  it('removes the files of a deleted story, and keeps them when it stays', async () => {
    const { service, storage } = setup();
    await expect(
      service.removeWithStory('story-1', () =>
        Promise.reject(new Error('in an open run')),
      ),
    ).rejects.toThrow('in an open run');
    expect(storage.remove).not.toHaveBeenCalled();
    await service.removeWithStory('story-1', () => Promise.resolve());
    expect(storage.remove).toHaveBeenCalledWith([
      'stories/story-1/one.png',
      'stories/story-1/two.png',
    ]);
  });
});
