'use client';

import type { CiRunReportRef } from '../../model/ci-run-report-types';
import { useCiRunReportExportViewModel } from '../view-models/use-qa-export-view-model';
import { ExportMenu, ExportStatus } from './export-menu';

export function CiRunReportExport({ run }: Readonly<{ run: CiRunReportRef }>) {
  const exporter = useCiRunReportExportViewModel(run);
  return (
    <div>
      <ExportMenu vm={exporter} label="Export results" />
      <ExportStatus vm={exporter} />
    </div>
  );
}
