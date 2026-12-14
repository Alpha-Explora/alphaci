'use client';

import { useCallback, useRef, useState } from 'react';

import { semanticCoverageRepository } from '../../data/semantic-coverage-repository';
import type { SemanticCoverage } from '../../model/semantic-coverage-types';

export type SemanticCoverageStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SemanticCoverageViewModel {
  status: SemanticCoverageStatus;
  coverage: SemanticCoverage | null;
  showCovered: boolean;
  setShowCovered: (show: boolean) => void;
  open: () => void;
  reload: () => Promise<void>;
}

export function useSemanticCoverageViewModel(
  deliveryProjectId: string,
): SemanticCoverageViewModel {
  const [status, setStatus] = useState<SemanticCoverageStatus>('idle');
  const [coverage, setCoverage] = useState<SemanticCoverage | null>(null);
  const [showCovered, setShowCovered] = useState(false);
  const loading = useRef(false);

  const reload = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setStatus('loading');
    try {
      setCoverage(
        await semanticCoverageRepository.forProject(deliveryProjectId),
      );
      setStatus('ready');
    } catch {
      setStatus('error');
    } finally {
      loading.current = false;
    }
  }, [deliveryProjectId]);

  return {
    status,
    coverage,
    showCovered,
    setShowCovered,
    open: () => {
      if (status === 'idle') void reload();
    },
    reload,
  };
}
