'use client';

import { useEffect, useRef } from 'react';
import { useTheme } from '@/shared/layout/theme-context';

const BAYER_8 = [
  0, 48, 12, 60, 3, 51, 15, 63, 32, 16, 44, 28, 35, 19, 47, 31, 8, 56, 4, 52,
  11, 59, 7, 55, 40, 24, 36, 20, 43, 27, 39, 23, 2, 50, 14, 62, 1, 49, 13, 61,
  34, 18, 46, 30, 33, 17, 45, 29, 10, 58, 6, 54, 9, 57, 5, 53, 42, 26, 38, 22,
  41, 25, 37, 21,
];

const CELL = 7;

interface DitherBackgroundProps {
  className?: string;
}

export function DitherBackground({
  className = 'auth-dither-background',
}: Readonly<DitherBackgroundProps>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isLight = theme === 'light';
    const dot = isLight ? [40, 52, 74] : [88, 166, 255];
    const baseAlpha = isLight ? 26 : 26;
    const peakAlpha = isLight ? 74 : 82;

    let width = 0;
    let height = 0;
    let imageData: ImageData | null = null;
    let frame = 0;

    const target = { x: -9999, y: -9999 };
    const pointer = { x: -9999, y: -9999 };
    let energy = 0;
    let lastMove = -9999;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.ceil(rect.width / CELL));
      height = Math.max(1, Math.ceil(rect.height / CELL));
      canvas.width = width;
      canvas.height = height;
      imageData = context.createImageData(width, height);
    };

    const movePointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      target.x = ((event.clientX - rect.left) / rect.width) * width;
      target.y = ((event.clientY - rect.top) / rect.height) * height;
      lastMove = performance.now();
    };

    const draw = (time: number) => {
      if (!imageData) return;
      const pixels = imageData.data;
      const t = reducedMotion.matches ? 0 : time * 0.001;

      const engaged = !reducedMotion.matches && time - lastMove < 800;
      energy += ((engaged ? 1 : 0) - energy) * 0.08;
      pointer.x += (target.x - pointer.x) * 0.12;
      pointer.y += (target.y - pointer.y) * 0.12;

      const radius = width * 0.24;

      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const index = (y * width + x) * 4;
          const nx = x / width;
          const ny = y / height;

          const ambient =
            0.5 +
            0.28 * Math.sin(nx * 5.0 + t * 0.5) +
            0.24 * Math.cos(ny * 4.0 - t * 0.4) +
            0.18 * Math.sin((nx + ny) * 8.0 + t * 0.32);

          let ripple = 0;
          if (energy > 0.01) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const falloff = Math.exp(-dist / (radius * 0.5));
            ripple = Math.sin(dist * 0.32 - t * 3.0) * falloff * energy * 0.65;
          }

          const brightness = ambient + ripple;
          const threshold = (BAYER_8[(y & 7) * 8 + (x & 7)] + 0.5) / 64;

          if (brightness > threshold) {
            const intensity = Math.min((brightness - threshold) * 3, 1);
            pixels[index] = dot[0];
            pixels[index + 1] = dot[1];
            pixels[index + 2] = dot[2];
            pixels[index + 3] = baseAlpha + intensity * (peakAlpha - baseAlpha);
          } else {
            pixels[index + 3] = 0;
          }
        }
      }

      context.putImageData(imageData, 0, 0);
      if (!reducedMotion.matches) frame = window.requestAnimationFrame(draw);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    if (reducedMotion.matches) {
      draw(0);
    } else {
      window.addEventListener('pointermove', movePointer, { passive: true });
      frame = window.requestAnimationFrame(draw);
    }

    return () => {
      observer.disconnect();
      window.removeEventListener('pointermove', movePointer);
      window.cancelAnimationFrame(frame);
    };
  }, [theme]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
