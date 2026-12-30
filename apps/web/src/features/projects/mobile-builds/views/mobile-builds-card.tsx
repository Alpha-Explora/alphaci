'use client';

import '../mobile-builds.css';

import type {
  AppRole,
  MobileBuildsResponse,
  MobileFramework,
} from '@/shared/api/contracts';
import {
  frameworkLabel,
  latestRunLabel,
  latestRunTone,
  mobileBuildRows,
  RELEASE_SETTINGS,
  sizeLabel,
  versionLabel,
  type MobileBuildRow,
} from '../model/mobile-builds-rules';
import type { MobileBuildsViewModel } from '../view-models/use-mobile-builds-view-model';

const BUILT_AT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function BuildRow({
  row,
  primary,
  vm,
}: Readonly<{
  row: MobileBuildRow;
  primary: boolean;
  vm: MobileBuildsViewModel;
}>) {
  const { build } = row;
  return (
    <li className="mobile-builds__row">
      <div className="mobile-builds__cell">
        <strong>{row.name}</strong>
        <span>{row.branch} branch</span>
      </div>
      <div className="mobile-builds__cell">
        {build ? (
          <>
            <strong>{versionLabel(build)}</strong>
            <time dateTime={build.publishedAt}>
              {BUILT_AT.format(new Date(build.publishedAt))}
            </time>
          </>
        ) : (
          <span>No build yet</span>
        )}
      </div>
      <div className="mobile-builds__cell mobile-builds__play">
        <strong>
          <span className="mobile-builds__play-label">Google Play: </span>
          {row.playTrack}
        </strong>
        <span>Not connected</span>
      </div>
      <div className="mobile-builds__action">
        {build ? (
          <button
            type="button"
            className={primary ? 'primary-button' : 'ghost-button'}
            disabled={vm.busy !== null}
            aria-label={`Download the ${row.name} APK, ${sizeLabel(build.sizeBytes)}`}
            onClick={() => void vm.download(build.assetId)}
          >
            {vm.busy === build.assetId ? 'Starting…' : 'Download APK'}
            <span className="mobile-builds__size">
              {sizeLabel(build.sizeBytes)}
            </span>
          </button>
        ) : null}
      </div>
    </li>
  );
}

function BuildList({
  mobile,
  appRole,
  vm,
}: Readonly<{
  mobile: MobileBuildsResponse;
  appRole: AppRole | null | undefined;
  vm: MobileBuildsViewModel;
}>) {
  return (
    <>
      <div className="mobile-builds__columns" aria-hidden="true">
        <span>Environment</span>
        <span>Newest build</span>
        <span>Google Play</span>
      </div>
      <ul className="mobile-builds__list">
        {mobileBuildRows(mobile.builds, appRole).map((row, index) => (
          <BuildRow key={row.branch} row={row} primary={index === 0} vm={vm} />
        ))}
      </ul>
      {mobile.latestRun ? (
        <p className="mobile-builds__latest">
          <span
            aria-hidden="true"
            className={`deploy-card__dot deploy-card__dot--${latestRunTone(mobile.latestRun)}`}
          />
          {latestRunLabel(mobile.latestRun)}
        </p>
      ) : null}
    </>
  );
}

function ReleaseSettings() {
  return (
    <div className="mobile-builds__settings">
      <h3>Before the first APK</h3>
      <p>
        Set these in the GitHub repository under Settings, Secrets and
        variables, Actions.
      </p>
      <dl>
        {RELEASE_SETTINGS.map((setting) => (
          <div key={setting.label}>
            <dt>{setting.label}</dt>
            <dd>{setting.names}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SetupStep({
  framework,
  mobile,
  vm,
  onOpenPullRequest,
}: Readonly<{
  framework: MobileFramework;
  mobile: MobileBuildsResponse;
  vm: MobileBuildsViewModel;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const pullRequest = mobile.setupPullRequestNumber;
  if (pullRequest !== null) {
    return (
      <div className="mobile-builds__setup">
        <p>
          Pull request #{pullRequest} adds the Android workflow. Merge it to
          start.
        </p>
        {onOpenPullRequest ? (
          <button
            type="button"
            className="primary-button"
            onClick={() => onOpenPullRequest(pullRequest)}
          >
            Open pull request
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="mobile-builds__setup">
      <p>
        This {frameworkLabel(framework)} app has no Android build yet.{' '}
        {mobile.canSetUp
          ? 'AlphaCI opens a pull request that adds the workflow.'
          : 'A Developer or admin can set it up.'}
      </p>
      {mobile.canSetUp ? (
        <button
          type="button"
          className="primary-button"
          disabled={vm.busy !== null}
          onClick={() => void vm.setUp()}
        >
          {vm.busy === 'setup' ? 'Opening pull request…' : 'Set up builds'}
        </button>
      ) : null}
    </div>
  );
}

function CardBody({
  vm,
  appRole,
  onOpenPullRequest,
}: Readonly<{
  vm: MobileBuildsViewModel;
  appRole: AppRole | null | undefined;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const { mobile, status } = vm;
  if (status === 'error') {
    return (
      <div className="mobile-builds__setup" role="alert">
        <p>The builds could not be loaded from GitHub.</p>
        <button type="button" className="ghost-button" onClick={vm.reload}>
          Try again
        </button>
      </div>
    );
  }
  if (!mobile) return <p className="mobile-builds__latest">Loading builds…</p>;
  if (!mobile.framework) {
    return (
      <p className="mobile-builds__latest">
        No mobile app was found at the root of this repository.
      </p>
    );
  }
  const waiting = mobile.setup !== 'ready';
  return (
    <>
      {waiting ? (
        <SetupStep
          framework={mobile.framework}
          mobile={mobile}
          vm={vm}
          onOpenPullRequest={onOpenPullRequest}
        />
      ) : (
        <BuildList mobile={mobile} appRole={appRole} vm={vm} />
      )}
      {mobile.canSetUp && mobile.builds.length === 0 ? (
        <ReleaseSettings />
      ) : null}
    </>
  );
}

export function MobileBuildsCard({
  vm,
  appRole,
  onOpenPipeline,
  onOpenPullRequest,
}: Readonly<{
  vm: MobileBuildsViewModel;
  appRole: AppRole | null | undefined;
  onOpenPipeline?: () => void;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const framework = vm.mobile?.framework;
  return (
    <section
      className="deploy-card mobile-builds"
      aria-labelledby="mobile-builds-title"
    >
      <header className="deploy-card__head">
        <div>
          <h2 className="deploy-card__title" id="mobile-builds-title">
            Mobile builds
          </h2>
          <p className="deploy-card__subtitle">
            Android{framework ? `, ${frameworkLabel(framework)}` : ''}
          </p>
        </div>
        {onOpenPipeline && vm.mobile?.setup === 'ready' ? (
          <button
            type="button"
            className="ghost-button"
            onClick={onOpenPipeline}
          >
            View pipeline
          </button>
        ) : null}
      </header>
      <CardBody
        vm={vm}
        appRole={appRole}
        onOpenPullRequest={onOpenPullRequest}
      />
      {vm.message ? (
        <p className="error-text mobile-builds__message" role="alert">
          {vm.message}
        </p>
      ) : null}
    </section>
  );
}
