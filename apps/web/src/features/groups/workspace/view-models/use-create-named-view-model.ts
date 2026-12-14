'use client';

import { useState } from 'react';

import { ApiError } from '@/shared/api/request';

import type {
  DeliveryProject,
  GroupSummary,
} from '../../data/hierarchy-contracts';
import { createDeliveryProject, createGroup } from '../../data/hierarchy-api';

export interface CreateNamedViewModel {
  name: string;
  description: string;
  submitting: boolean;
  error: string | null;
  canSubmit: boolean;
  setName: (value: string) => void;
  setDescription: (value: string) => void;
  submit: () => Promise<void>;
  close: () => void;
}

interface CreateNamedOptions<T> {
  create: (input: { name: string; description?: string }) => Promise<T>;
  nameRequired: string;
  failureMessage: (cause: unknown) => string;
  onCreated: (created: T) => void;
  onClose: () => void;
}

/** A name-and-optional-description create form: validation, submit, reset. */
function useCreateNamedViewModel<T>({
  create,
  nameRequired,
  failureMessage,
  onCreated,
  onClose,
}: CreateNamedOptions<T>): CreateNamedViewModel {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName('');
    setDescription('');
    setError(null);
  }

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(nameRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await create({
        name: trimmed,
        description: description.trim() || undefined,
      });
      onCreated(created);
      reset();
      onClose();
    } catch (cause) {
      setError(failureMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return {
    name,
    description,
    submitting,
    error,
    canSubmit: name.trim().length > 0,
    setName,
    setDescription,
    submit,
    close: () => {
      reset();
      onClose();
    },
  };
}

export function useCreateGroupViewModel(
  callbacks: Readonly<{
    onCreated: (group: GroupSummary) => void;
    onClose: () => void;
  }>,
): CreateNamedViewModel {
  return useCreateNamedViewModel({
    ...callbacks,
    create: createGroup,
    nameRequired: 'A workspace name is required.',
    failureMessage: (cause) =>
      cause instanceof ApiError && cause.status === 403
        ? "You're not allowed to create a workspace."
        : 'The workspace could not be created. Please try again.',
  });
}

export function useCreateDeliveryProjectViewModel(
  options: Readonly<{
    systemId: string;
    onCreated: (deliveryProject: DeliveryProject) => void;
    onClose: () => void;
  }>,
): CreateNamedViewModel {
  return useCreateNamedViewModel({
    onCreated: options.onCreated,
    onClose: options.onClose,
    create: (input) => createDeliveryProject(options.systemId, input),
    nameRequired: 'A delivery project name is required.',
    failureMessage: () =>
      'The delivery project could not be created. Please try again.',
  });
}
