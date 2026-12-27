import type {
  ProjectBoard,
  SaveBoardColumnsRequest,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

function path(deliveryProjectId: string, rest = ''): string {
  return `/delivery-projects/${encodeURIComponent(deliveryProjectId)}/board${rest}`;
}

export const boardRepository = {
  get(deliveryProjectId: string): Promise<ProjectBoard> {
    return request<ProjectBoard>(path(deliveryProjectId));
  },
  saveColumns(
    deliveryProjectId: string,
    input: SaveBoardColumnsRequest,
  ): Promise<ProjectBoard> {
    return request<ProjectBoard>(path(deliveryProjectId, '/columns'), {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
};
