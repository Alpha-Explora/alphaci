import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { PlatformAdminGuard } from '#modules/identity-access/admin/index.js';
import { directoryCallerFrom } from '#modules/identity-access/directory/index.js';
import { CreateGroupDto } from './dto/create-group.dto';
import { QueryActivityDto } from './dto/query-activity.dto';
import { RemoveMemberDto } from './dto/remove-member.dto';
import { TransferGroupDto } from './dto/transfer-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { GroupActivityService } from '../application/group-activity.service';
import { AddGroupMemberDto } from './dto/add-group-member.dto';
import { GroupMembersService } from '../application/group-members.service';
import { GroupsService } from '../application/groups.service';
import { QueryString } from '#kernel/http/query-string.decorator';

@Controller('groups')
@UseGuards(SessionAuthGuard)
export class GroupsController {
  constructor(
    private readonly groupsService: GroupsService,
    private readonly membersService: GroupMembersService,
    private readonly activityService: GroupActivityService,
  ) {}

  @Post()
  createGroup(@Req() req: Request, @Body() body: CreateGroupDto) {
    return this.groupsService.createGroup(this.requireUserId(req), body);
  }

  @Get()
  getMyGroups(@Req() req: Request) {
    return this.groupsService.getMyGroups(this.requireUserId(req));
  }

  @Get(':groupId')
  getGroup(@Req() req: Request, @Param('groupId') groupId: string) {
    return this.groupsService.getGroup(groupId, this.requireUserId(req));
  }

  @Patch(':groupId')
  updateGroup(
    @Req() req: Request,
    @Param('groupId') groupId: string,
    @Body() body: UpdateGroupDto,
  ) {
    return this.groupsService.updateGroup(
      groupId,
      this.requireUserId(req),
      body,
    );
  }

  @Post(':groupId/archive')
  archiveGroup(@Req() req: Request, @Param('groupId') groupId: string) {
    return this.groupsService.archiveGroup(groupId, this.requireUserId(req));
  }

  @Delete(':groupId')
  deleteGroup(@Req() req: Request, @Param('groupId') groupId: string) {
    return this.groupsService.deleteGroup(groupId, this.requireUserId(req));
  }

  @Post(':groupId/reopen')
  reopenGroup(@Req() req: Request, @Param('groupId') groupId: string) {
    return this.groupsService.reopenGroup(groupId, this.requireUserId(req));
  }

  @Post(':groupId/transfer')
  @UseGuards(SessionAuthGuard, PlatformAdminGuard)
  transferGroup(
    @Req() req: Request,
    @Param('groupId') groupId: string,
    @Body() body: TransferGroupDto,
  ) {
    return this.groupsService.transferManager(
      groupId,
      this.requireUserId(req),
      body.newManagerUserId,
    );
  }

  @Get(':groupId/members')
  listMembers(@Req() req: Request, @Param('groupId') groupId: string) {
    return this.groupsService.listMembers(groupId, this.requireUserId(req));
  }

  @Post(':groupId/members')
  addMember(
    @Req() req: Request,
    @Param('groupId') groupId: string,
    @Body() body: AddGroupMemberDto,
  ) {
    return this.membersService.addMember(groupId, directoryCallerFrom(req), {
      userId: body.userId,
      ...(body.deliveryProjectIds !== undefined && {
        deliveryProjectIds: body.deliveryProjectIds,
      }),
    });
  }

  @Get(':groupId/eligible-users')
  searchEligibleUsers(
    @Req() req: Request,
    @Param('groupId') groupId: string,
    @QueryString('search') search = '',
  ) {
    return this.groupsService.searchEligibleMembers(
      groupId,
      directoryCallerFrom(req),
      search,
    );
  }

  @Delete(':groupId/members/:memberId')
  removeMember(
    @Req() req: Request,
    @Param('groupId') groupId: string,
    @Param('memberId') memberId: string,
    @Body() body?: RemoveMemberDto,
  ) {
    return this.groupsService.removeMember(
      groupId,
      this.requireUserId(req),
      memberId,
      body?.reason,
    );
  }

  @Get(':groupId/activity')
  listActivity(
    @Req() req: Request,
    @Param('groupId') groupId: string,
    @Query() query: QueryActivityDto,
  ) {
    return this.activityService.listActivity(
      groupId,
      this.requireUserId(req),
      query,
    );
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
