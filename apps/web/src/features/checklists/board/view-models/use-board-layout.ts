'use client';

import { createStoredSetting } from '@/shared/browser/create-stored-setting';

import {
  BOARD_GROUPING_KEY,
  boardGroupingFrom,
  FOLDED_COLUMNS_KEY,
  isFolded,
  toggleFolded,
  type BoardGrouping,
} from '../../model/board-lane-rules';

export const useBoardGrouping = createStoredSetting<BoardGrouping>(
  BOARD_GROUPING_KEY,
  boardGroupingFrom,
  String,
);

const useStoredFolds = createStoredSetting<string>(
  FOLDED_COLUMNS_KEY,
  (stored) => stored ?? '',
  String,
);

export interface FoldedColumns {
  has: (columnId: string) => boolean;
  toggle: (columnId: string) => void;
}

export function useFoldedColumns(deliveryProjectId: string): FoldedColumns {
  const [stored, setStored] = useStoredFolds();
  return {
    has: (columnId) => isFolded(stored, deliveryProjectId, columnId),
    toggle: (columnId) =>
      setStored(toggleFolded(stored, deliveryProjectId, columnId)),
  };
}
