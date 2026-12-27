import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type {
  ImportableRepositoriesResponse,
  ImportRepositoriesResponse,
} from '@alphaci/api-contracts';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import { unauthorized } from '#kernel/http/coded-errors';
import { ImportRepositoriesDto } from '../application/repository-import/dto/import-repositories.dto';
import {
  RepositoryImportService,
  type ImportCaller,
} from '../application/repository-import/repository-import.service';

function callerOf(req: Request): ImportCaller {
  const user = req.session.user;
  if (!user?.id || !user.login) {
    throw unauthorized('AUTHENTICATION_REQUIRED', 'Sign in to continue.');
  }
  return { userId: user.id, login: user.login };
}

@Controller('repository-imports')
export class RepositoryImportController {
  constructor(private readonly repositoryImport: RepositoryImportService) {}

  @Get('repositories')
  @UseGuards(SessionAuthGuard)
  listRepositories(
    @Req() req: Request,
  ): Promise<ImportableRepositoriesResponse> {
    return this.repositoryImport.listRepositories(callerOf(req));
  }

  @Post()
  @HttpCode(200)
  @UseGuards(SessionAuthGuard, SubscriptionGuard)
  importRepositories(
    @Req() req: Request,
    @Body() body: ImportRepositoriesDto,
  ): Promise<ImportRepositoriesResponse> {
    return this.repositoryImport.importRepositories(callerOf(req), body);
  }
}
