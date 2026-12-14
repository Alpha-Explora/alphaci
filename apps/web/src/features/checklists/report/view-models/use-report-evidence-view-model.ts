'use client';

import { useEffect, useState } from 'react';

import { qaAttachmentsRepository } from '../../data/qa-attachments-repository';
import type { QaProjectReport } from '../../model/project-report-types';
import {
  reportEvidence,
  reportHasEvidence,
} from '../../model/qa-attachment-rules';
import type {
  QaAttachment,
  QaAttachmentRef,
} from '../../model/qa-attachment-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type ReportEvidenceStatus = 'none' | 'loading' | 'ready' | 'error';

export interface ReportEvidenceItem {
  ref: QaAttachmentRef;
  attachment: QaAttachment | null;
}

export interface ReportEvidenceViewModel {
  status: ReportEvidenceStatus;
  forItem: (refs: ReadonlyArray<QaAttachmentRef>) => ReportEvidenceItem[];
  imageSettled: (attachmentId: string) => void;
  settled: boolean;
}

interface Loaded {
  key: string;
  list: QaAttachment[] | null;
}

function expectedImageIds(
  report: QaProjectReport,
  list: ReadonlyArray<QaAttachment>,
): string[] {
  return report.run.items.flatMap((item) =>
    reportEvidence(item.attachments, list).flatMap((entry) =>
      entry.attachment?.url ? [entry.attachment.id] : [],
    ),
  );
}

function statusOf(
  wanted: boolean,
  loaded: Loaded | null,
  key: string,
): ReportEvidenceStatus {
  if (!wanted) return 'none';
  if (!loaded || loaded.key !== key) return 'loading';
  return loaded.list ? 'ready' : 'error';
}

function isSettled(
  status: ReportEvidenceStatus,
  expected: ReadonlyArray<string>,
  settled: ReadonlySet<string>,
): boolean {
  if (status === 'loading') return false;
  return status !== 'ready' || expected.every((id) => settled.has(id));
}

export function useReportEvidenceViewModel(options: {
  deliveryProjectId: string;
  runId: string;
  report: QaProjectReport | null;
}): ReportEvidenceViewModel {
  const { deliveryProjectId, runId, report } = options;
  const key = `${deliveryProjectId}/${runId}`;
  const wanted = report !== null && reportHasEvidence(report.run.items);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [settledIds, setSettledIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!wanted) return;
    const lease = requests.begin();
    qaAttachmentsRepository.listForRun(deliveryProjectId, runId).then(
      (list) => {
        if (lease.isCurrent())
          setLoaded({ key: `${deliveryProjectId}/${runId}`, list });
      },
      () => {
        if (lease.isCurrent())
          setLoaded({ key: `${deliveryProjectId}/${runId}`, list: null });
      },
    );
  }, [deliveryProjectId, runId, wanted, requests]);

  const status = statusOf(wanted, loaded, key);
  const list = (status === 'ready' && loaded?.list) || [];
  const expected = report ? expectedImageIds(report, list) : [];

  return {
    status,
    forItem: (refs) => reportEvidence(refs, list),
    imageSettled: (attachmentId) =>
      setSettledIds((previous) =>
        previous.has(attachmentId)
          ? previous
          : new Set(previous).add(attachmentId),
      ),
    settled: isSettled(status, expected, settledIds),
  };
}
