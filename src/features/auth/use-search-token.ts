import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

/**
 * Keeps an emailed single-use token in component state and removes it from the address bar,
 * so it does not stay in browser history or reach the server again as part of a Referer.
 */
export function useSearchToken(fromUrl: string | undefined): string | undefined {
  const [token, setToken] = useState(fromUrl);
  if (fromUrl !== undefined && fromUrl !== token) setToken(fromUrl);

  const navigate = useNavigate();
  useEffect(() => {
    if (fromUrl !== undefined) void navigate({ to: '.', search: {}, replace: true });
  }, [fromUrl, navigate]);

  return token;
}
