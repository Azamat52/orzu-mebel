import { claimGuest } from '../lib/customerAuth';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { shopperClient, shopHttp } from '../lib/shopper';
import { useRealtime } from '../hooks/useRealtime';
import { reportError } from '../lib/feedback';
export interface CustomerNotification {
  id: string;
  kind: 'order' | 'product' | 'promotion';
  title: string;
  body: string;
  href: string;
  created_at: string;
  read_at: string | null;
}
export interface NotificationFeed {
  items: CustomerNotification[];
  unread: number;
  total: number;
}
export async function getNotifications(
  filter = 'all',
  page = 1,
): Promise<NotificationFeed> {
  return (
    await shopHttp.post('/rpc/orzu_notification_feed', { p_filter: filter, p_page: page })
  ).data;
}
const Context = createContext<{
  user: User | null;
  loading: boolean;
  unread: number;
  refresh: () => Promise<void>;
}>({ user: null, loading: true, unread: 0, refresh: async () => {} });
export const useCustomer = () => useContext(Context);
export function CustomerProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [unread, setUnread] = useState(0);
  const id = useRef<string | null>(null);
  const client = shopperClient();
  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const next = session?.user && !session.user.is_anonymous ? session.user : null;
      if (id.current !== next?.id) setUnread(0);
      id.current = next?.id || null;
      setUser(next);
      setLoading(false);
    });
    void client.auth
      .getSession()
      .then(({ error }) => {
        if (error && active) {
          reportError(error);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (active) {
          reportError(e);
          setLoading(false);
        }
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);
  const refresh = async () => {
    const current = id.current;
    if (!current) return;
    try {
      const feed = await getNotifications();
      if (current === id.current) setUnread(feed.unread);
    } catch (e) {
      reportError(e);
    }
  };
  useEffect(() => {
    if (!user) return;
    void claimGuest().then(refresh).catch(reportError);
    const timer = setInterval(() => void refresh(), 30000);
    const focus = () => void refresh();
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [user?.id]);
  useRealtime(client, ['orzu_notifications', 'orzu_notification_reads'], refresh);
  return (
    <Context.Provider value={{ user, loading, unread, refresh }}>
      {children}
    </Context.Provider>
  );
}
