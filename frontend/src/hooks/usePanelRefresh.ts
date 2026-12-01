import { createContext, useContext } from 'react';

export const PanelRefreshContext = createContext<() => void>(() => {});

/**
 * Returns a function that reads the panel's schema again. Call it after changing records, so the
 * sidebar's badges and the user's permissions show the result.
 */
export function usePanelRefresh(): () => void {
  return useContext(PanelRefreshContext);
}
