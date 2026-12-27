import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { MoveRepositoryDto } from './dto/move-repository.dto';
import { RenameRepositoryDto } from './dto/rename-repository.dto';
import { RepositoriesService } from '../application/repositories.service';
import { RepositoryLifecycleService } from '../application/repository-lifecycle.service';

@Controller('repositories')
@UseGuards(SessionAuthGuard)
export class RepositoriesController {
  constructor(
    private readonly repositoriesService: RepositoriesService,
    private readonly lifecycle: RepositoryLifecycleService,
  ) {}

  @Get(':repositoryId')
  getRepository(
    @Req() req: Request,
    @Param('repositoryId') repositoryId: string,
  ) {
    return this.repositoriesService.getRepository(
      repositoryId,
      this.requireUserId(req),
    );
  }

  @Patch(':repositoryId')
  renameRepository(
    @Req() req: Request,
    @Param('repositoryId') repositoryId: string,
    @Body() body: RenameRepositoryDto,
  ) {
    return this.lifecycle.rename(
      repositoryId,
      this.requireUserId(req),
      body.name,
    );
  }

  @Post(':repositoryId/move')
  moveRepository(
    @Req() req: Request,
    @Param('repositoryId') repositoryId: string,
    @Body() body: MoveRepositoryDto,
  ) {
    return this.repositoriesService.moveRepository(
      repositoryId,
      this.requireUserId(req),
      body.deliveryProjectId,
      body.confirmAccessChange === true,
    );
  }

  @Post(':repositoryId/archive')
  archiveRepository(
    @Req() req: Request,
    @Param('repositoryId') repositoryId: string,
  ) {
    return this.lifecycle.setArchived(
      repositoryId,
      this.requireUserId(req),
      true,
    );
  }

  @Post(':repositoryId/restore')
  restoreRepository(
    @Req() req: Request,
    @Param('repositoryId') repositoryId: string,
  ) {
    return this.lifecycle.setArchived(
      repositoryId,
      this.requireUserId(req),
      false,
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
