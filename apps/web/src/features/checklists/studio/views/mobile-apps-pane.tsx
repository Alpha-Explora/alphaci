'use client';

import './mobile-apps.css';

import { sizeLabel, versionLabel } from '@/features/projects/mobile-builds';
import { useDashboardOrigin } from '@/features/projects/previews';
import type { QaMobileApp } from '@/shared/api/contracts';

import {
  appName,
  mobileAppStatus,
  type StudioContent,
} from '../../model/qa-mobile-app-rules';
import type { MobileAppsViewModel } from '../view-models/use-mobile-apps-view-model';
import { PageQrCode } from './page-qr-code';

const BUILT_AT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function AppCard({
  app,
  vm,
}: Readonly<{ app: QaMobileApp; vm: MobileAppsViewModel }>) {
  const { build } = app;
  const status = mobileAppStatus(app);
  const name = appName(app);
  return (
    <li className="qa-app">
      <p className="qa-app__status" data-tone={status.tone}>
        <span aria-hidden="true" />
        {status.label}
      </p>
      <h3 className="qa-app__version">
        {build ? `UAT build ${versionLabel(build)}` : 'No UAT build yet'}
      </h3>
      <p className="qa-app__name">{name}</p>
      {build ? (
        <dl className="qa-app__facts">
          <div>
            <dt>Built</dt>
            <dd>
              <time dateTime={build.publishedAt}>
                {BUILT_AT.format(new Date(build.publishedAt))}
              </time>
            </dd>
          </div>
          {build.commitSha ? (
            <div>
              <dt>Commit</dt>
              <dd>
                <code>{build.commitSha.slice(0, 7)}</code>
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {status.note ? (
        <p className="qa-app__note" data-tone={status.tone}>
          {status.note}
        </p>
      ) : null}
      {build ? (
        <button
          type="button"
          className={`qa-app__download ${app.state === 'ready' ? 'primary-button' : 'ghost-button'}`}
          disabled={vm.busy !== null}
          aria-label={`${status.downloadLabel} of ${name}, ${sizeLabel(build.sizeBytes)}`}
          onClick={() => void vm.download(app.projectId, build.assetId)}
        >
          {vm.busy === build.assetId ? 'Starting…' : status.downloadLabel}
          <span className="qa-app__size">{sizeLabel(build.sizeBytes)}</span>
        </button>
      ) : null}
    </li>
  );
}

export function MobileAppsPane({
  vm,
  projectId,
  studio,
}: Readonly<{
  vm: MobileAppsViewModel;
  projectId: string;
  studio: 'qa' | 'po';
}>) {
  const origin = useDashboardOrigin();
  return (
    <section className="qa-apps" aria-label="Mobile apps under test">
      <div className="qa-apps__main">
        <ul className="qa-apps__list">
          {vm.apps.map((app) => (
            <AppCard key={app.projectId} app={app} vm={vm} />
          ))}
        </ul>
        {vm.message ? (
          <p className="error-text" role="alert">
            {vm.message}
          </p>
        ) : null}
      </div>
      <aside className="qa-apps__phone">
        {origin ? (
          <PageQrCode
            url={`${origin}/projects/${projectId}#${studio}`}
            label="QR code of this page"
          />
        ) : null}
        <p>Scan to open this page on your phone.</p>
        <h3>Install on Android</h3>
        <ol>
          <li>Download the APK on the phone.</li>
          <li>Open it, and allow the install when Android asks.</li>
          <li>Test the app, then fill in the checklist.</li>
        </ol>
      </aside>
    </section>
  );
}

const CONTENT_LABELS: Record<StudioContent, string> = {
  page: 'Website',
  apps: 'Mobile app',
};

export function StudioContentSwitch({
  content,
  onChoose,
}: Readonly<{
  content: StudioContent;
  onChoose: (content: StudioContent) => void;
}>) {
  return (
    <div className="qa-content-switch" role="group" aria-label="What to test">
      {(Object.keys(CONTENT_LABELS) as StudioContent[]).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === content}
          onClick={() => onChoose(option)}
        >
          {CONTENT_LABELS[option]}
        </button>
      ))}
    </div>
  );
}
