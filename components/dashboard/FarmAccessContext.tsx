'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { getFarmCapabilities, type FarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import type { FarmRole } from '@/lib/domain/farms/farm.types';

const fallbackCapabilities = getFarmCapabilities('viewer');
const FarmAccessContext = createContext<FarmCapabilities>(fallbackCapabilities);

export function FarmAccessProvider({ role, children }: { role: FarmRole; children: ReactNode }) {
  return (
    <FarmAccessContext.Provider value={getFarmCapabilities(role)}>
      {children}
    </FarmAccessContext.Provider>
  );
}

export function useFarmAccess() {
  return useContext(FarmAccessContext);
}
