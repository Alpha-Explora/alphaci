'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

import { partsSummary } from '../../model/home-label-rules';
import type {
  BarPart,
  HomeBlockState,
  HomeStage,
} from '../../model/home-persona-types';
import { useCountUp } from './count-up';
import { sectionVariants } from './motion';

type Tone = HomeStage['tone'];

const TONE_PATHS: Readonly<Record<Tone, string>> = {
  ok: 'M5 12.5l4.5 4.5L19 7.5',
  danger: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  running: 'M12 4a8 8 0 1 1-8 8',
  warn: 'M12 5v9M12 18.5v.5',
  muted: 'M7 12h10',
};

export function ToneIcon({
  tone,
  label,
}: Readonly<{ tone: Tone; label: string }>) {
  return (
    <span
      className={`home-icon home-icon--${tone}`}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={TONE_PATHS[tone]} />
      </svg>
    </span>
  );
}

export function HomeLine({
  href,
  icon,
  title,
  detail,
  tip,
  end,
}: Readonly<{
  href: string;
  icon?: ReactNode;
  title: string;
  detail?: string | null;
  tip?: string;
  end?: ReactNode;
}>) {
  return (
    <Link href={href} className="home-line" title={tip}>
      {icon}
      <strong>{title}</strong>
      {detail ? <small>{detail}</small> : null}
      {end ? <span className="home-line-end">{end}</span> : null}
    </Link>
  );
}

export function StageBar({
  parts,
  empty,
}: Readonly<{ parts: ReadonlyArray<BarPart>; empty: string }>) {
  const label = partsSummary(parts);
  if (!label) return <span className="home-none">{empty}</span>;
  return (
    <span className="home-bar" role="img" aria-label={label} title={label}>
      {parts
        .filter((part) => part.value > 0)
        .map((part) => (
          <span
            key={part.label}
            className={`home-bar-part home-bar-part--${part.tone}`}
            style={{ flexGrow: part.value }}
          >
            {part.value}
          </span>
        ))}
    </span>
  );
}

export function BarLegend({
  parts,
}: Readonly<{ parts: ReadonlyArray<Pick<BarPart, 'label' | 'tone'>> }>) {
  return (
    <span className="home-legend">
      {parts.map(({ label, tone }) => (
        <span
          key={label}
          className={`home-legend-item home-legend-item--${tone}`}
        >
          {label}
        </span>
      ))}
    </span>
  );
}

function BlockSkeleton() {
  return (
    <div className="home-skeleton" role="status" aria-label="Loading">
      <span className="home-skeleton-row" />
      <span className="home-skeleton-row" />
      <span className="home-skeleton-row home-skeleton-row--short" />
    </div>
  );
}

function BlockBody({
  state,
  children,
}: Readonly<{ state: HomeBlockState; children: ReactNode }>) {
  if (state.loading) return <BlockSkeleton />;
  if (state.error) {
    return (
      <p className="dashboard-empty home-block-error" role="alert">
        {state.error}
      </p>
    );
  }
  return <>{children}</>;
}

export function EmptyLine({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="dashboard-empty">{children}</p>;
}

export function InlineLink({
  href,
  label,
  children,
}: Readonly<{ href: string; label?: string; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="dashboard-inline-link"
      aria-label={label}
      title={label}
    >
      {children} <span aria-hidden="true">→</span>
    </Link>
  );
}

export function HomeBlock({
  id,
  title,
  legend,
  action,
  note,
  state,
  reduced,
  order,
  children,
}: Readonly<{
  id: string;
  title: string;
  legend?: ReactNode;
  action?: ReactNode;
  note?: string | null;
  state: HomeBlockState;
  reduced: boolean | null;
  order: number;
  children: ReactNode;
}>) {
  return (
    <motion.section
      className="home-section"
      aria-labelledby={`${id}-title`}
      custom={order}
      variants={sectionVariants}
      initial={reduced ? false : 'hidden'}
      animate="visible"
    >
      <div className="home-section-head">
        <div className="home-section-titles">
          <h2 id={`${id}-title`}>{title}</h2>
          {legend}
        </div>
        {action}
      </div>
      {note ? <p className="home-section-note">{note}</p> : null}
      <BlockBody state={state}>{children}</BlockBody>
    </motion.section>
  );
}

function metricText(
  known: number | null,
  shown: number | null,
  suffix: string,
): string {
  if (known === null) return '—';
  return `${shown ?? known}${suffix}`;
}

export function DashboardMetric({
  value,
  label,
  loading,
  reduced,
  href,
  suffix,
  hint,
}: Readonly<{
  value: number | null;
  label: string;
  loading: boolean;
  reduced: boolean | null;
  href?: string;
  suffix?: string;
  hint?: string;
}>) {
  const known = loading || value === null ? null : value;
  const animatedValue = useCountUp(reduced ? null : known, 700);
  const tip = loading ? undefined : hint;
  const content = (
    <>
      <span className="metric-cell-label">{label}</span>
      <span className="metric-cell-num">
        {metricText(known, reduced ? known : animatedValue, suffix ?? '')}
      </span>
      {tip ? <span className="sr-only">{tip}</span> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className="metric-cell metric-cell--link" title={tip}>
        {content}
      </Link>
    );
  }
  return (
    <div className="metric-cell" title={tip}>
      {content}
    </div>
  );
}
