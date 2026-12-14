import { BadRequestException, ConflictException } from '@nestjs/common';

export const PROJECT_NAME_TAKEN = 'PROJECT_NAME_TAKEN';
export const PROJECT_NAME_REQUIRED = 'PROJECT_NAME_REQUIRED';

export class ProjectNameRequiredException extends BadRequestException {
  constructor() {
    super({
      code: PROJECT_NAME_REQUIRED,
      message:
        'Name the Project (projectName) or choose an existing one (deliveryProjectId).',
    });
  }
}

export class ProjectNameTakenException extends ConflictException {
  constructor(name: string) {
    super({
      code: PROJECT_NAME_TAKEN,
      message: `A Project named "${name}" already exists in this team.`,
    });
  }
}

export const ACTIVE_PROJECT_NAME_EXISTS_SQL = `
  SELECT 1 FROM hierarchy.delivery_projects
  WHERE group_id = $1
    AND status <> 'archived'
    AND lower(btrim(name)) = lower(btrim($2))
  LIMIT 1;
`;

export const PROJECT_NAME_HOLDERS_SQL = `
  SELECT id FROM hierarchy.delivery_projects
  WHERE group_id = $1
    AND status <> 'archived'
    AND lower(btrim(name)) = lower(btrim($2));
`;

export function projectNameLockKey(groupId: string, name: string): string {
  return `delivery_project_name:${groupId}:${name.trim().toLowerCase()}`;
}
