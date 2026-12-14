import {
  Controller,
  Get,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type {
  MyAssignedRepositoriesResponse,
  MyGroupsResponse,
} from '@alphaci/api-contracts';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { AssignmentsRepository } from '../infrastructure/assignments.repository';
import { GroupsRepository } from '../infrastructure/groups.repository';

@Controller('me')
@UseGuards(SessionAuthGuard)
export class MeController {
  constructor(
    private readonly groupsRepository: GroupsRepository,
    private readonly assignmentsRepository: AssignmentsRepository,
  ) {}

  @Get('groups')
  async getMyGroups(@Req() req: Request): Promise<MyGroupsResponse> {
    const items = await this.groupsRepository.listForUser(
      this.requireUserId(req),
    );
    return { items };
  }

  @Get('assigned-repositories')
  async getMyAssignedRepositories(
    @Req() req: Request,
  ): Promise<MyAssignedRepositoriesResponse> {
    const items =
      await this.assignmentsRepository.listActiveOrPendingForUserWithRepository(
        this.requireUserId(req),
      );
    return { items };
  }

  private requireUserId(req: Request): string {
    const user = req.session.user;
    const userId = user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    return userId;
  }
}
