import { request } from '@/shared/api/request';

import type {
  QaPromotionMergeWire,
  QaPromotionStatusWire,
} from '../model/qa-promotion-types';

function promotionPath(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}/qa/promotion`;
}

export const qaPromotionRepository = {
  promotion(projectId: string): Promise<QaPromotionStatusWire> {
    return request<QaPromotionStatusWire>(promotionPath(projectId));
  },

  mergePromotion(
    projectId: string,
    overrideReason?: string,
  ): Promise<QaPromotionMergeWire> {
    return request<QaPromotionMergeWire>(`${promotionPath(projectId)}/merge`, {
      method: 'POST',
      ...(overrideReason === undefined
        ? {}
        : { body: JSON.stringify({ overrideReason }) }),
    });
  },
};
