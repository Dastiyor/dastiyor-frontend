import { useEffect, useState } from 'react';
import { api } from './api-client';
import { useAuth } from '@/contexts/AuthContext';

export const DEFAULT_CITY = 'Душанбе';

/** The signed-in person's city, else Dushanbe. null until known. */
export function useViewerCity(): string | null {
  const { user } = useAuth();
  const [city, setCity] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) { setCity(DEFAULT_CITY); return; }
    let stale = false;
    api.get<{ user: { city: string | null } }>('/api/profile')
      .then((res) => { if (!stale) setCity(res.user.city || DEFAULT_CITY); })
      .catch(() => { if (!stale) setCity(DEFAULT_CITY); });
    return () => { stale = true; };
  }, [user?.id]);

  return city;
}
