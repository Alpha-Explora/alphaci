import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  LedRepository,
  ProjectDevLead,
  ProjectDevLeadPort,
} from '#kernel/ports/project-dev-lead.port';

interface DevLeadRow {
  user_id: string;
  login: string | null;
  display_name: string | null;
  delivery_project_id: string;
  project_name: string;
  group_id: string;
}

interface LedRepositoryRow {
  provisioned_project_id: string;
  name: string;
  repo_full_name: string;
  project_name: string;
}

@Injectable()
export class ProjectDevLeadsRepository implements ProjectDevLeadPort {
  constructor(private readonly databaseService: DatabaseService) {}

  async findForRepository(projectId: string): Promise<ProjectDevLead | null> {
    const result = await this.databaseService.query<DevLeadRow>(
      `
        SELECT m.user_id, u.login, u.display_name, m.delivery_project_id,
               dp.name AS project_name, dp.group_id
        FROM hierarchy.repositories AS r
        JOIN hierarchy.delivery_projects AS dp ON dp.id = r.delivery_project_id
        JOIN hierarchy.delivery_project_members AS m
          ON m.delivery_project_id = dp.id AND m.is_dev_lead
        JOIN identity.app_users AS u ON u.id = m.user_id
        WHERE r.provisioned_project_id = $1 AND u.archived_at IS NULL
        LIMIT 1;
      `,
      [projectId],
    );
    const row = result.rows[0];
    return row
      ? {
          userId: row.user_id,
          login: row.login,
          name: row.display_name,
          deliveryProjectId: row.delivery_project_id,
          projectName: row.project_name,
          groupId: row.group_id,
        }
      : null;
  }

  async listRepositoriesLedBy(
    userId: string,
    groupId: string | null,
  ): Promise<LedRepository[]> {
    const result = await this.databaseService.query<LedRepositoryRow>(
      `
        SELECT r.provisioned_project_id, r.name, r.repo_full_name,
               dp.name AS project_name
        FROM hierarchy.delivery_project_members AS m
        JOIN hierarchy.delivery_projects AS dp ON dp.id = m.delivery_project_id
        JOIN hierarchy.repositories AS r ON r.delivery_project_id = dp.id
        WHERE m.is_dev_lead AND m.user_id = $1
          AND ($2::text IS NULL OR dp.group_id::text = $2)
          AND dp.status = 'active' AND r.status <> 'archived'
          AND r.provisioned_project_id IS NOT NULL
          AND r.repo_full_name IS NOT NULL
        ORDER BY dp.name, r.name;
      `,
      [userId, groupId],
    );
    return result.rows.map((row) => ({
      projectId: row.provisioned_project_id,
      name: row.name,
      repoFullName: row.repo_full_name,
      projectName: row.project_name,
    }));
  }
}
