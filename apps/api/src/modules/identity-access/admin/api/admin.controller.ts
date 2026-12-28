import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  FEEDBACK_STATUSES,
  isFeedbackStatus,
} from '#kernel/ports/feedback.port';
import { AdminService } from '../application/admin.service';
import { GrantRoleDto } from './dto/grant-role.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { SetAppRoleDto } from './dto/set-app-role.dto';
import { SetNotificationSwitchDto } from './dto/set-notification-switch.dto';
import { SetSpecialAccessDto } from './dto/set-special-access.dto';
import { PlatformAdminGuard } from './guards/platform-admin.guard';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { QueryString } from '#kernel/http/query-string.decorator';
import { TriageFeedbackDto } from './dto/triage-feedback.dto';

@Controller('admin')
@UseGuards(SessionAuthGuard, PlatformAdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('users')
  listUsers(@Req() req: Request, @Query() query: ListUsersQueryDto) {
    return this.adminService.listUsers(this.actorId(req), {
      search: query.search,
      limit: query.limit,
      offset: query.offset,
    });
  }

  @Get('users/:id')
  getUser(@Req() req: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.adminService.getUserDetail(this.actorId(req), id);
  }

  @Get('users/:id/errors')
  getUserErrors(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.adminService.getUserErrors(this.actorId(req), id);
  }

  @Get('admins')
  listAdmins() {
    return this.adminService.listAdmins();
  }

  @Post('users/:id/role')
  @UseGuards(SuperAdminGuard)
  grantRole(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: GrantRoleDto,
  ) {
    return this.adminService.grantRole(this.actorId(req), id, dto.role);
  }

  @Delete('users/:id/role')
  @UseGuards(SuperAdminGuard)
  revokeRole(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.adminService.revokeRole(this.actorId(req), id);
  }

  @Patch('users/:id/app-role')
  setAppRole(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetAppRoleDto,
  ) {
    return this.adminService.setAppRole(this.actorId(req), id, dto.role);
  }

  @Post('users/:id/app-role/reset')
  resetAppRole(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.adminService.resetAppRoleToGithub(this.actorId(req), id);
  }

  @Patch('users/:id/special-access')
  setSpecialAccess(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetSpecialAccessDto,
  ) {
    return this.adminService.setSpecialAccess(
      this.actorId(req),
      id,
      dto.access,
    );
  }

  @Get('feedback')
  listFeedback(@Req() req: Request, @QueryString('status') status?: string) {
    if (!status) return this.adminService.listFeedback(this.actorId(req));
    if (!isFeedbackStatus(status))
      throw new BadRequestException(
        `status must be one of: ${FEEDBACK_STATUSES.join(', ')}`,
      );
    return this.adminService.listFeedback(this.actorId(req), status);
  }

  @Patch('feedback/:id')
  triageFeedback(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: TriageFeedbackDto,
  ) {
    return this.adminService.triageFeedback(this.actorId(req), id, body);
  }

  @Get('access-log')
  getAccessLog(@Req() req: Request) {
    return this.adminService.getAccessLog(this.actorId(req));
  }

  @Get('notification-switch')
  getNotificationSwitch() {
    return this.adminService.getNotificationSwitch();
  }

  @Put('notification-switch')
  setNotificationSwitch(
    @Req() req: Request,
    @Body() dto: SetNotificationSwitchDto,
  ) {
    return this.adminService.setNotificationSwitch(
      this.actorId(req),
      dto.enabled,
    );
  }

  private actorId(req: Request): string {
    const userId = req.session?.user?.id ?? req.session?.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    return userId;
  }
}
