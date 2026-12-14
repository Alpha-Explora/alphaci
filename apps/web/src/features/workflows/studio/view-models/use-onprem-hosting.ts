'use client';

import { useEffect, useState } from 'react';

import { deploymentProvidersRepository } from '../data/deployment-providers-repository';
import {
  onpremHostingFrom,
  type OnpremHosting,
} from '../model/onprem-hosting-rules';

export function useOnpremHosting(options: {
  guest: boolean;
  open: boolean;
}): OnpremHosting {
  const active = options.open && !options.guest;
  const [hosting, setHosting] = useState<OnpremHosting | null>(null);
  const loaded = hosting !== null;

  useEffect(() => {
    if (!active || loaded) return;
    let current = true;
    deploymentProvidersRepository
      .list()
      .then((providers) => {
        if (current) setHosting(onpremHostingFrom(providers));
      })
      .catch(() => {
        if (current) setHosting({ status: 'hidden' });
      });
    return () => {
      current = false;
    };
  }, [active, loaded]);

  return hosting ?? { status: 'hidden' };
}
