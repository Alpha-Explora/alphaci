'use client';

import { motion, useReducedMotion } from 'framer-motion';

import { StackLogo, type StackLogoName } from '@/shared/ui/brand';

const STACKS: Array<{ name: StackLogoName }> = [
  { name: 'Next.js' },
  { name: 'React' },
  { name: 'NestJS' },
  { name: 'Node.js' },
];

const BASE_REPEATS = 3;
const BASE_STACKS = Array.from({ length: BASE_REPEATS }, () => STACKS).flat();
const LOOPED_STACKS = [...BASE_STACKS, ...BASE_STACKS];

export function SupportedStacksSection() {
  const prefersReducedMotion = useReducedMotion();
  const stacks = prefersReducedMotion ? STACKS : LOOPED_STACKS;

  return (
    <section
      className="relative bg-[var(--bg-soft)] py-8"
      aria-label="Supported Ecosystems"
    >
      <p className="mb-5 mt-8 text-center font-mono text-[0.85rem] font-bold uppercase tracking-[0.22em] text-[var(--text-secondary)]">
        Supported stacks
      </p>

      <div className="relative overflow-hidden py-[0.9rem] pb-[1.6rem] [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
        <motion.div
          className={
            prefersReducedMotion
              ? 'flex w-auto flex-wrap justify-center gap-5'
              : 'flex w-max gap-5 will-change-transform'
          }
          animate={
            prefersReducedMotion
              ? undefined
              : { x: ['0%', 'calc(-50% - 0.625rem)'] }
          }
          transition={
            prefersReducedMotion
              ? undefined
              : { duration: 38, ease: 'linear', repeat: Infinity }
          }
        >
          {stacks.map((stack, index) => {
            const isDuplicate = index >= STACKS.length;

            return (
              <div
                key={`${stack.name}-${index}`}
                className="inline-flex min-w-[10rem] flex-none items-center justify-center gap-3 rounded-xl border border-brand/15 bg-[color-mix(in_srgb,var(--ink-800)_72%,transparent)] px-[2rem] py-[1.2rem] font-mono text-[1.1rem] font-bold tracking-normal text-[var(--paper-500)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors duration-200 hover:bg-[color-mix(in_srgb,var(--ink-800)_85%,transparent)]"
                data-stack-badge="true"
                data-stack-name={stack.name}
                aria-hidden={isDuplicate ? 'true' : undefined}
              >
                <StackLogo name={stack.name} className="size-6 shrink-0" />
                {stack.name}
              </div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
