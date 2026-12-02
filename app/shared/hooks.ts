import { useCallback, useEffect, useState } from 'react';
import { sb } from '../../lib/supabase';

export function useNow() {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(t); }, []);
  return n;
}

export function useLive<T>(table: string, fetcher: () => Promise<T>, init: T) {
  const [v, setV] = useState<T>(init);
  const reload = useCallback(() => fetcher().then(setV), []); // eslint-disable-line
  useEffect(() => {
    reload();
    const ch = sb.channel('rt-' + table).on('postgres_changes', { event: '*', schema: 'public', table }, reload).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [table, reload]);
  return [v, reload] as const;
}
