'use client';

import { useEffect, useRef, useState } from 'react';

import { downloadBlob } from '@/shared/browser/download-blob';

import { ciRunReportRepository } from '../../data/ci-run-report-repository';
import { projectQaRunsRepository } from '../../data/project-qa-runs-repository';
import { qaRunsRepository } from '../../data/qa-runs-repository';
import {
  ciRunReportFilename,
  ciRunReportPageHref,
} from '../../model/ci-run-report-rules';
import type { CiRunReportRef } from '../../model/ci-run-report-types';
import {
  normalizeProjectReport,
  projectReportFilename,
  projectReportPageHref,
} from '../../model/project-report-rules';
import {
  exportErrorMessage,
  reportFilename,
  reportPageHref,
} from '../../model/qa-report-rules';

export type QaExportStatus =
  'idle' | 'copying' | 'copied' | 'downloading' | 'failed';

export interface QaExportViewModel {
  status: QaExportStatus;
  message: string | null;
  pdfHref: string;
  copyMarkdown: () => Promise<void>;
  downloadJson: () => Promise<void>;
  downloadExcel: (() => Promise<void>) | null;
  dismiss: () => void;
}

export interface QaExportSource {
  pdfHref: string;
  fetchMarkdown: () => Promise<string>;
  fetchJson: () => Promise<{ filename: string; report: unknown }>;
  fetchExcel?: () => Promise<{ filename: string; workbook: Blob }>;
}

export const COPIED_RESET_MS = 2_500;

const COPIED_MESSAGE = 'PR Markdown copied to the clipboard.';

async function writeClipboard(text: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    throw new Error('Clipboard API unavailable');
  }
  await navigator.clipboard.writeText(text);
}

export function useExportViewModel(source: QaExportSource): QaExportViewModel {
  const [status, setStatus] = useState<QaExportStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const resetTimer = useRef<number | null>(null);
  const busy = useRef(false);

  function clearTimer() {
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = null;
  }

  useEffect(() => clearTimer, []);

  function begin(next: QaExportStatus): boolean {
    if (busy.current) return false;
    busy.current = true;
    clearTimer();
    setStatus(next);
    setMessage(null);
    return true;
  }

  function fail(text: string) {
    busy.current = false;
    setStatus('failed');
    setMessage(text);
  }

  function dismiss() {
    clearTimer();
    setStatus('idle');
    setMessage(null);
  }

  async function copyMarkdown() {
    if (!begin('copying')) return;
    let markdown: string;
    try {
      markdown = await source.fetchMarkdown();
    } catch (cause) {
      fail(exportErrorMessage('copy-fetch', cause));
      return;
    }
    try {
      await writeClipboard(markdown);
    } catch (cause) {
      fail(exportErrorMessage('copy-clipboard', cause));
      return;
    }
    busy.current = false;
    setStatus('copied');
    setMessage(COPIED_MESSAGE);
    resetTimer.current = window.setTimeout(dismiss, COPIED_RESET_MS);
  }

  async function downloadJson() {
    if (!begin('downloading')) return;
    try {
      const { filename, report } = await source.fetchJson();
      const body = `${JSON.stringify(report, null, 2)}\n`;
      downloadBlob(filename, new Blob([body], { type: 'application/json' }));
      busy.current = false;
      setStatus('idle');
    } catch (cause) {
      fail(exportErrorMessage('download', cause));
    }
  }

  async function downloadExcel() {
    if (!source.fetchExcel || !begin('downloading')) return;
    try {
      const { filename, workbook } = await source.fetchExcel();
      downloadBlob(filename, workbook);
      busy.current = false;
      setStatus('idle');
    } catch (cause) {
      fail(exportErrorMessage('download-excel', cause));
    }
  }

  return {
    status,
    message,
    pdfHref: source.pdfHref,
    copyMarkdown,
    downloadJson,
    downloadExcel: source.fetchExcel ? downloadExcel : null,
    dismiss,
  };
}

export function useQaExportViewModel(options: {
  projectId: string;
  runId: string;
}): QaExportViewModel {
  const { projectId, runId } = options;
  return useExportViewModel({
    pdfHref: reportPageHref(projectId, runId, { print: true }),
    fetchMarkdown: () => qaRunsRepository.reportMarkdown(projectId, runId),
    fetchJson: async () => {
      const report = await qaRunsRepository.report(projectId, runId);
      return { filename: reportFilename(report, 'json'), report };
    },
    fetchExcel: async () => {
      const [report, workbook] = await Promise.all([
        qaRunsRepository.report(projectId, runId),
        qaRunsRepository.reportExcel(projectId, runId),
      ]);
      return { filename: reportFilename(report, 'xlsx'), workbook };
    },
  });
}

export function useProjectQaExportViewModel(options: {
  deliveryProjectId: string;
  runId: string;
}): QaExportViewModel {
  const { deliveryProjectId, runId } = options;
  return useExportViewModel({
    pdfHref: projectReportPageHref(deliveryProjectId, runId, { print: true }),
    fetchMarkdown: () =>
      projectQaRunsRepository.reportMarkdown(deliveryProjectId, runId),
    fetchJson: async () => {
      const body = await projectQaRunsRepository.reportBody(
        deliveryProjectId,
        runId,
      );
      const named = normalizeProjectReport(body);
      if (!named) throw new Error('The server did not return the QA report.');
      return { filename: projectReportFilename(named, 'json'), report: body };
    },
    fetchExcel: async () => {
      const [report, workbook] = await Promise.all([
        projectQaRunsRepository.report(deliveryProjectId, runId),
        projectQaRunsRepository.reportExcel(deliveryProjectId, runId),
      ]);
      return { filename: projectReportFilename(report, 'xlsx'), workbook };
    },
  });
}

export function useCiRunReportExportViewModel(
  ref: CiRunReportRef,
): QaExportViewModel {
  return useExportViewModel({
    pdfHref: ciRunReportPageHref(ref, { print: true }),
    fetchMarkdown: () => ciRunReportRepository.reportMarkdown(ref),
    fetchJson: async () => ({
      filename: ciRunReportFilename(ref, 'json'),
      report: await ciRunReportRepository.reportBody(ref),
    }),
  });
}
