'use client';

import { useState, type CSSProperties } from 'react';

import { frameChrome, viewportLabel } from '../../model/qa-studio-rules';
import type { PreviewCaptureTarget } from '../view-models/preview-capture-target';
import type { StudioViewportViewModel } from '../view-models/use-studio-viewport-view-model';
import { ExternalIcon } from './studio-icons';

function deviceStyle(vm: StudioViewportViewModel): CSSProperties {
  const { width, height, orientation } = vm.dimensions;
  const chrome = frameChrome(vm.device.frame, orientation);
  return {
    '--qa-screen-w': width,
    '--qa-screen-h': height,
    '--qa-scale': vm.scale,
    '--qa-chrome-top': `${chrome.top}px`,
    '--qa-chrome-right': `${chrome.right}px`,
    '--qa-chrome-bottom': `${chrome.bottom}px`,
    '--qa-chrome-left': `${chrome.left}px`,
  } as CSSProperties;
}

function DeviceFrame({
  vm,
  url,
  sandbox,
  frameRef,
}: Readonly<{
  vm: StudioViewportViewModel;
  url: string;
  sandbox: string;
  frameRef?: PreviewCaptureTarget;
}>) {
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const { frameKey, attachStage } = vm;

  return (
    <div className="qa-stage" data-frame={vm.device.frame} ref={attachStage}>
      <p className="sr-only qa-preview__device">
        {viewportLabel(vm.device, vm.dimensions)}
      </p>
      <div
        className="qa-device"
        data-frame={vm.device.frame}
        data-orientation={vm.dimensions.orientation}
        style={deviceStyle(vm)}
      >
        <span
          className="qa-device__chrome qa-device__sensor"
          aria-hidden="true"
        />
        <span
          className="qa-device__chrome qa-device__home"
          aria-hidden="true"
        />
        <span
          className="qa-device__chrome qa-device__buttons qa-device__buttons--start"
          aria-hidden="true"
        />
        <span
          className="qa-device__chrome qa-device__buttons qa-device__buttons--end"
          aria-hidden="true"
        />
        <div className="qa-device__screen">
          {loadedKey === frameKey ? null : (
            <p className="qa-device__loading" role="status">
              Loading preview…
            </p>
          )}
          <iframe
            key={frameKey}
            ref={frameRef}
            className="qa-device__frame"
            onLoad={() => setLoadedKey(frameKey)}
            referrerPolicy="no-referrer"
            sandbox={sandbox}
            src={url}
            title={`Preview of ${vm.host ?? url}`}
          />
        </div>
      </div>
    </div>
  );
}

function Unavailable({ vm }: Readonly<{ vm: StudioViewportViewModel }>) {
  return (
    <div className="qa-stage qa-stage--empty">
      <p className="qa-stage__reason">{vm.unavailableReason}</p>
      {vm.pageUrl ? (
        <a
          className="ghost-button qa-stage__open"
          href={vm.pageUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open in new tab
          <ExternalIcon />
        </a>
      ) : null}
    </div>
  );
}

function PaneContent({
  vm,
  frameRef,
}: Readonly<{ vm: StudioViewportViewModel; frameRef?: PreviewCaptureTarget }>) {
  if (!vm.canFrame || !vm.pageUrl) return <Unavailable vm={vm} />;
  if (!vm.sandbox) {
    return (
      <div className="qa-stage">
        <p className="qa-device__loading" role="status">
          Loading preview…
        </p>
      </div>
    );
  }
  return (
    <DeviceFrame
      vm={vm}
      url={vm.pageUrl}
      sandbox={vm.sandbox}
      frameRef={frameRef}
    />
  );
}

export function PreviewPane({
  vm,
  frameRef,
}: Readonly<{ vm: StudioViewportViewModel; frameRef?: PreviewCaptureTarget }>) {
  return (
    <section className="qa-preview" aria-label="Preview">
      <PaneContent vm={vm} frameRef={frameRef} />
    </section>
  );
}
