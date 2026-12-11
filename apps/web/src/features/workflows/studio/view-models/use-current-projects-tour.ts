'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import type { AuthSession } from '@/features/auth/session';
import { completeOnboarding } from '@/features/auth/session/data';

type TourModule = typeof import('../views/tours/current-projects-tour');

interface UseCurrentProjectsTourOptions {
  session: AuthSession | null | undefined;
  guest: boolean;
  isCurrentTabActive: boolean;
  onboardingCompleted?: boolean;
}

interface UseCurrentProjectsTourReturn {
  startTour: () => void;
  tourDone: boolean;
}

export function useCurrentProjectsTour({
  session,
  guest,
  isCurrentTabActive,
  onboardingCompleted,
}: UseCurrentProjectsTourOptions): UseCurrentProjectsTourReturn {
  const launchedRef = useRef(false);

  const moduleRef = useRef<TourModule | null>(null);

  const [tourDone, setTourDone] = useState(false);

  const driverRef = useRef<ReturnType<
    TourModule['createCurrentProjectsTour']
  > | null>(null);

  const searchParams = useSearchParams();
  const tourParamActive = searchParams.get('tour') === '2';
  const openingNewProject = searchParams.get('new') === 'project';

  const resolvedOnboardingCompleted =
    onboardingCompleted ?? session?.user?.onboardingCompleted ?? true;

  const markComplete = useCallback(() => {
    setTourDone(true);
    completeOnboarding().catch(() => {});
  }, []);

  const startTour = useCallback(async () => {
    if (typeof window === 'undefined') return;

    await import('driver.js/dist/driver.css');

    if (!moduleRef.current) {
      moduleRef.current = await import('../views/tours/current-projects-tour');
    }

    if (driverRef.current) {
      driverRef.current.destroy();
      driverRef.current = null;
    }

    const instance = moduleRef.current.createCurrentProjectsTour({
      onFinished: markComplete,
    });

    driverRef.current = instance;
    instance.drive();
  }, [markComplete]);

  const handleStartTour = useCallback(() => {
    void startTour();
  }, [startTour]);

  useEffect(() => {
    if (launchedRef.current) return;
    if (guest) return;
    if (!session) return;
    if (resolvedOnboardingCompleted) return;
    if (openingNewProject) return;
    if (!isCurrentTabActive) return;

    launchedRef.current = true;

    const rafId = requestAnimationFrame(() => {
      void startTour();
    });

    return () => cancelAnimationFrame(rafId);
  }, [
    guest,
    session,
    resolvedOnboardingCompleted,
    openingNewProject,
    isCurrentTabActive,
    startTour,
  ]);

  useEffect(() => {
    if (!tourParamActive) return;
    if (openingNewProject) return;
    if (!isCurrentTabActive) return;
    if (guest) return;
    if (!session) return;

    const rafId = requestAnimationFrame(() => {
      void startTour();
    });

    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourParamActive, isCurrentTabActive, openingNewProject]);

  useEffect(() => {
    return () => {
      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }
    };
  }, []);

  return { startTour: handleStartTour, tourDone };
}
