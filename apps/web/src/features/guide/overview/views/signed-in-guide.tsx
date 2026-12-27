'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';

import type { AppRole } from '@/shared/api/contracts';

import {
  GUIDE_ROLES,
  GUIDE_STEPS,
  GUIDE_TOPICS,
  topicFromHash,
  type GuideStep,
} from '../model/guide-content';

function onHashChange(notify: () => void): () => void {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

function StepPlace({ step }: Readonly<{ step: GuideStep }>) {
  if (!step.place) return null;
  return step.href ? (
    <Link className="guide-step__place" href={step.href}>
      {step.place}
    </Link>
  ) : (
    <span className="guide-step__place">{step.place}</span>
  );
}

export function SignedInGuide({
  appRole,
}: Readonly<{ appRole: AppRole | null | undefined }>) {
  const [picked, setPicked] = useState<AppRole | null>(null);
  const role = picked ?? appRole ?? 'member';
  const openTopic = useSyncExternalStore(
    onHashChange,
    () => topicFromHash(window.location.hash),
    () => null,
  );

  return (
    <div className="guide">
      <div className="guide-roles" role="group" aria-label="Your role">
        {GUIDE_ROLES.map((entry) => (
          <button
            key={entry.role}
            type="button"
            aria-pressed={entry.role === role}
            onClick={() => setPicked(entry.role)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div className="guide-columns">
        <section aria-labelledby="guide-steps">
          <h2 id="guide-steps">Your steps</h2>
          <ol className="guide-steps">
            {GUIDE_STEPS[role].map((step, index) => (
              <li key={step.title} className="guide-step">
                <span className="guide-step__number" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="guide-step__text">
                  <strong>{step.title}</strong>
                  <span>{step.detail}</span>
                </span>
                <StepPlace step={step} />
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="guide-topics">
          <h2 id="guide-topics">Topics</h2>
          <div className="guide-topics">
            {GUIDE_TOPICS.map((topic) => (
              <details
                key={topic.id}
                id={topic.id}
                open={openTopic === topic.id ? true : undefined}
              >
                <summary>{topic.title}</summary>
                <ul>
                  {topic.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
