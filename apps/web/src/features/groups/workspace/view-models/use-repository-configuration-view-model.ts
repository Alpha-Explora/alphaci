'use client';

import { useState } from 'react';

import { ApiError } from '@/shared/api/request';

import {
  deleteConfigurationEntry,
  getRepositoryConfiguration,
  putConfigurationSecret,
  putConfigurationVariable,
} from '../../data/hierarchy-api';
import type {
  ConfigurationType,
  RepositoryConfigurationResponse,
} from '../../data/hierarchy-contracts';
import { roleGateMessage } from '../../model/role-gate-rules';
import { useApiResource } from '../../view-models/use-hierarchy-resource';

export function useRepositoryConfigurationViewModel(repositoryId: string) {
  return useApiResource<RepositoryConfigurationResponse>(
    () => getRepositoryConfiguration(repositoryId),
    [repositoryId],
  );
}

export function useConfigWriteViewModel({
  repositoryId,
  configurationType,
  onWritten,
}: Readonly<{
  repositoryId: string;
  configurationType: ConfigurationType;
  onWritten: () => void;
}>) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName('');
    setValue('');
    setError(null);
  }

  async function submit() {
    const trimmedName = name.trim();
    if (!trimmedName || !value) {
      setError('Both a name and a value are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = { value, environmentScope: 'non_production' as const };
      const put =
        configurationType === 'secret'
          ? putConfigurationSecret
          : putConfigurationVariable;
      await put(repositoryId, trimmedName, payload);
      reset();
      setOpen(false);
      onWritten();
    } catch (cause) {
      setError(
        roleGateMessage(cause) ??
          (cause instanceof ApiError && cause.status === 403
            ? "You're not allowed to write configuration here."
            : `The ${configurationType} could not be saved. Please try again.`),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return {
    open,
    name,
    value,
    submitting,
    error,
    setName,
    setValue,
    submit,
    openForm: () => setOpen(true),
    cancel: () => {
      reset();
      setOpen(false);
    },
  };
}

export function useConfigDeleteViewModel({
  repositoryId,
  configurationType,
  onDeleted,
}: Readonly<{
  repositoryId: string;
  configurationType: ConfigurationType;
  onDeleted: () => void;
}>) {
  const [busyName, setBusyName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(name: string) {
    setBusyName(name);
    setError(null);
    try {
      await deleteConfigurationEntry(repositoryId, configurationType, name);
      onDeleted();
    } catch (cause) {
      setError(
        roleGateMessage(cause) ??
          `The ${configurationType} could not be deleted. Please try again.`,
      );
    } finally {
      setBusyName(null);
    }
  }

  return { busyName, error, remove };
}
