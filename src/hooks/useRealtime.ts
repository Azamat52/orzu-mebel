import { useEffect, useRef } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
// RLS filters row changes for each session; polling remains as a reconnect fallback.
export function useRealtime(
  client: SupabaseClient | null,
  tables: string[],
  refresh: () => unknown,
) {
  const callback = useRef(refresh);
  callback.current = refresh;
  const key = tables.join(',');
  useEffect(() => {
    if (!client) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!stopped) void callback.current();
      }, 200);
    };
    const visible = () => {
      if (document.visibilityState === 'visible') update();
    };
    window.addEventListener('online', update);
    document.addEventListener('visibilitychange', visible);
    const channel = client.channel('orzu-' + crypto.randomUUID());
    key
      .split(',')
      .forEach((table) =>
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, update),
      );
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') update();
    });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      void client.realtime.setAuth(session?.access_token);
    });
    return () => {
      stopped = true;
      window.removeEventListener('online', update);
      document.removeEventListener('visibilitychange', visible);
      clearTimeout(timer);
      subscription.unsubscribe();
      void client.removeChannel(channel);
    };
  }, [client, key]);
}
