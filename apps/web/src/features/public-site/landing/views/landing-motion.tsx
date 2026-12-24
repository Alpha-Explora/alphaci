'use client';

import { useState, type ReactNode } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';

import { cn } from '@/shared/ui/cn';

type Reduced = boolean | null | undefined;

const heroEase: [number, number, number, number] = [0.25, 1, 0.5, 1];

interface MorphRevealProps {
  children: ReactNode;
  reduced?: Reduced;
  className?: string;
}

export function MorphReveal({
  children,
  reduced = false,
  className,
}: Readonly<MorphRevealProps>) {
  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 64, scale: 0.965 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.6, ease: heroEase }}
      data-morph-reveal="true"
    >
      {children}
    </motion.div>
  );
}

type BlobTone = 'brand' | 'accent' | 'violet' | 'amber' | 'rose';

const BLOB_TONES: Record<BlobTone, string> = {
  brand:
    'bg-[radial-gradient(circle_at_35%_35%,color-mix(in_srgb,var(--brand)_16%,transparent),color-mix(in_srgb,var(--brand-strong)_5%,transparent)_60%,transparent_75%)]',
  accent:
    'bg-[radial-gradient(circle_at_35%_35%,rgba(52,211,153,0.14),rgba(16,185,129,0.04)_60%,transparent_75%)]',
  violet:
    'bg-[radial-gradient(circle_at_35%_35%,rgba(167,139,250,0.14),rgba(124,58,237,0.05)_60%,transparent_75%)]',
  amber:
    'bg-[radial-gradient(circle_at_35%_35%,color-mix(in_srgb,var(--warning)_12%,transparent),color-mix(in_srgb,var(--warning)_4%,transparent)_60%,transparent_75%)]',
  rose: 'bg-[radial-gradient(circle_at_35%_35%,rgba(244,114,182,0.12),rgba(219,39,119,0.04)_60%,transparent_75%)]',
};

type AvatarTone = 'brand' | 'accent' | 'violet' | 'amber' | 'rose';

const AVATAR_GRADIENTS: Record<AvatarTone, string> = {
  brand: 'bg-[linear-gradient(135deg,var(--brand),var(--brand-strong))]',
  accent: 'bg-[linear-gradient(135deg,#34d399,#10b981)]',
  violet: 'bg-[linear-gradient(135deg,#a78bfa,#7c3aed)]',
  amber: 'bg-[linear-gradient(135deg,var(--warning),var(--warning))]',
  rose: 'bg-[linear-gradient(135deg,#f472b6,#db2777)]',
};

interface PersonAvatarProps {
  photo?: string;
  fallbackPhoto?: string;
  initials: string;
  name: string;
  tone?: AvatarTone;
  className?: string;
  ringClassName?: string;
}

export function PersonAvatar({
  photo,
  fallbackPhoto,
  initials,
  name,
  tone = 'brand',
  className,
  ringClassName = 'ring-white/10',
}: Readonly<PersonAvatarProps>) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const src =
    photo && !primaryFailed
      ? photo
      : fallbackPhoto && !fallbackFailed
        ? fallbackPhoto
        : null;

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        loading="lazy"
        onError={() =>
          src === photo ? setPrimaryFailed(true) : setFallbackFailed(true)
        }
        className={cn(
          'shrink-0 rounded-full object-cover ring-2',
          ringClassName,
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-[var(--font-dash-display),system-ui,sans-serif] font-extrabold text-brand-foreground ring-2',
        AVATAR_GRADIENTS[tone],
        ringClassName,
        className,
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

const BLOB_SHAPES = [
  '42% 58% 62% 38% / 46% 42% 58% 54%',
  '58% 42% 38% 62% / 54% 58% 42% 46%',
  '38% 62% 55% 45% / 60% 38% 62% 40%',
  '42% 58% 62% 38% / 46% 42% 58% 54%',
];

interface MorphingBlobProps {
  reduced?: Reduced;
  tone?: BlobTone;
  className?: string;
  delay?: number;
}

export function MorphingBlob({
  reduced = false,
  tone = 'brand',
  className,
  delay = 0,
}: Readonly<MorphingBlobProps>) {
  return (
    <motion.div
      className={cn(
        'pointer-events-none absolute blur-3xl',
        BLOB_TONES[tone],
        className,
      )}
      aria-hidden="true"
      data-morphing-blob="true"
      style={{ borderRadius: BLOB_SHAPES[0] }}
      animate={
        reduced
          ? undefined
          : {
              borderRadius: BLOB_SHAPES,
              rotate: [0, 14, -8, 0],
              scale: [1, 1.08, 0.96, 1],
            }
      }
      transition={
        reduced
          ? undefined
          : { duration: 22, delay, repeat: Infinity, ease: 'easeInOut' }
      }
    />
  );
}

interface ScenePhotoProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  overlay?: boolean;
}

export function ScenePhoto({
  src,
  alt,
  className,
  imgClassName,
  overlay = true,
}: Readonly<ScenePhotoProps>) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn('relative overflow-hidden', className)}
      data-scene-photo="true"
    >
      {failed ? (
        <div
          className="absolute inset-0 bg-[linear-gradient(135deg,var(--ink-850),var(--ink-900))]"
          aria-hidden="true"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={cn('size-full object-cover', imgClassName)}
        />
      )}
      {overlay && (
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(160deg,color-mix(in_srgb,var(--ink-950)_30%,transparent)_0%,color-mix(in_srgb,var(--brand)_6%,transparent)_55%,color-mix(in_srgb,var(--ink-950)_40%,transparent)_100%)] mix-blend-multiply"
          aria-hidden="true"
        />
      )}
    </div>
  );
}

interface ScrollProgressBarProps {
  reduced?: Reduced;
}

export function ScrollProgressBar({
  reduced = false,
}: Readonly<ScrollProgressBarProps>) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 28,
    mass: 0.4,
  });

  if (reduced) {
    return null;
  }

  return (
    <motion.div
      className="fixed inset-x-0 top-0 z-[90] h-[2px] origin-left bg-[linear-gradient(90deg,var(--brand),var(--brand-accent))] shadow-[0_0_12px_color-mix(in_srgb,var(--brand)_45%,transparent)]"
      style={{ scaleX }}
      aria-hidden="true"
      data-scroll-progress-bar="true"
    />
  );
}
