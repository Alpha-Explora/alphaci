'use client';

import Link from 'next/link';

import { BrandMark } from '@/shared/layout/brand-mark';
import { InstanceLabel } from '@/shared/layout/instance-label';

import { useOAuthLoginViewModel } from '../view-models/use-oauth-login-view-model';
import './login.css';

interface OAuthLoginViewProps {
  mode: 'login' | 'signup';
  title: string;
  subtitle: string;
  switchText?: string;
  switchHref?: string;
  switchCta?: string;
}

const STAGES = [
  {
    name: 'Access',
    detail: 'Access is confirmed before any job runs.',
  },
  {
    name: 'Quality',
    detail: 'Lint, tests and a dependency audit run on every branch.',
  },
  {
    name: 'Package',
    detail: 'The app is built after the quality stage passes.',
  },
  {
    name: 'Verify',
    detail: 'The deployed app is tested where it runs.',
  },
] as const;

function GitHubGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 .5C5.65.5.5 5.77.5 12.27c0 5.2 3.3 9.6 7.88 11.15.58.11.79-.26.79-.57 0-.28-.01-1.2-.02-2.18-3.2.71-3.88-1.39-3.88-1.39-.53-1.37-1.29-1.73-1.29-1.73-1.05-.74.08-.73.08-.73 1.17.08 1.78 1.22 1.78 1.22 1.03 1.81 2.71 1.29 3.37.98.1-.77.4-1.29.72-1.58-2.56-.3-5.26-1.3-5.26-5.8 0-1.28.45-2.33 1.18-3.16-.12-.3-.51-1.53.11-3.19 0 0 .97-.32 3.18 1.2a10.8 10.8 0 0 1 5.8 0c2.2-1.52 3.17-1.2 3.17-1.2.63 1.66.24 2.9.12 3.19.73.83 1.17 1.88 1.17 3.16 0 4.51-2.71 5.49-5.3 5.78.41.37.78 1.08.78 2.17 0 1.57-.01 2.83-.01 3.21 0 .31.21.69.8.57a11.83 11.83 0 0 0 7.87-11.15C23.5 5.77 18.35.5 12 .5Z"
      />
    </svg>
  );
}

export function OAuthLoginView({
  mode,
  title,
  subtitle,
  switchText,
  switchHref,
  switchCta,
}: Readonly<OAuthLoginViewProps>) {
  const vm = useOAuthLoginViewModel(mode);

  return (
    <main className="login">
      <div className="login__column">
        <header className="login__top">
          <BrandMark height={36} />
          <InstanceLabel />
        </header>

        <section className="login__form" aria-labelledby="login-title">
          <h1 id="login-title">{title}</h1>
          <p className="login__subtitle">{subtitle}</p>
          <GitHubLoginButton
            mode={mode}
            isWarming={vm.isWarming}
            href={vm.githubLoginHref}
            handleLogin={vm.handleLogin}
          />
          {mode === 'login' && vm.canQuickLogin ? (
            <DevQuickLoginButton
              isLoggingIn={vm.isQuickLoggingIn}
              onClick={vm.handleQuickLogin}
            />
          ) : null}
          {vm.quickLoginError ? (
            <p className="login__error" role="alert">
              {vm.quickLoginError}
            </p>
          ) : null}
          <p className="login__status" role="status">
            {vm.status === 'loading' ? 'Checking for an open session…' : ''}
          </p>
          <SwitchPrompt text={switchText} href={switchHref} cta={switchCta} />
        </section>

        <footer className="login__foot">by Alphaexplora</footer>
      </div>

      <StagesPanel />
    </main>
  );
}

function StagesPanel() {
  return (
    <aside className="login__panel" aria-labelledby="login-panel-title">
      <h2 id="login-panel-title">Four stages from commit to live.</h2>
      <ol className="login__stages">
        {STAGES.map((stage) => (
          <li key={stage.name}>
            <span className="login__tile" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M6.5 12.5l3.6 3.7 7.4-7.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <strong>{stage.name}</strong>
            <p>{stage.detail}</p>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function DevQuickLoginButton({
  isLoggingIn,
  onClick,
}: Readonly<{ isLoggingIn: boolean; onClick: () => Promise<void> }>) {
  return (
    <button
      type="button"
      className="login__quick"
      disabled={isLoggingIn}
      onClick={() => void onClick()}
    >
      {isLoggingIn
        ? 'Starting local session...'
        : 'Quick login · local development'}
    </button>
  );
}

function GitHubLoginButton({
  mode,
  isWarming,
  href,
  handleLogin,
}: Readonly<{
  mode: OAuthLoginViewProps['mode'];
  isWarming: boolean;
  href: string;
  handleLogin: ReturnType<typeof useOAuthLoginViewModel>['handleLogin'];
}>) {
  const idleLabel =
    mode === 'login' ? 'Continue with GitHub' : 'Sign up with GitHub';
  return (
    <a
      href={href}
      aria-disabled={isWarming}
      className="login__github"
      onClick={(event) => void handleLogin(event)}
    >
      <GitHubGlyph />
      <span>{isWarming ? 'Connecting...' : idleLabel}</span>
    </a>
  );
}

function SwitchPrompt({
  text,
  href,
  cta,
}: Readonly<{ text?: string; href?: string; cta?: string }>) {
  if (!text || !href || !cta) return null;
  return (
    <p className="login__switch">
      {text} <Link href={href}>{cta}</Link>
    </p>
  );
}
