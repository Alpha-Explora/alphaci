'use client';

import { ReportPerson } from './report-person';
import { SeverityBadge, StatusPill, VerdictPill } from '../../items';
import { targetPersonaLabel } from '../../model/checklist-rules';
import {
  formatReportDate,
  previousSignoffs,
  reportSeverityLabel,
} from '../../model/qa-report-rules';
import type {
  QaReportDefect,
  QaReportSignoffEntry,
} from '../../model/qa-report-types';
import type {
  QaDefectSeverity,
  QaFixRequest,
  QaSignoff,
} from '../../model/qa-run-types';

function Severity({
  severity,
}: Readonly<{ severity: QaDefectSeverity | null }>) {
  if (severity) return <SeverityBadge severity={severity} />;
  return (
    <span className="qa-severity">
      <span className="sr-only">Severity: </span>
      {reportSeverityLabel(null)}
    </span>
  );
}

function Prose({
  text,
  className = '',
}: Readonly<{ text: string; className?: string }>) {
  return <p className={`qa-report-prose ${className}`.trim()}>{text}</p>;
}

function FixRequest({ fix }: Readonly<{ fix: QaFixRequest | null }>) {
  if (!fix) return <span className="qa-report-muted">Not requested yet</span>;
  return (
    <>
      Re-test requested by <ReportPerson actor={fix.requestedBy} /> ·{' '}
      {formatReportDate(fix.requestedAt)}
      {fix.note ? (
        <Prose text={fix.note} className="qa-report-prose--quote" />
      ) : null}
    </>
  );
}

function DefectBlock({ defect }: Readonly<{ defect: QaReportDefect }>) {
  return (
    <article
      className={`qa-report-defect qa-report-defect--${defect.severity ?? 'unrated'}`}
    >
      <header className="qa-report-defect__head">
        <h3 className="qa-report-defect__title">
          <span className="qa-report-defect__num">#{defect.position + 1}</span>{' '}
          {defect.title}
        </h3>
        <span className="qa-report-defect__tags">
          <Severity severity={defect.severity} />
          <StatusPill status={defect.status} />
        </span>
      </header>
      <dl className="qa-report-defect__body">
        <div>
          <dt>Persona</dt>
          <dd>{targetPersonaLabel(defect.targetPersona)}</dd>
        </div>
        <div>
          <dt>Notes</dt>
          <dd>
            {defect.notes ? (
              <Prose text={defect.notes} />
            ) : (
              <span className="qa-report-muted">None</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Reproduction steps</dt>
          <dd>
            {defect.reproductionSteps ? (
              <Prose
                text={defect.reproductionSteps}
                className="qa-report-prose--steps"
              />
            ) : (
              <span className="qa-report-muted">None recorded</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Fix request</dt>
          <dd>
            <FixRequest fix={defect.fixRequest} />
          </dd>
        </div>
      </dl>
    </article>
  );
}

export function DefectLog({
  defects,
}: Readonly<{ defects: ReadonlyArray<QaReportDefect> }>) {
  if (defects.length === 0) {
    return (
      <div className="qa-report-empty">
        <p className="qa-report-empty__title">No open defects</p>
        <p>No item on this run is failed or blocked.</p>
      </div>
    );
  }
  return (
    <div className="qa-report-defects">
      {defects.map((defect) => (
        <DefectBlock
          key={`${defect.position}-${defect.title}`}
          defect={defect}
        />
      ))}
    </div>
  );
}

function SignoffText({
  entry,
}: Readonly<{ entry: Pick<QaReportSignoffEntry, 'summary' | 'conditions'> }>) {
  return (
    <>
      {entry.summary ? <Prose text={entry.summary} /> : null}
      {entry.conditions ? (
        <div className="qa-report-conditions">
          <span className="qa-report-conditions__label">Conditions</span>
          <Prose text={entry.conditions} />
        </div>
      ) : null}
    </>
  );
}

function PreviousSignoff({ entry }: Readonly<{ entry: QaReportSignoffEntry }>) {
  return (
    <li className="qa-report-history__item">
      <div className="qa-report-history__line">
        <VerdictPill verdict={entry.verdict} />
        <span>
          Signed by <ReportPerson actor={entry.signedBy} /> ·{' '}
          {formatReportDate(entry.signedAt)}
        </span>
        <span className="qa-report-muted">
          Superseded {formatReportDate(entry.supersededAt)}
          {entry.supersededBy ? (
            <>
              {' '}
              by <ReportPerson actor={entry.supersededBy} />
            </>
          ) : null}
        </span>
      </div>
      <SignoffText entry={entry} />
    </li>
  );
}

export interface SignoffSource {
  run: { signoff: QaSignoff | null };
  signoffHistory: QaReportSignoffEntry[];
}

function CurrentSignoff({ report }: Readonly<{ report: SignoffSource }>) {
  const signoff = report.run.signoff;
  if (!signoff) {
    return (
      <div className="qa-report-empty">
        <p className="qa-report-empty__title">Not signed off</p>
        <p>
          This run has not been signed off. The results above are live and may
          still change.
        </p>
      </div>
    );
  }
  return (
    <div className="qa-report-signoff">
      <div className="qa-report-signoff__line">
        <VerdictPill verdict={signoff.verdict} />
        <span>
          Signed by{' '}
          <strong>
            <ReportPerson actor={signoff.signedBy} />
          </strong>{' '}
          · {formatReportDate(signoff.signedAt)}
        </span>
      </div>
      <SignoffText entry={signoff} />
    </div>
  );
}

export function SignoffRecord({ report }: Readonly<{ report: SignoffSource }>) {
  const previous = previousSignoffs(report.signoffHistory);
  return (
    <>
      <CurrentSignoff report={report} />
      {previous.length > 0 ? (
        <div className="qa-report-history">
          <h3 className="qa-report-history__title">
            Previous sign-offs ({previous.length})
          </h3>
          <ol className="qa-report-history__list">
            {previous.map((entry) => (
              <PreviousSignoff
                key={`${entry.signedAt}-${entry.signedBy.id}`}
                entry={entry}
              />
            ))}
          </ol>
        </div>
      ) : null}
    </>
  );
}
