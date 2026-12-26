'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import {
  DeploymentLogTail,
  type DeploymentLogFocus,
} from '@/features/projects/deployment-logs';
import {
  deployDurationLabel,
  deployDotTone,
  deployStatusWord,
  deployTriggerLabel,
} from '../../model/deploy-facts-rules';
import {
  canFramePreview,
  createdLabel,
  deployedAgo,
  deploymentCardTitle,
  displayHost,
  isPreviewReachable,
  previewFrameSandbox,
  previewHostLabel,
  previewStatusLabel,
  previewStatusTone,
  previewSurface,
  previewUnavailableReason,
  shortCommitSha,
  suspensionNotice,
} from '../../model/projects-rules';
import type {
  ProjectBranchPreview,
  ProjectBranchPreviewSurface,
} from '../../model/projects-types';
import type { ProjectPreviewDeploy } from '@/shared/api/contracts';
import { useDashboardOrigin } from '../view-models/use-dashboard-origin';
import { BranchIcon, CommitIcon, ExternalIcon } from './deployment-icons';

const THUMBNAIL_LAYOUT_WIDTH = 1280;

type CardProps = Readonly<{
  preview: ProjectBranchPreview;
}>;

type SurfaceProps = Readonly<{
  preview: ProjectBranchPreview;
  projectId?: string;
  onOpenFullLogs?: (focus: DeploymentLogFocus) => void;
}>;

function useThumbnailScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);

  useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(entry.contentRect.width / THUMBNAIL_LAYOUT_WIDTH);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return { ref, scale };
}

function FramedThumbnail({ url }: Readonly<{ url: string }>) {
  const { ref, scale } = useThumbnailScale();
  const [loaded, setLoaded] = useState(false);
  const origin = useDashboardOrigin();
  const host = displayHost(url);

  return (
    <div
      className="deploy-card__thumb"
      ref={ref}
      style={{ '--thumb-scale': scale } as CSSProperties}
    >
      {!loaded ? (
        <p className="deploy-card__thumb-status">Loading preview…</p>
      ) : null}
      {origin ? (
        <iframe
          className="deploy-card__frame"
          inert
          loading="lazy"
          onLoad={() => setLoaded(true)}
          referrerPolicy="no-referrer"
          sandbox={previewFrameSandbox(url, origin)}
          src={url}
          title={`Preview of ${host}`}
        />
      ) : null}
      <a
        aria-label={`Open ${host} in a new tab`}
        className="deploy-card__thumb-link"
        href={url}
        rel="noreferrer noopener"
        target="_blank"
      />
    </div>
  );
}

function EmptySurface({ preview }: SurfaceProps) {
  return (
    <p className="deploy-card__thumb deploy-card__thumb--empty">
      {previewUnavailableReason(preview)}
    </p>
  );
}

function PageSurface({ preview }: SurfaceProps) {
  if (canFramePreview(preview) && preview.previewUrl) {
    return <FramedThumbnail url={preview.previewUrl} />;
  }
  return <EmptySurface preview={preview} />;
}

function LogsSurface({ preview, projectId, onOpenFullLogs }: SurfaceProps) {
  if (!preview.logWindow || !projectId)
    return <EmptySurface preview={preview} />;
  return (
    <DeploymentLogTail
      logWindow={preview.logWindow}
      offline={preview.status === 'suspended'}
      onOpenFullLogs={onOpenFullLogs}
      projectId={projectId}
      providerLabel={previewHostLabel(preview)}
      targetId={preview.targetId}
    />
  );
}

const PREVIEW_SURFACES: Record<
  ProjectBranchPreviewSurface,
  (props: SurfaceProps) => ReactNode
> = {
  page: PageSurface,
  logs: LogsSurface,
};

function Fact({
  label,
  wide = false,
  children,
}: Readonly<{ label: string; wide?: boolean; children: React.ReactNode }>) {
  return (
    <div
      className={
        wide ? 'deploy-card__fact deploy-card__fact--wide' : 'deploy-card__fact'
      }
    >
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ExternalLink({ href }: Readonly<{ href: string }>) {
  return (
    <a
      className="deploy-card__link"
      href={href}
      rel="noreferrer noopener"
      target="_blank"
    >
      <span className="deploy-card__link-text">{displayHost(href)}</span>
      <ExternalIcon />
    </a>
  );
}

function DomainValue({ preview }: CardProps) {
  if (!preview.previewUrl) return <>—</>;
  if (preview.status === 'not_deployed') {
    return (
      <code className="branch-preview__pending-url">
        {displayHost(preview.previewUrl)}
      </code>
    );
  }
  return <ExternalLink href={preview.previewUrl} />;
}

function CommitLine({ preview }: CardProps) {
  const sha = shortCommitSha(preview.commitSha);
  if (!sha) return null;

  return (
    <span className="deploy-card__source-line">
      <CommitIcon />
      <span className="deploy-card__sha">{sha}</span>
      {preview.commitMessage ? (
        <span className="deploy-card__commit-message">
          {preview.commitMessage}
        </span>
      ) : null}
    </span>
  );
}

function DeploymentFacts({ preview }: CardProps) {
  const tone = previewStatusTone(preview.status);
  const source = (
    <Fact label="Source">
      <span className="deploy-card__source-line">
        <BranchIcon />
        <span className="deploy-card__branch">{preview.branch}</span>
      </span>
      <CommitLine preview={preview} />
    </Fact>
  );

  return (
    <dl className="deploy-card__facts">
      {preview.deploymentUrl ? (
        <>
          <Fact label="Deployment">
            <ExternalLink href={preview.deploymentUrl} />
          </Fact>
          {source}
          <Fact label="Domains" wide>
            <DomainValue preview={preview} />
          </Fact>
        </>
      ) : (
        <>
          <Fact label="Domains">
            <DomainValue preview={preview} />
          </Fact>
          {source}
        </>
      )}
      <Fact label="Status">
        <span className="deploy-card__status">
          <span
            aria-hidden="true"
            className={`deploy-card__dot deploy-card__dot--${tone}`}
          />
          {previewStatusLabel(preview.status)}
        </span>
      </Fact>
      <Fact label="Created">{createdLabel(preview)}</Fact>
    </dl>
  );
}

function RecentDeployRow({
  deploy,
}: Readonly<{ deploy: ProjectPreviewDeploy }>) {
  const sha = shortCommitSha(deploy.commitSha);
  const trigger = deployTriggerLabel(deploy.trigger);
  const took = deployDurationLabel(deploy);
  return (
    <li className="deploy-card__deploy">
      <span className="deploy-card__deploy-status">
        <span
          aria-hidden="true"
          className={`deploy-card__dot deploy-card__dot--${deployDotTone(deploy.status)}`}
        />
        {deployStatusWord(deploy.status)}
      </span>
      <span className="deploy-card__deploy-commit">
        {sha ? <span className="deploy-card__sha">{sha}</span> : null}
        {deploy.commitMessage ? (
          <span className="deploy-card__commit-message">
            {deploy.commitMessage}
          </span>
        ) : null}
      </span>
      <span className="deploy-card__deploy-meta">
        {[trigger, took, deployedAgo(deploy.createdAt)]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </li>
  );
}

function RecentDeploys({ preview }: CardProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const deploys = preview.recentDeploys ?? [];
  if (deploys.length === 0) return null;
  return (
    <div className="deploy-card__recent">
      <button
        aria-controls={listId}
        aria-expanded={open}
        className="deploy-card__recent-toggle"
        onClick={() => setOpen(!open)}
        type="button"
      >
        Recent deploys ({deploys.length})
      </button>
      <ul
        aria-label="Recent deploys"
        className="deploy-card__deploys"
        hidden={!open}
        id={listId}
      >
        {deploys.map((deploy) => (
          <RecentDeployRow deploy={deploy} key={deploy.id} />
        ))}
      </ul>
    </div>
  );
}

function DeploymentActions({ preview }: CardProps) {
  return (
    <div className="deploy-card__actions">
      {isPreviewReachable(preview) && preview.previewUrl ? (
        <a
          className="primary-button target-action-btn"
          href={preview.previewUrl}
          rel="noreferrer noopener"
          target="_blank"
        >
          Visit
        </a>
      ) : null}
    </div>
  );
}

export function ProductionDeploymentCard({
  preview,
  projectId,
  onOpenFullLogs,
}: CardProps & SurfaceProps) {
  const surface = previewSurface(preview);
  const Surface = PREVIEW_SURFACES[surface];
  const notice = surface === 'logs' ? suspensionNotice(preview) : null;

  return (
    <article className="deploy-card" data-surface={surface}>
      <header className="deploy-card__head">
        <div>
          <h2 className="deploy-card__title">{deploymentCardTitle(preview)}</h2>
          <p className="deploy-card__subtitle">
            {previewHostLabel(preview)} · {preview.targetName}
          </p>
        </div>
        <DeploymentActions preview={preview} />
      </header>
      {notice ? (
        <p className="deploy-card__notice" role="status">
          {notice}
        </p>
      ) : null}
      <div className={`deploy-card__body deploy-card__body--${surface}`}>
        <Surface
          onOpenFullLogs={onOpenFullLogs}
          preview={preview}
          projectId={projectId}
        />
        <DeploymentFacts preview={preview} />
      </div>
      <RecentDeploys preview={preview} />
    </article>
  );
}
