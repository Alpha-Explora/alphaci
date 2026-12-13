'use client';

import type { ReactNode } from 'react';

import { itemStatusTone } from '../../model/qa-run-rules';
import type { QaRunItemStatus } from '../../model/qa-run-types';
import { BlockedIcon, CheckIcon, CrossIcon } from './studio-icons';

const STATUS_GLYPHS: Partial<Record<QaRunItemStatus, () => ReactNode>> = {
  passed: CheckIcon,
  failed: CrossIcon,
  blocked: BlockedIcon,
};

export function StatusMarker({
  status,
  index,
}: Readonly<{ status: QaRunItemStatus; index: number }>) {
  const Glyph = STATUS_GLYPHS[status];
  return (
    <span
      className={`qa-marker qa-marker--${itemStatusTone(status)}`}
      aria-hidden="true"
    >
      {Glyph ? <Glyph /> : String(index + 1).padStart(2, '0')}
    </span>
  );
}
