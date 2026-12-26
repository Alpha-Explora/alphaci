'use client';

import { useState } from 'react';

import {
  canFramePreview,
  isPreviewReachable,
  previewFrameSandbox,
  previewHostLabel,
  previewStatusLabel,
  previewStatusTone,
  previewUnavailableReason,
  shortCommitSha,
} from '../../model/projects-rules';
import type { ProjectBranchPreview } from '../../model/projects-types';
import { useDashboardOrigin } from '../view-models/use-dashboard-origin';

function PreviewViewport({
  preview,
}: Readonly<{ preview: ProjectBranchPreview }>) {
  const [loaded, setLoaded] = useState(false);
  const origin = useDashboardOrigin();
  const url = preview.previewUrl ?? '';

  return (
    <div className="branch-preview__viewport">
      {!loaded ? (
        <p className="branch-preview__viewport-status">Loading preview…</p>
      ) : null}
      {origin ? (
        <iframe
          className="branch-preview__frame"
          src={url}
          title={`Preview of branch ${preview.branch}`}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          sandbox={previewFrameSandbox(url, origin)}
          referrerPolicy="no-referrer"
        />
      ) : null}
    </div>
  );
}

function PreviewActions({
  preview,
}: Readonly<{ preview: ProjectBranchPreview }>) {
  const [copied, setCopied] = useState(false);

  async function copyUrl() {
    if (!preview.previewUrl) return;
    try {
      await navigator.clipboard.writeText(preview.previewUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {}
  }

  return (
    <footer className="branch-preview__actions">
      {preview.previewUrl ? (
        <>
          {isPreviewReachable(preview) ? (
            <a
              className="ghost-button target-action-btn"
              href={preview.previewUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              Open site
            </a>
          ) : (
            <code className="branch-preview__pending-url">
              {preview.previewUrl}
            </code>
          )}
          <button
            className="ghost-button target-action-btn"
            type="button"
            onClick={() => void copyUrl()}
          >
            {copied ? 'Copied' : 'Copy URL'}
          </button>
        </>
      ) : null}
    </footer>
  );
}

export function BranchPreviewCard({
  preview,
}: Readonly<{ preview: ProjectBranchPreview }>) {
  const sha = shortCommitSha(preview.commitSha);

  return (
    <article className="branch-preview">
      <header className="branch-preview__header">
        <div>
          <h4 className="branch-preview__branch">
            <span className="branch-preview__branch-name">
              {preview.branch}
            </span>
            {preview.isProduction ? (
              <span className="branch-preview__badge">Production</span>
            ) : null}
          </h4>
          <p className="branch-preview__meta">
            {previewHostLabel(preview)} · {preview.targetName}
            {preview.pullRequestNumber !== null
              ? ` · PR #${preview.pullRequestNumber}`
              : ''}
            {sha ? ` · ${sha}` : ''}
          </p>
          {preview.commitMessage ? (
            <p className="branch-preview__commit">{preview.commitMessage}</p>
          ) : null}
        </div>
        <span
          className={`branch-preview__status branch-preview__status--${previewStatusTone(
            preview.status,
          )}`}
        >
          {previewStatusLabel(preview.status)}
        </span>
      </header>

      {canFramePreview(preview) ? (
        <PreviewViewport preview={preview} />
      ) : (
        <p className="branch-preview__placeholder">
          {previewUnavailableReason(preview)}
        </p>
      )}

      <PreviewActions preview={preview} />
    </article>
  );
}
