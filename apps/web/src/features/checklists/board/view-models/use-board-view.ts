'use client';

import { createStoredSetting } from '@/shared/browser/create-stored-setting';

import {
  BOARD_VIEW_KEY,
  boardViewFrom,
  type BoardView,
} from '../../model/board-list-rules';

export const useBoardView = createStoredSetting<BoardView>(
  BOARD_VIEW_KEY,
  boardViewFrom,
  String,
);
