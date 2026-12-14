import type { Locale } from '@kvnann/gastroflow-i18n';
import { createContext, useContext } from 'react';

/** What every cell and chip of the plan grid needs; the value stays the same across data refetches. */
export interface GridEnv {
  timeZone: string;
  locale: Locale;
  openShift: (shiftId: string) => void;
  createShift: (memberId: string | null, date: string) => void;
}

export const GridEnvContext = createContext<GridEnv | null>(null);

export function useGridEnv(): GridEnv {
  const env = useContext(GridEnvContext);
  if (!env) throw new Error('GridEnvContext is missing');
  return env;
}
