import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import type {
  CatalogCategoriesResponse,
  CatalogTemplatesResponse,
  CentralWorkflowTagsResponse,
  ProjectOptionsResponse,
} from '@alphaci/api-contracts';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
} from '#kernel/ports/github.port';
import { ListCatalogQueryDto } from '../application/catalog/dto/list-catalog-query.dto';
import { CatalogService } from '../application/catalog/catalog.service';

@Controller('catalog')
@UseGuards(SessionAuthGuard)
export class CatalogController {
  constructor(
    private readonly catalogService: CatalogService,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubRepositoriesPort,
  ) {}

  @Get('project-options')
  getProjectOptions(): ProjectOptionsResponse {
    return {
      ...this.catalogService.getProjectOptions(),
      enforcedOrg: this.githubService.getEnforcedOrg(),
    };
  }

  @Get('central-workflow-tags')
  async centralWorkflowTags(): Promise<CentralWorkflowTagsResponse> {
    return this.catalogService.getCentralWorkflowTags();
  }

  @Get('categories')
  async categories(): Promise<CatalogCategoriesResponse> {
    return {
      categories: await this.catalogService.listCategories(),
    };
  }

  @Get('templates')
  async templates(
    @Query() query: ListCatalogQueryDto,
  ): Promise<CatalogTemplatesResponse> {
    return {
      templates: await this.catalogService.listTemplates(query),
    };
  }

  @Get('templates/:templateId')
  async templateById(@Param('templateId') templateId: string) {
    const template = await this.catalogService.getTemplateById(templateId);
    if (!template) {
      throw new NotFoundException(`Template '${templateId}' not found`);
    }

    return {
      template,
    };
  }
}
