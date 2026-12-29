'use client';

import { PersonName } from '@/features/people/names';
import { useId, useRef, type RefObject } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import { selectableBaseBranches } from '../../model/pull-request-compose-rules';
import {
  useBranchPickerViewModel,
  type BranchPickerViewModel,
} from '../../view-models/use-branch-picker-view-model';
import {
  useCreatePullRequestViewModel,
  type BranchComparisonResponse,
  type ComposeReadiness,
  type CreatePullRequestViewModel,
  type PullRequestSummary,
} from '../../view-models/use-create-pull-request-view-model';
import { BranchPicker } from './branch-picker';
import { DiffView } from './diff-view';
import { WorkspaceError, WorkspaceLoading } from './workspace-states';

interface ComposeIds {
  form: string;
  picker: string;
}

export function CreatePullRequestView({
  projectId,
  appRole,
  viewerLogin,
  onCancel,
  onCreated,
  onViewExisting,
}: Readonly<{
  projectId: string;
  appRole?: AppRole;
  viewerLogin?: string | null;
  onCancel: () => void;
  onCreated: (pullRequest: PullRequestSummary) => void;
  onViewExisting: (pullNumber: number) => void;
}>) {
  const vm = useCreatePullRequestViewModel({
    projectId,
    appRole,
    viewerLogin,
    onCreated,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const picker = useBranchPickerViewModel({
    branches: vm.branches,
    role: appRole,
    base: vm.base,
    required: vm.status === 'choosing',
    onChoose: vm.setHead,
    triggerRef,
    searchRef,
  });
  const id = useId();
  const ids = { form: `${id}-form`, picker: `${id}-picker` };
  const canOpen = appRole !== 'qa';
  const loaded = canOpen && vm.status !== 'loading';

  return (
    <section className="ws-compose" aria-labelledby="ws-compose-title">
      <header className="ws-compose__head">
        <h3 id="ws-compose-title" className="ws-compose__title">
          New pull request
        </h3>
        {loaded && <PresetSwitch vm={vm} onChange={picker.close} />}
        <div className="ws-compose__commands">
          <button
            type="button"
            className="ws-compose__cancel"
            onClick={onCancel}
          >
            Cancel
          </button>
          {canOpen && <CreateButton vm={vm} formId={ids.form} />}
        </div>
      </header>

      {!canOpen && (
        <p className="ws-hint" role="status">
          QA does not open pull requests.
        </p>
      )}
      {canOpen && !loaded && <WorkspaceLoading rows={3} />}
      {loaded && (
        <>
          <PresetReasons vm={vm} />
          <BranchRow
            vm={vm}
            picker={picker}
            triggerRef={triggerRef}
            ids={ids}
            appRole={appRole}
          />
          <ComposeBody
            vm={vm}
            picker={picker}
            searchRef={searchRef}
            ids={ids}
            onViewExisting={onViewExisting}
          />
        </>
      )}
    </section>
  );
}

function CreateButton({
  vm,
  formId,
}: Readonly<{ vm: CreatePullRequestViewModel; formId: string }>) {
  return (
    <button
      type="submit"
      form={formId}
      className="primary-button"
      disabled={!vm.canSubmit}
    >
      {vm.status === 'submitting' ? 'Opening…' : 'Create pull request'}
    </button>
  );
}

function presetReasonId(id: string): string {
  return `ws-preset-reason-${id}`;
}

function PresetSwitch({
  vm,
  onChange,
}: Readonly<{ vm: CreatePullRequestViewModel; onChange: () => void }>) {
  const groupId = useId();
  if (vm.presets.length === 0) return null;
  const busy = vm.status === 'submitting';

  return (
    <div className="ws-preset" role="radiogroup" aria-label="Pull request type">
      {vm.presets.map((preset) => (
        <label
          key={preset.id}
          className="ws-preset__option"
          data-checked={vm.preset === preset.id ? 'true' : 'false'}
          data-disabled={preset.available ? 'false' : 'true'}
        >
          <input
            type="radio"
            className="ws-preset__input"
            name={groupId}
            value={preset.id}
            checked={vm.preset === preset.id}
            disabled={busy || !preset.available}
            aria-describedby={
              preset.reason ? presetReasonId(preset.id) : undefined
            }
            onChange={() => {
              onChange();
              vm.selectPreset(preset.id);
            }}
          />
          {preset.label}
        </label>
      ))}
    </div>
  );
}

function PresetReasons({ vm }: Readonly<{ vm: CreatePullRequestViewModel }>) {
  return vm.presets
    .filter((preset) => preset.reason)
    .map((preset) => (
      <p key={preset.id} id={presetReasonId(preset.id)} className="ws-hint">
        {preset.label} is not available. {preset.reason}
      </p>
    ));
}

function BranchRow({
  vm,
  picker,
  triggerRef,
  ids,
  appRole,
}: Readonly<{
  vm: CreatePullRequestViewModel;
  picker: BranchPickerViewModel;
  triggerRef: RefObject<HTMLButtonElement | null>;
  ids: ComposeIds;
  appRole?: AppRole;
}>) {
  if (vm.branches.length === 0) return null;
  const presetOn = vm.presets.length > 0 && vm.preset !== 'custom';
  const ready = vm.canSubmit && vm.readiness?.tone === 'ready';

  return (
    <div className="ws-compose__branches">
      <span className="ws-compose__word">Merge</span>
      <HeadBranch
        vm={vm}
        picker={picker}
        triggerRef={triggerRef}
        pickerId={ids.picker}
        locked={presetOn && vm.preset === 'dev-to-uat'}
      />
      <span className="ws-compose__target">
        <span className="ws-compose__direction" aria-hidden="true">
          →
        </span>
        <span className="ws-compose__word">into</span>
        <BaseBranch vm={vm} appRole={appRole} locked={presetOn} />
      </span>
      {!presetOn && appRole !== 'member' && (
        <button
          type="button"
          className="ws-compose__swap"
          onClick={() => {
            picker.close();
            vm.swapBranches();
          }}
          disabled={vm.status === 'submitting' || !vm.head}
          aria-label="Swap the two branches"
          title="Swap the two branches"
        >
          ⇄ Swap
        </button>
      )}
      {ready && (
        <span className="ws-compose__ready" role="status">
          ✓ Ready to open
        </span>
      )}
    </div>
  );
}

function HeadBranch({
  vm,
  picker,
  triggerRef,
  pickerId,
  locked,
}: Readonly<{
  vm: CreatePullRequestViewModel;
  picker: BranchPickerViewModel;
  triggerRef: RefObject<HTMLButtonElement | null>;
  pickerId: string;
  locked: boolean;
}>) {
  if (locked) return <code className="ws-compose__locked">{vm.head}</code>;

  return (
    <button
      ref={triggerRef}
      type="button"
      className="ws-compose__pick"
      data-empty={vm.head ? 'false' : 'true'}
      aria-expanded={picker.open}
      aria-controls={pickerId}
      disabled={vm.status === 'submitting'}
      onClick={picker.toggle}
    >
      {vm.head && <span className="sr-only">Branch to merge: </span>}
      <span className="ws-compose__pick-name">
        {vm.head || 'Choose your branch'}
      </span>
      <span aria-hidden="true">▾</span>
    </button>
  );
}

function BaseBranch({
  vm,
  appRole,
  locked,
}: Readonly<{
  vm: CreatePullRequestViewModel;
  appRole?: AppRole;
  locked: boolean;
}>) {
  if (locked) return <code className="ws-compose__locked">{vm.base}</code>;

  return (
    <select
      className="ws-select ws-compose__base"
      aria-label="Merge into"
      value={vm.base}
      disabled={vm.status === 'submitting'}
      onChange={(event) => vm.setBase(event.target.value)}
    >
      {selectableBaseBranches(vm.branches, appRole).map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>
  );
}

function ComposeBody({
  vm,
  picker,
  searchRef,
  ids,
  onViewExisting,
}: Readonly<{
  vm: CreatePullRequestViewModel;
  picker: BranchPickerViewModel;
  searchRef: RefObject<HTMLInputElement | null>;
  ids: ComposeIds;
  onViewExisting: (pullNumber: number) => void;
}>) {
  if (picker.open) {
    return (
      <BranchPicker
        id={ids.picker}
        picker={picker}
        searchRef={searchRef}
        base={vm.base}
        selected={vm.head}
      />
    );
  }

  if (vm.status === 'error') {
    return (
      <WorkspaceError
        message={vm.error ?? 'Something went wrong.'}
        onRetry={vm.retry}
      />
    );
  }

  if (!vm.compare || !vm.readiness) return <WorkspaceLoading rows={3} />;

  return (
    <>
      <ReadinessBanner
        readiness={vm.readiness}
        onSwap={vm.swapBranches}
        onViewExisting={onViewExisting}
      />
      {vm.submitMessage && (
        <p
          className="ws-compose__banner ws-compose__banner--blocked"
          role="alert"
        >
          {vm.submitMessage}
        </p>
      )}
      <ComposeColumns vm={vm} compare={vm.compare} formId={ids.form} />
    </>
  );
}

function ComposeColumns({
  vm,
  compare,
  formId,
}: Readonly<{
  vm: CreatePullRequestViewModel;
  compare: BranchComparisonResponse;
  formId: string;
}>) {
  const { files, commits, filesTruncated } = compare.comparison;
  const canCreate = vm.readiness?.canCreate === true;
  if (!canCreate && files.length === 0 && commits.length === 0) return null;

  return (
    <div className="ws-compose__layout">
      {canCreate && <ComposeForm vm={vm} formId={formId} />}
      <aside className="ws-compose__side" aria-label="In this pull request">
        <ComparisonSummary compare={compare} />
        {canCreate && <ComposeOptions vm={vm} />}
      </aside>
      <section className="ws-compose__files" aria-labelledby="ws-compose-files">
        <h4 id="ws-compose-files" className="ws-compose__subtitle">
          Files changed · {files.length}
        </h4>
        <DiffView files={files} truncated={filesTruncated} />
      </section>
    </div>
  );
}

function ReadinessBanner({
  readiness,
  onSwap,
  onViewExisting,
}: Readonly<{
  readiness: ComposeReadiness;
  onSwap: () => void;
  onViewExisting: (pullNumber: number) => void;
}>) {
  if (!readiness.message) return null;
  const { action } = readiness;

  return (
    <div
      className={`ws-compose__banner ws-compose__banner--${readiness.tone}`}
      role={readiness.tone === 'blocked' ? 'alert' : 'status'}
    >
      <span>{readiness.message}</span>
      {action?.kind === 'swap' && (
        <button type="button" className="ws-compose__fix" onClick={onSwap}>
          Swap branches
        </button>
      )}
      {action?.kind === 'open-existing' && (
        <button
          type="button"
          className="ws-compose__fix"
          onClick={() => onViewExisting(action.number)}
        >
          Go to #{action.number}
        </button>
      )}
    </div>
  );
}

function ComparisonSummary({
  compare,
}: Readonly<{ compare: BranchComparisonResponse }>) {
  const { comparison } = compare;
  const additions = comparison.files.reduce((sum, f) => sum + f.additions, 0);
  const deletions = comparison.files.reduce((sum, f) => sum + f.deletions, 0);

  return (
    <>
      <section className="ws-compose__group">
        <h4 className="ws-compose__subtitle">In this pull request</h4>
        <p className="ws-compose__counts">
          {plural(comparison.totalCommits, 'commit')} ·{' '}
          {plural(comparison.files.length, 'file')}
        </p>
        <p className="ws-compose__counts">
          <span className="ws-add">+{additions}</span>{' '}
          <span className="ws-del">−{deletions}</span>
        </p>
      </section>
      {comparison.commits.length > 0 && (
        <section className="ws-compose__group">
          <h4 className="ws-compose__subtitle">Commits</h4>
          <ul className="ws-compose__commits">
            {comparison.commits.map((commit) => (
              <li key={commit.sha}>
                <code>{commit.sha.slice(0, 7)}</code>
                <span>
                  {commit.headline}
                  {commit.author && (
                    <span className="ws-compose__author">
                      {' '}
                      · <PersonName login={commit.author} />
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function ComposeOptions({ vm }: Readonly<{ vm: CreatePullRequestViewModel }>) {
  return (
    <section className="ws-compose__group">
      <h4 className="ws-compose__subtitle">Options</h4>
      <label className="ws-compose__draft">
        <input
          type="checkbox"
          checked={vm.draft}
          disabled={vm.status === 'submitting'}
          onChange={(event) => vm.setDraft(event.target.checked)}
        />
        Open as a draft
      </label>
    </section>
  );
}

function ComposeForm({
  vm,
  formId,
}: Readonly<{ vm: CreatePullRequestViewModel; formId: string }>) {
  const submitting = vm.status === 'submitting';

  return (
    <form
      id={formId}
      className="ws-compose__form"
      onSubmit={(event) => {
        event.preventDefault();
        void vm.submit();
      }}
    >
      <label className="ws-compose__field">
        <span className="ws-compose__label">Title</span>
        <input
          className="ws-input"
          value={vm.title}
          maxLength={256}
          required
          disabled={submitting}
          onChange={(event) => vm.setTitle(event.target.value)}
        />
      </label>

      <label className="ws-compose__field">
        <span className="ws-compose__label">Description</span>
        <textarea
          className="ws-input ws-input--area"
          value={vm.body}
          rows={5}
          disabled={submitting}
          placeholder="What does this change, and why?"
          onChange={(event) => vm.setBody(event.target.value)}
        />
      </label>
    </form>
  );
}

function plural(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? '' : 's'}`;
}
