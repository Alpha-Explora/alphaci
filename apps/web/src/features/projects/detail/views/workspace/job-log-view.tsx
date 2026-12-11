'use client';

import { useMemo } from 'react';

import {
  parseJobLog,
  summarizeJobLog,
  type JobLogSection,
  type ToolResult,
} from '@/features/runs';

import {
  jobLogPendingMessage,
  jobLogReady,
  logUnavailableMessage,
} from '../../model/failure-log-rules';
import type { JobLogViewModel } from '../../view-models/use-run-jobs-view-model';
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceLoading,
} from './workspace-states';

export function JobLogPanel({
  view,
  jobStatus,
}: Readonly<{ view: JobLogViewModel; jobStatus?: string }>) {
  if (jobStatus !== undefined && !jobLogReady(jobStatus)) {
    return (
      <WorkspaceEmpty
        title="Log not ready yet"
        message={jobLogPendingMessage(jobStatus)}
      />
    );
  }
  if (view.status === 'loading') return <WorkspaceLoading rows={4} />;
  if (view.status === 'error') {
    return (
      <WorkspaceError
        message={view.error ?? 'The log for this job could not be read.'}
        onRetry={view.retry}
      />
    );
  }
  if (!view.log) {
    return (
      <WorkspaceEmpty
        title="The job has finished"
        message="Its log is ready to read."
        action={
          <button
            type="button"
            className="pipe-text-button"
            onClick={view.retry}
          >
            Show log
          </button>
        }
      />
    );
  }
  if (!view.log.available) {
    return (
      <WorkspaceEmpty
        title="No log available"
        message={logUnavailableMessage(view.log.reason)}
      />
    );
  }
  return (
    <JobLogView content={view.log.content} truncated={view.log.truncated} />
  );
}

export function JobLogView({
  content,
  truncated,
}: Readonly<{ content: string; truncated: boolean }>) {
  const sections = useMemo(() => parseJobLog(content), [content]);
  const results = useMemo(() => summarizeJobLog(sections), [sections]);

  if (sections.length === 0) {
    return (
      <>
        <TruncationNote truncated={truncated} />
        <pre className="ws-console">
          <code>{content}</code>
        </pre>
      </>
    );
  }

  return (
    <div className="ws-joblog">
      <TruncationNote truncated={truncated} />
      <ToolRoster results={results} />
      <ol className="ws-joblog__sections">
        {sections.map((section, index) => (
          <LogSection
            key={`${String(index)}-${section.title}`}
            section={section}
          />
        ))}
      </ol>
    </div>
  );
}

function TruncationNote({ truncated }: Readonly<{ truncated: boolean }>) {
  if (!truncated) return null;
  return (
    <p className="ws-hint">
      Showing the end of the log — the earlier output was too long to send, so
      the first steps may be missing.
    </p>
  );
}

const MARK: Record<ToolResult['outcome'], string> = {
  passed: '✓',
  failed: '✗',
  unknown: '–',
};

function ToolRoster({ results }: Readonly<{ results: ToolResult[] }>) {
  if (results.length === 0) return null;

  return (
    <ul className="ws-toolsum">
      {results.map((result, index) => (
        <li
          key={`${result.tool}-${String(index)}`}
          className={`ws-toolsum__row ws-toolsum__row--${result.outcome}`}
        >
          <span aria-hidden="true" className="ws-toolsum__mark">
            {MARK[result.outcome]}
          </span>
          <span className="ws-toolsum__name">{result.label}</span>
          <span className="ws-toolsum__detail">
            {result.summary ?? (result.outcome === 'failed' ? 'failed' : '')}
          </span>
        </li>
      ))}
    </ul>
  );
}

function LogSection({ section }: Readonly<{ section: JobLogSection }>) {
  return (
    <li className="ws-joblog__section">
      <details open={section.failed}>
        <summary className="ws-joblog__summary">
          <span
            aria-hidden="true"
            className={`ws-joblog__mark ws-joblog__mark--${section.failed ? 'failed' : 'passed'}`}
          >
            {section.failed ? '✗' : '✓'}
          </span>
          <span className="ws-joblog__title">{section.title}</span>
          {section.durationSeconds !== null && (
            <span className="ws-joblog__time">
              {formatDuration(section.durationSeconds)}
            </span>
          )}
        </summary>
        <pre className="ws-console">
          <code>
            {section.lines.map((line, index) => (
              <span
                key={index}
                className={
                  line.severity === 'plain'
                    ? 'ws-console__line'
                    : `ws-console__line ws-console__line--${line.severity}`
                }
              >
                {line.text || ' '}
                {'\n'}
              </span>
            ))}
          </code>
        </pre>
      </details>
    </li>
  );
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${String(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0
    ? `${String(minutes)}m`
    : `${String(minutes)}m ${String(rest)}s`;
}
