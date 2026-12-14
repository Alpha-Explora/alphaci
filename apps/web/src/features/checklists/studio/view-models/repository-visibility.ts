'use client';

import { createContext, useContext } from 'react';

export const ShowRepositoriesContext = createContext<boolean>(true);

export function useShowRepositories(): boolean {
  return useContext(ShowRepositoriesContext);
}
