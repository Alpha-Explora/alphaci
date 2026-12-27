import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { AddDeliveryProjectMemberDto } from './dto/add-delivery-project-member.dto';
import { ArchiveDeliveryProjectDto } from './dto/archive-delivery-project.dto';
import { DeleteDeliveryProjectDto } from './dto/delete-delivery-project.dto';
import { SetDevLeadDto } from './dto/set-dev-lead.dto';
import { UpdateDeliveryProjectDto } from './dto/update-delivery-project.dto';
import { RepositoriesService } from '../application/repositories.service';
import { DeliveryProjectMembersService } from '../application/delivery-project-members.service';
import { DeliveryProjectsService } from '../application/delivery-projects.service';
import { ProjectDevLeadService } from '../application/project-dev-lead.service';

@Controller('delivery-projects')
@UseGuards(SessionAuthGuard)
export class DeliveryProjectsController {
  constructor(
    private readonly deliveryProjectsService: DeliveryProjectsService,
    private readonly repositoriesService: RepositoriesService,
    private readonly membersService: DeliveryProjectMembersService,
    private readonly devLeadService: ProjectDevLeadService,
  ) {}

  @Get(':deliveryProjectId')
  getDeliveryProject(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ) {
    return this.deliveryProjectsService.getDeliveryProject(
      deliveryProjectId,
      this.requireUserId(req),
    );
  }

  @Patch(':deliveryProjectId')
  updateDeliveryProject(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: UpdateDeliveryProjectDto,
  ) {
    return this.deliveryProjectsService.updateDeliveryProject(
      deliveryProjectId,
      this.requireUserId(req),
      body,
    );
  }

  @Post(':deliveryProjectId/archive')
  archiveDeliveryProject(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: ArchiveDeliveryProjectDto,
  ) {
    return this.deliveryProjectsService.archiveDeliveryProject(
      deliveryProjectId,
      this.requireUserId(req),
      body.archiveRepositories === true,
    );
  }

  @Post(':deliveryProjectId/reopen')
  reopenDeliveryProject(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ) {
    return this.deliveryProjectsService.reopenDeliveryProject(
      deliveryProjectId,
      this.requireUserId(req),
    );
  }

  @Delete(':deliveryProjectId')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  deleteDeliveryProject(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: DeleteDeliveryProjectDto,
  ) {
    return this.deliveryProjectsService.deleteDeliveryProject(
      deliveryProjectId,
      this.requireUserId(req),
      body,
      req.session.githubAccessToken,
    );
  }

  @Get(':deliveryProjectId/members')
  listMembers(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ) {
    return this.membersService.listMembers(
      deliveryProjectId,
      this.requireUserId(req),
    );
  }

  @Post(':deliveryProjectId/members')
  addMember(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: AddDeliveryProjectMemberDto,
  ) {
    return this.membersService.addMember(
      deliveryProjectId,
      this.requireUserId(req),
      body,
    );
  }

  @Post(':deliveryProjectId/members/sync')
  resyncMembers(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ) {
    return this.membersService.resyncDevelopers(
      deliveryProjectId,
      this.requireUserId(req),
    );
  }

  @Delete(':deliveryProjectId/members/:memberUserId')
  removeMember(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Param('memberUserId') memberUserId: string,
  ) {
    return this.membersService.removeMember(
      deliveryProjectId,
      this.requireUserId(req),
      memberUserId,
    );
  }

  @Put(':deliveryProjectId/dev-lead')
  setDevLead(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: SetDevLeadDto,
  ) {
    return this.devLeadService.setDevLead(
      deliveryProjectId,
      this.requireUserId(req),
      body.userId,
    );
  }

  @Get(':deliveryProjectId/repositories')
  listRepositories(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ) {
    return this.repositoriesService.listRepositories(
      deliveryProjectId,
      this.requireUserId(req),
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
