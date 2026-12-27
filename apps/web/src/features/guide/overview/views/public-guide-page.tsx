'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import { PIPELINE_BRANCHES } from '@/shared/api/pipeline-branches';
import { FlowBackground } from '@/shared/layout/flow-background';
import { PublicSiteNav } from '@/shared/layout/public-site-nav';

import { FlowExplainer } from './flow-explainer';

const EASE_OUT: [number, number, number, number] = [0.25, 0, 0, 1];

export function PublicGuidePage({ error }: Readonly<{ error: string | null }>) {
  const prefersReducedMotion = useReducedMotion();
  const reduced = prefersReducedMotion ?? false;
  const steps = [
    {
      label: 'Stack',
      title: 'Choose your stack',
      body: 'Pick the repository shape, framework, runtime, and checks that match the project you want to ship.',
    },
    {
      label: 'Repo',
      title: 'Generate the repository',
      body: 'AlphaCI creates the GitHub repository, starter project, protected branches, and workflow files.',
    },
    {
      label: 'Gates',
      title: 'Promote safely',
      body: 'Changes move through dev, uat and main with pull requests, checks and approvals.',
    },
    {
      label: 'Deploy',
      title: 'Deploy to hosting',
      body: 'Connect your own Vercel or Render account from the same governed pipeline.',
    },
  ];

  return (
    <main className="public-guide-shell" suppressHydrationWarning>
      <a href="#guide-main" className="skip-link">
        Skip to guide content
      </a>
      <FlowBackground />
      <PublicSiteNav active="guide" />

      <div id="guide-main" className="public-guide-content">
        <motion.section
          className="public-guide-hero"
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: EASE_OUT }}
        >
          <div>
            <h1>How AlphaCI works</h1>
            <p>
              AlphaCI turns a project idea into a governed GitHub repository
              with CI/CD, branch promotion, quality gates, and deployment
              targets already wired in.
            </p>
          </div>
          <div className="public-guide-actions">
            <Link className="public-site-cta" href="/signup">
              Start free
            </Link>
            <Link className="public-guide-link" href="/login">
              Sign in
            </Link>
          </div>
        </motion.section>

        {error && (
          <p className="public-guide-status" role="status">
            Session check failed, but the public guide is still available.
          </p>
        )}

        <section
          className="public-guide-workflow"
          aria-label="AlphaCI workflow"
        >
          <div className="public-guide-workflow-head">
            <div>
              <p>Workflow setup preview</p>
              <h2>From setup to governed deploy</h2>
            </div>
            <div
              className="public-guide-branch-flow"
              aria-label="Branch promotion path"
            >
              {PIPELINE_BRANCHES.map((branch, index) => (
                <Fragment key={branch}>
                  {index > 0 ? <i aria-hidden="true" /> : null}
                  <span>{branch}</span>
                </Fragment>
              ))}
            </div>
          </div>

          <div className="public-guide-workflow-body">
            <div className="public-guide-step-list">
              {steps.map((step, index) => (
                <motion.article
                  key={step.title}
                  className="public-guide-step"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-80px' }}
                  transition={{
                    duration: 0.28,
                    ease: EASE_OUT,
                    delay: index * 0.04,
                  }}
                >
                  <div className="public-guide-step-top">
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <strong>{step.label}</strong>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </motion.article>
              ))}
            </div>

            <motion.aside
              className="public-guide-workflow-panel"
              aria-label="Generated workflow preview"
              initial={reduced ? false : { opacity: 0, y: 12 }}
              whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.28, ease: EASE_OUT, delay: 0.12 }}
            >
              <div className="public-guide-panel-top">
                <span>alphaci.yml</span>
                <strong>ready</strong>
              </div>
              <pre aria-hidden="true">{`repo:
  runtime: next
  branches:
    - dev
    - uat
    - main

checks:
  install: npm ci
  quality: npm test
  build: npm run build

deploy:
  provider: byo_vercel
  promote: on_approval`}</pre>
            </motion.aside>
          </div>
        </section>

        <section
          className="public-guide-flow"
          aria-label="Branch promotion model"
        >
          <div>
            <h2>Built around promotion, not just generation</h2>
            <p>
              AlphaCI does not just produce a YAML file. It gives teams a
              repeatable path from feature work to production so every repo
              follows the same release discipline.
            </p>
          </div>
          <FlowExplainer heading={null} variant="compact" />
        </section>

        <section className="public-guide-final">
          <h2>Ready to build your first workflow?</h2>
          <div>
            <Link className="public-site-cta" href="/signup">
              Start free
            </Link>
            <Link className="public-guide-link" href="/login">
              Sign in
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
