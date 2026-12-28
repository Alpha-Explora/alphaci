'use client';

import './project-drift-panel.css';

import { useState, type ReactNode } from 'react';

import type {
  AppRole,
  ProjectDriftFinding,
  ProjectDriftRepairAction,
  ProjectDriftResponse,
} from '@/shared/api/contracts';
import { apiErrorReason } from '../model/api-error-reason';
import {
  DRIFT_REPAIR_ROLE_MESSAGE,
  canRunDriftRepair,
  driftAffectedFiles,
  driftFindingTitle,
  driftPullRequestNumber,
  driftRepairBaseBranch,
  driftRepairMessage,
  driftRepairActionFor,
  driftSeverityLabel,
} from '../model/drift-finding-rules';
import { useProjectDriftViewModel } from '../view-models/use-project-drift-view-model';

type PendingRepair = {
  findingId: string;
  action: ProjectDriftRepairAction;
} | null;

type RepairNotice = { text: string; pullRequest: number | null } | null;

export function ProjectDriftPanel({
  projectId,
  appRole,
  onOpenPullRequest,
}: Readonly<{
  projectId: string;
  appRole?: AppRole | null;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const vm = useProjectDriftViewModel(projectId);
  const [pending, setPending] = useState<PendingRepair>(null);
  const [repairingId, setRepairingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<RepairNotice>(null);

  async function applyRepair(
    finding: ProjectDriftFinding,
    action: ProjectDriftRepairAction,
  ) {
    if (pending?.findingId !== finding.id || pending.action !== action) {
      setPending({ findingId: finding.id, action });
      setNotice({
        text: `Confirm to reset the two AlphaCI CI secrets and open a pull request into ${driftRepairBaseBranch(finding) ?? "the project's first environment branch"} that points the workflows at this deployment.`,
        pullRequest: null,
      });
      return;
    }
    setRepairingId(finding.id);
    setNotice(null);
    try {
      const outcome = await vm.repair(finding.id, action);
      setNotice({
        text: driftRepairMessage(outcome.message),
        pullRequest: driftPullRequestNumber(outcome),
      });
    } catch (caught) {
      setNotice({
        text: apiErrorReason(caught, 'Unable to apply the repair.'),
        pullRequest: null,
      });
    } finally {
      setPending(null);
      setRepairingId(null);
    }
  }

  return (
    <section className="health-findings" aria-label="Health findings">
      <header className="health-findings__row">
        <p className="health-findings__text">
          <strong>Health findings</strong>
          <span>Checked automatically every 6 hours.</span>
        </p>
        <button
          className="ghost-button"
          type="button"
          disabled={vm.status !== 'idle'}
          onClick={() => void vm.check()}
        >
          {vm.status === 'checking' ? 'Checking...' : 'Run check'}
        </button>
      </header>
      {notice ? (
        <div className="health-findings__row">
          <p className="health-findings__note" role="status">
            {notice.text}
            <RepairPullRequest
              number={notice.pullRequest}
              onOpen={onOpenPullRequest}
            />
          </p>
        </div>
      ) : null}
      {vm.error ? (
        <div className="health-findings__row">
          <p className="error-text health-findings__note">{vm.error}</p>
        </div>
      ) : null}
      {vm.response?.incomplete ? (
        <div className="health-findings__row">
          <p className="health-findings__note" role="status">
            This check is incomplete. AlphaCI could not read the pipeline on
            every branch.
          </p>
        </div>
      ) : null}
      <FindingsBody
        appRole={appRole}
        error={vm.error}
        pending={pending}
        repairingId={repairingId}
        response={vm.response}
        onRepair={(finding, action) => void applyRepair(finding, action)}
      />
    </section>
  );
}

function FindingsBody({
  appRole,
  error,
  pending,
  repairingId,
  response,
  onRepair,
}: Readonly<{
  appRole?: AppRole | null;
  error: string | null;
  pending: PendingRepair;
  repairingId: string | null;
  response: ProjectDriftResponse | null;
  onRepair: (
    finding: ProjectDriftFinding,
    action: ProjectDriftRepairAction,
  ) => void;
}>) {
  if (!response) {
    return error ? null : (
      <FindingsNote>Loading health findings...</FindingsNote>
    );
  }
  if (!response.enabled) {
    return (
      <FindingsNote>
        Health checks are not enabled on this deployment.
      </FindingsNote>
    );
  }
  if (response.findings.length === 0) {
    return response.incomplete ? null : (
      <FindingsNote>No problems found.</FindingsNote>
    );
  }
  return (
    <>
      {response.findings.map((finding) => (
        <FindingRow
          key={finding.id}
          appRole={appRole}
          finding={finding}
          pending={pending}
          repairingId={repairingId}
          onRepair={onRepair}
        />
      ))}
    </>
  );
}

function FindingsNote({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="health-findings__row">
      <p className="health-findings__note">{children}</p>
    </div>
  );
}

function FindingRow({
  appRole,
  finding,
  pending,
  repairingId,
  onRepair,
}: Readonly<{
  appRole?: AppRole | null;
  finding: ProjectDriftFinding;
  pending: PendingRepair;
  repairingId: string | null;
  onRepair: (
    finding: ProjectDriftFinding,
    action: ProjectDriftRepairAction,
  ) => void;
}>) {
  const files = driftAffectedFiles(finding);
  return (
    <div className="health-findings__row">
      <div className="health-findings__text">
        <strong>{driftFindingTitle(finding)}</strong>
        <span
          className="health-findings__severity"
          data-severity={finding.severity}
        >
          {driftSeverityLabel(finding)}
        </span>
        <span>{finding.message}</span>
        {files.map((file) => (
          <span key={file}>{file}</span>
        ))}
      </div>
      <RepairControl
        appRole={appRole}
        finding={finding}
        pending={pending}
        repairingId={repairingId}
        onRepair={onRepair}
      />
    </div>
  );
}

function RepairControl({
  appRole,
  finding,
  pending,
  repairingId,
  onRepair,
}: Readonly<{
  appRole?: AppRole | null;
  finding: ProjectDriftFinding;
  pending: PendingRepair;
  repairingId: string | null;
  onRepair: (
    finding: ProjectDriftFinding,
    action: ProjectDriftRepairAction,
  ) => void;
}>) {
  const action = driftRepairActionFor(finding);
  if (!action) return null;
  if (!canRunDriftRepair(appRole)) {
    return (
      <small className="env-empty-state" role="note">
        {DRIFT_REPAIR_ROLE_MESSAGE}
      </small>
    );
  }
  const confirming =
    pending?.findingId === finding.id && pending.action === action;
  const busy = repairingId === finding.id;
  return (
    <button
      className="ghost-button"
      type="button"
      disabled={repairingId !== null}
      onClick={() => onRepair(finding, action)}
    >
      {busy ? 'Repairing...' : confirming ? 'Confirm repair' : 'Repair'}
    </button>
  );
}

function RepairPullRequest({
  number,
  onOpen,
}: Readonly<{
  number: number | null;
  onOpen?: (pullRequestNumber: number) => void;
}>) {
  if (number === null) return null;
  if (!onOpen) return <> Pull request #{number}.</>;
  return (
    <>
      {' '}
      <button
        type="button"
        className="inline-link"
        onClick={() => onOpen(number)}
      >
        Open pull request #{number}
      </button>
    </>
  );
}
