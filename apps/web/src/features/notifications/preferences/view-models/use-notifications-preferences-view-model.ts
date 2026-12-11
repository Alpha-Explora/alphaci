'use client';

import { useCallback, useEffect, useState } from 'react';

import { notificationsRepository } from '../../data/notifications-repository';
import { toUserError } from '../../model/notifications-rules';
import type {
  NotificationPreferences,
  NotificationsStatus,
} from '../../model/notifications-types';

export interface NotificationsPreferencesViewModel {
  preferences: NotificationPreferences | null;
  status: NotificationsStatus;
  isSaving: boolean;
  error: string | null;
  setInAppEnabled: (enabled: boolean) => Promise<void>;
}

export function useNotificationsPreferencesViewModel(): NotificationsPreferencesViewModel {
  const [preferences, setPreferences] =
    useState<NotificationPreferences | null>(null);
  const [status, setStatus] = useState<NotificationsStatus>('loading');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void notificationsRepository
      .getPreferences()
      .then((next) => {
        if (!alive) return;
        setPreferences(next);
        setStatus('ready');
        setError(null);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setStatus('error');
        setError(
          toUserError(e, 'Notification preferences are unavailable right now.'),
        );
      });
    return () => {
      alive = false;
    };
  }, []);

  const setInAppEnabled = useCallback(async (enabled: boolean) => {
    setIsSaving(true);
    setError(null);
    try {
      setPreferences(
        await notificationsRepository.updatePreferences({
          inAppEnabled: enabled,
        }),
      );
    } catch (e) {
      setError(toUserError(e, 'Notification preferences could not be saved.'));
    } finally {
      setIsSaving(false);
    }
  }, []);

  return { preferences, status, isSaving, error, setInAppEnabled };
}
