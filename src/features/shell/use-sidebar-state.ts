import { useCallback, useState } from 'react';

const STORAGE_KEY = 'gf.sidebar.collapsed';

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Collapsed flag of the sidebar, persisted as the only UI preference kept in localStorage. */
export function useSidebarState(): { collapsed: boolean; toggle: () => void } {
  const [collapsed, setCollapsed] = useState(read);
  const toggle = useCallback(() => {
    setCollapsed((current) => {
      try {
        localStorage.setItem(STORAGE_KEY, String(!current));
      } catch {
        // Private mode or a full quota: the preference just does not persist.
      }
      return !current;
    });
  }, []);
  return { collapsed, toggle };
}
