import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Request } from 'express';

import {
  DeliveryProjectPromotionController,
  ProjectQaPromotionController,
} from './qa-promotion.controller';
import { QaPromotionService } from '../application/qa-runs/qa-promotion.service';
import type { QaPromotionStatus } from '../application/qa-runs/qa-promotion.contracts';

const fakeUser = { id: 'user-1', login: 'tone' };

const makeRequest = (user: typeof fakeUser | undefined = fakeUser) =>
  ({
    session: { user, userId: user?.id, githubAccessToken: 'token-1' },
  }) as unknown as Request;

const promotionStatusFixture = (
  overrides: Partial<QaPromotionStatus> = {},
): QaPromotionStatus => ({
  qaBranch: 'uat',
  targetBranch: 'main',
  headSha: 'a'.repeat(40),
  scope: 'project',
  deliveryProject: null,
  run: null,
  repositories: [],
  requirementsChanged: false,
  eligible: false,
  reasons: ['No QA checklist is shared to this project'],
  repositoryDelivered: false,
  iterationDelivered: false,
  iteration: null,
  reasonCodes: [],
  pullRequest: null,
  canMerge: false,
  canOverride: false,
  ...overrides,
});

const makePromotionService = (
  overrides: Partial<jest.Mocked<QaPromotionService>> = {},
) =>
  ({
    getStatus: jest.fn().mockResolvedValue(promotionStatusFixture()),
    merge: jest.fn(),
    ...overrides,
  }) as unknown as jest.Mocked<QaPromotionService>;

async function compilePromotionController(
  promotionService: QaPromotionService,
) {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [ProjectQaPromotionController],
    providers: [{ provide: QaPromotionService, useValue: promotionService }],
  })
    .overrideGuard(
      require('#kernel/auth/session-auth.guard.js').SessionAuthGuard,
    )
    .useValue({ canActivate: () => true })
    .overrideGuard(require('#kernel/composition/index.js').CapabilityGuard)
    .useValue({ canActivate: () => true })
    .compile();
  return module.get(ProjectQaPromotionController);
}

describe('ProjectQaPromotionController.status', () => {
  it('passes the full actor context and returns the service result verbatim', async () => {
    const status = promotionStatusFixture({ eligible: true, canMerge: true });
    const promotionService = makePromotionService({
      getStatus: jest.fn().mockResolvedValue(status),
    });
    const controller = await compilePromotionController(promotionService);

    const result = await controller.status(makeRequest(), 'project-1');

    expect(promotionService.getStatus).toHaveBeenCalledWith('project-1', {
      userId: 'user-1',
      userLogin: 'tone',
      oauthToken: 'token-1',
    });
    expect(result).toBe(status);
  });
});

describe('ProjectQaPromotionController.merge', () => {
  it('passes the full actor context and returns the merge result verbatim', async () => {
    const promotionService = makePromotionService({
      merge: jest.fn().mockResolvedValue({
        merged: true,
        sha: 'merged-sha',
        message: 'Merged.',
        pullRequest: { number: 42, url: 'https://github.com/org/repo/pull/42' },
      }),
    });
    const controller = await compilePromotionController(promotionService);

    const result = await controller.merge(makeRequest(), 'project-1');

    expect(promotionService.merge).toHaveBeenCalledWith(
      'project-1',
      {
        userId: 'user-1',
        userLogin: 'tone',
        oauthToken: 'token-1',
      },
      undefined,
    );
    expect(result).toEqual({
      merged: true,
      sha: 'merged-sha',
      message: 'Merged.',
      pullRequest: { number: 42, url: 'https://github.com/org/repo/pull/42' },
    });
  });

  it('propagates a 403 for a caller who is not lead|admin', async () => {
    const promotionService = makePromotionService({
      merge: jest.fn().mockRejectedValue(new ForbiddenException()),
    });
    const controller = await compilePromotionController(promotionService);

    await expect(controller.merge(makeRequest(), 'project-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('propagates a 409 QA_PROMOTION_BLOCKED unchanged', async () => {
    const promotionService = makePromotionService({
      merge: jest.fn().mockRejectedValue(
        new ConflictException({
          code: 'QA_PROMOTION_BLOCKED',
          message: 'QA promotion is not eligible yet.',
          reasons: ['No QA checklist is shared to this project'],
        }),
      ),
    });
    const controller = await compilePromotionController(promotionService);

    await expect(controller.merge(makeRequest(), 'project-1')).rejects.toThrow(
      ConflictException,
    );
  });
});

describe('DeliveryProjectPromotionController.mergeAll', () => {
  it('passes the full actor context and returns the result verbatim', async () => {
    const result = {
      repositories: [
        {
          projectId: 'p-api',
          repoFullName: 'acme/api',
          merged: true,
          how: 'merged',
          message: null,
        },
      ],
      delivered: true,
      iteration: { id: 'it-1', number: 1, status: 'delivered' },
    };
    const promotionService = makePromotionService({
      mergeAll: jest.fn().mockResolvedValue(result),
    });
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DeliveryProjectPromotionController],
      providers: [{ provide: QaPromotionService, useValue: promotionService }],
    })
      .overrideGuard(
        require('#kernel/auth/session-auth.guard.js').SessionAuthGuard,
      )
      .useValue({ canActivate: () => true })
      .overrideGuard(require('#kernel/composition/index.js').CapabilityGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const controller = module.get(DeliveryProjectPromotionController);

    const answer = await controller.mergeAll(makeRequest(), 'dp-1');

    expect(promotionService.mergeAll).toHaveBeenCalledWith(
      'dp-1',
      {
        userId: 'user-1',
        userLogin: 'tone',
        oauthToken: 'token-1',
      },
      undefined,
    );
    expect(answer).toBe(result);
  });
});
