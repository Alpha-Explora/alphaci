import { BadRequestException } from '@nestjs/common';

import { DeploymentPolicyViolation } from '../domain/deployment-target.policy';
import type { CreateDeploymentTargetDto } from '../api/dto/create-deployment-target.dto';
import {
  buildCreateTargetPersistInput,
  buildCreateTargetTokenInput,
  mapSlotViolation,
} from './create-deployment-target.steps';

function tokenDto(
  overrides: Partial<CreateDeploymentTargetDto> = {},
): CreateDeploymentTargetDto {
  return {
    action: 'create',
    slot: 'backend',
    ownershipMode: 'byo',
    provider: 'render',
    ...overrides,
  };
}

describe('create-deployment-target.steps', () => {
  describe('mapSlotViolation', () => {
    it('converts DeploymentPolicyViolation to BadRequestException with policyError.message', () => {
      expect(() =>
        mapSlotViolation(
          new DeploymentPolicyViolation({
            code: 'provider_slot_not_supported',
            message: 'backend-only',
          }),
        ),
      ).toThrow(BadRequestException);
      expect(() =>
        mapSlotViolation(
          new DeploymentPolicyViolation({
            code: 'provider_slot_not_supported',
            message: 'backend-only',
          }),
        ),
      ).toThrow('backend-only');
    });

    it('rethrows a generic Error', () => {
      expect(() => mapSlotViolation(new Error('boom'))).toThrow('boom');
      expect(() => mapSlotViolation(new Error('boom'))).not.toThrow(
        BadRequestException,
      );
    });
  });

  describe('buildCreateTargetPersistInput', () => {
    it('stores provider settings in provider metadata, over what the provider returned', () => {
      const persisted = buildCreateTargetPersistInput({
        projectId: 'project-1',
        dto: tokenDto({ projectName: 'orders-api' }),
        repoFullName: 'tone/orders-api',
        target: {
          id: 'srv-1',
          name: 'orders-api-uat',
          metadata: { renderServiceUrl: 'https://x', renderRegion: null },
        },
        providerTargetPolicy: {
          settings: { renderRegion: 'singapore', renderEnvironmentName: 'uat' },
          providerInput: {},
          providerMetadata: {},
        },
        deploymentStrategy: 'render_git_connected',
      });

      expect(persisted.providerMetadata).toEqual({
        renderServiceUrl: 'https://x',
        renderRegion: 'singapore',
        renderEnvironmentName: 'uat',
      });
      expect(persisted).not.toHaveProperty('renderRegion');
    });
  });

  describe('buildCreateTargetTokenInput', () => {
    it('omits providerConnectionId when it is absent', () => {
      expect(buildCreateTargetTokenInput(tokenDto())).toEqual({
        ownershipMode: 'byo',
      });
    });

    it('includes providerConnectionId when it is present', () => {
      expect(
        buildCreateTargetTokenInput(
          tokenDto({ providerConnectionId: 'connection-1' }),
        ),
      ).toEqual({
        ownershipMode: 'byo',
        providerConnectionId: 'connection-1',
      });
    });
  });
});
