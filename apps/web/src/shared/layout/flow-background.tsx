'use client';

import { type CSSProperties } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { useTheme } from '@/shared/layout/theme-context';

const PARALLAX = {
  upSlow: -130,
  downFast: 210,
  upMed: -80,
  downMed: 120,
  darkLayer: -100,
  swellTo: 1.22,
} as const;

interface OrbProps {
  scrollY: MotionValue<number>;
  scrollScale: MotionValue<number>;
  gradient: string;
  size: string;
  position: CSSProperties;
  idle: { x: number[]; y: number[]; scale: number[] };
  duration: number;
  blur?: number;
  opacity?: number;
}

function LightOrb({
  scrollY,
  scrollScale,
  gradient,
  size,
  position,
  idle,
  duration,
  blur = 64,
  opacity = 0.42,
}: OrbProps) {
  return (
    <motion.div
      aria-hidden="true"
      style={{
        position: 'absolute',
        ...position,
        y: scrollY,
        scale: scrollScale,
        willChange: 'transform',
      }}
    >
      <motion.div
        animate={{ x: idle.x, y: idle.y, scale: idle.scale }}
        transition={{
          duration,
          repeat: Infinity,
          repeatType: 'mirror',
          ease: 'easeInOut',
        }}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          background: gradient,
          filter: `blur(${blur}px)`,
          opacity,
        }}
      />
    </motion.div>
  );
}

const ROOT_STYLE: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: -1,
  pointerEvents: 'none',
  overflow: 'hidden',
  background: 'var(--bg-base)',
};

const LIGHT_STATIC_GRADIENT =
  'radial-gradient(ellipse 60% 50% at 78% -8%, color-mix(in srgb, var(--tint-brand) 30%, transparent) 0%, transparent 60%),' +
  'radial-gradient(ellipse 50% 45% at 18% 5%, rgba(167,139,250,0.28) 0%, transparent 60%),' +
  'radial-gradient(ellipse 45% 40% at 50% 95%, rgba(52,211,153,0.24) 0%, transparent 60%)';

const DARK_STATIC_GRADIENT =
  'radial-gradient(ellipse 60% 50% at 75% -10%, color-mix(in srgb, var(--tint-brand-strong) 28%, transparent) 0%, transparent 60%),' +
  'radial-gradient(ellipse 50% 40% at 20% 0%, rgba(139,92,246,0.25) 0%, transparent 60%),' +
  'radial-gradient(ellipse 40% 35% at 50% 90%, color-mix(in srgb, var(--tint-brand) 22%, transparent) 0%, transparent 60%)';

interface FlowBackgroundProps {
  variant?: 'aurora' | 'calm';
}

export function FlowBackground({
  variant = 'aurora',
}: Readonly<FlowBackgroundProps>) {
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const { scrollYProgress } = useScroll();
  const driftUpSlow = useTransform(
    scrollYProgress,
    [0, 1],
    [0, PARALLAX.upSlow],
  );
  const driftDownFast = useTransform(
    scrollYProgress,
    [0, 1],
    [0, PARALLAX.downFast],
  );
  const driftUpMed = useTransform(scrollYProgress, [0, 1], [0, PARALLAX.upMed]);
  const driftDownMed = useTransform(
    scrollYProgress,
    [0, 1],
    [0, PARALLAX.downMed],
  );
  const swellScale = useTransform(
    scrollYProgress,
    [0, 1],
    [1, PARALLAX.swellTo],
  );
  const darkParallax = useTransform(
    scrollYProgress,
    [0, 1],
    [0, PARALLAX.darkLayer],
  );

  if (variant === 'calm') {
    return (
      <div
        className="flow-bg flow-bg--calm"
        aria-hidden="true"
        style={ROOT_STYLE}
      >
        <div className="flow-bg__calm-surface" />
      </div>
    );
  }

  if (reduced) {
    return (
      <div
        className="flow-bg"
        aria-hidden="true"
        style={{ ...ROOT_STYLE, opacity: 1 }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: isLight ? LIGHT_STATIC_GRADIENT : DARK_STATIC_GRADIENT,
          }}
        />
      </div>
    );
  }

  if (isLight) {
    return (
      <div
        className="flow-bg"
        aria-hidden="true"
        style={{ ...ROOT_STYLE, opacity: 1 }}
      >
        <LightOrb
          scrollY={driftUpSlow}
          scrollScale={swellScale}
          gradient="radial-gradient(circle, var(--tint-brand) 0%, var(--tint-brand-strong) 45%, transparent 70%)"
          size="58vw"
          position={{ top: '-16%', right: '-12%' }}
          idle={{
            x: [0, 40, -20, 0],
            y: [0, -28, 18, 0],
            scale: [1, 1.06, 0.98, 1],
          }}
          duration={22}
          opacity={0.4}
        />
        <LightOrb
          scrollY={driftDownFast}
          scrollScale={swellScale}
          gradient="radial-gradient(circle, #a78bfa 0%, #7c3aed 45%, transparent 70%)"
          size="52vw"
          position={{ top: '-10%', left: '-16%' }}
          idle={{
            x: [0, -34, 22, 0],
            y: [0, 26, -16, 0],
            scale: [1, 1.05, 0.97, 1],
          }}
          duration={26}
          opacity={0.38}
        />
        <LightOrb
          scrollY={driftUpMed}
          scrollScale={swellScale}
          gradient="radial-gradient(circle, #34d399 0%, #059669 45%, transparent 70%)"
          size="48vw"
          position={{ bottom: '-14%', left: '10%' }}
          idle={{
            x: [0, 30, -24, 0],
            y: [0, -20, 24, 0],
            scale: [1, 1.07, 0.96, 1],
          }}
          duration={30}
          opacity={0.34}
        />
        <LightOrb
          scrollY={driftDownMed}
          scrollScale={swellScale}
          gradient="radial-gradient(circle, var(--warning) 0%, #fb7185 52%, transparent 72%)"
          size="44vw"
          position={{ bottom: '-12%', right: '-10%' }}
          idle={{
            x: [0, -26, 18, 0],
            y: [0, 22, -18, 0],
            scale: [1, 1.06, 0.98, 1],
          }}
          duration={24}
          blur={56}
          opacity={0.3}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'radial-gradient(circle, color-mix(in srgb, var(--tint-shade) 5%, transparent) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
      </div>
    );
  }

  return (
    <div className="flow-bg" aria-hidden="true" style={ROOT_STYLE}>
      <motion.div
        style={{
          position: 'absolute',
          inset: 0,
          y: darkParallax,
          willChange: 'transform',
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: '85vw',
            height: '85vw',
            borderRadius: '50%',
            background:
              'radial-gradient(ellipse, var(--tint-brand-strong) 0%, var(--terracotta-700) 40%, transparent 70%)',
            filter: 'blur(60px)',
            opacity: 0.2,
            top: '-22%',
            right: '-18%',
            animation: 'orb-drift-a 20s ease-in-out infinite',
          }}
        />

        <div
          style={{
            position: 'absolute',
            width: '75vw',
            height: '75vw',
            borderRadius: '50%',
            background:
              'radial-gradient(ellipse, #8b5cf6 0%, #6d28d9 45%, transparent 70%)',
            filter: 'blur(60px)',
            opacity: 0.22,
            top: '-12%',
            left: '-22%',
            animation: 'orb-drift-b 26s ease-in-out infinite',
          }}
        />

        <div
          style={{
            position: 'absolute',
            width: '70vw',
            height: '70vw',
            borderRadius: '50%',
            background:
              'radial-gradient(ellipse, #06b6d4 0%, var(--tint-brand-deep) 45%, transparent 70%)',
            filter: 'blur(60px)',
            opacity: 0.18,
            bottom: '-18%',
            left: '22%',
            animation: 'orb-drift-c 30s ease-in-out infinite',
          }}
        />

        <div
          style={{
            position: 'absolute',
            width: '62vw',
            height: '62vw',
            borderRadius: '50%',
            background:
              'radial-gradient(ellipse, #10b981 0%, #059669 45%, transparent 70%)',
            filter: 'blur(52px)',
            opacity: 0.16,
            bottom: '-12%',
            right: '-12%',
            animation: 'orb-drift-d 24s ease-in-out infinite',
          }}
        />

        <div
          style={{
            position: 'absolute',
            width: '60vw',
            height: '60vw',
            borderRadius: '50%',
            background:
              'radial-gradient(ellipse, var(--tint-brand) 0%, var(--terracotta-800) 50%, transparent 70%)',
            filter: 'blur(52px)',
            opacity: 0.16,
            bottom: '5%',
            left: '50%',
            transform: 'translateX(-50%)',
            animation: 'orb-pulse-e 18s ease-in-out infinite',
          }}
        />

        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'radial-gradient(circle, rgba(255,255,255,0.035) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
      </motion.div>
    </div>
  );
}
