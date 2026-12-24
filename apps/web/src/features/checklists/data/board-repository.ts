import type {
  ProjectBoard,
  SaveBoardColumnsRequest,
  UpdateBoardCardRequest,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

function path(deliveryProjectId: string, rest = ''): string {
  return `/delivery-projects/${encodeURIComponent(deliveryProjectId)}/board${rest}`;
}

export const boardRepository = {
  get(deliveryProjectId: string): Promise<ProjectBoard> {
    return request<ProjectBoard>(path(deliveryProjectId));
  },
  updateCard(
    deliveryProjectId: string,
    cardId: string,
    input: UpdateBoardCardRequest,
  ): Promise<ProjectBoard> {
    return request<ProjectBoard>(
      path(deliveryProjectId, `/cards/${encodeURIComponent(cardId)}`),
      { method: 'PATCH', body: JSON.stringify(input) },
    );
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
