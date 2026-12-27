import type {
  ImportableRepositoriesResponse,
  ImportRepositoriesRequest,
  ImportRepositoriesResponse,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export function getImportableRepositories(): Promise<ImportableRepositoriesResponse> {
  return request<ImportableRepositoriesResponse>(
    '/repository-imports/repositories',
  );
}

export function importRepositories(
  payload: ImportRepositoriesRequest,
): Promise<ImportRepositoriesResponse> {
  return request<ImportRepositoriesResponse>('/repository-imports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
