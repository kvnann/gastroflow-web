import { createContext, useContext } from 'react';

/**
 * False while the route guards have not yet run for the signed-in user. Until then they let
 * everything pass, so the app layout must not render pages.
 */
export const GuardsReadyContext = createContext(true);

export function useGuardsReady(): boolean {
  return useContext(GuardsReadyContext);
}
