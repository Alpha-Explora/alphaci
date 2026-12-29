import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { PersonNameEntry } from '@alphaci/api-contracts';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { MemberDirectoryService } from '../application/member-directory.service';
import type {
  DirectoryDescription,
  DirectoryListing,
} from '../domain/directory.types';
import { directoryCallerFrom } from './directory-caller';
import { SearchDirectoryDto } from './dto/search-directory.dto';

@Controller('directory')
@UseGuards(SessionAuthGuard)
export class DirectoryController {
  constructor(private readonly directory: MemberDirectoryService) {}

  @Get()
  describe(): DirectoryDescription {
    return this.directory.describe();
  }

  @Get('names')
  listNames(@Req() req: Request): Promise<PersonNameEntry[]> {
    return this.directory.listNames(directoryCallerFrom(req).userId);
  }

  @Get('members')
  listMembers(
    @Req() req: Request,
    @Query() query: SearchDirectoryDto,
  ): Promise<DirectoryListing> {
    return this.directory.listForCaller(directoryCallerFrom(req), query);
  }
}
