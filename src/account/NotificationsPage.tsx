import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getNotifications, useCustomer, type NotificationFeed } from './CustomerProvider';
import { shopHttp, shopperClient } from '../lib/shopper';
import { useQueryFilters } from '../hooks/useQueryFilters';
import { useRealtime } from '../hooks/useRealtime';
import { reportError } from '../lib/feedback';
import { Button } from '../ui/button';
import { Loader } from '../ui/Loader';
import { EmptyState } from '../ui/EmptyState';
import { RefreshButton } from '../ui/RefreshButton';
export function NotificationsPage() {
  const { params, set } = useQueryFilters(),
    filter = params.get('filter') === 'unread' ? 'unread' : 'all',
    page = Math.min(100000, Math.max(1, parseInt(params.get('page') || '1', 10) || 1));
  const { refresh, user } = useCustomer(),
    navigate = useNavigate();
  const [feed, setFeed] = useState<NotificationFeed>({ items: [], unread: 0, total: 0 }),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setFeed(await getNotifications(filter, page));
      setError('');
    } catch (e) {
      setError(reportError(e));
    } finally {
      setLoading(false);
    }
  }, [filter, page, user!.id]);
  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);
  useRealtime(shopperClient(), ['orzu_notifications', 'orzu_notification_reads'], reload);
  async function mark(id: string | null) {
    setBusy(true);
    try {
      await shopHttp.post('/rpc/orzu_mark_notifications', { p_id: id });
      await Promise.all([reload(), refresh()]);
    } catch (e) {
      setError(reportError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Bildirishnomalar</h2>
        <RefreshButton busy={loading} onClick={() => void reload()} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={filter === 'all' ? 'default' : 'outline'}
          onClick={() => set({ filter: null, page: null })}
        >
          Barchasi
        </Button>
        <Button
          variant={filter === 'unread' ? 'default' : 'outline'}
          onClick={() => set({ filter: 'unread', page: null })}
        >
          O‘qilmagan ({feed.unread})
        </Button>
        <Button
          variant="ghost"
          disabled={busy || !feed.unread}
          onClick={() => void mark(null)}
        >
          <CheckCheck />
          Barchasini o‘qilgan qilish
        </Button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading ? (
        <Loader />
      ) : !feed.items.length ? (
        <EmptyState icon={Bell} title="Bildirishnomalar yo‘q">
          Yangi mahsulot, aksiya va buyurtma holatlari shu yerda chiqadi.
        </EmptyState>
      ) : (
        <div className="grid max-h-[65dvh] gap-3 overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere]">
          {feed.items.map((n) => (
            <article
              key={n.id}
              className={
                'rounded-xl border p-4 transition-colors ' +
                (!n.read_at ? 'border-primary/30 bg-primary/5' : 'bg-card')
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">
                    {!n.read_at && (
                      <span
                        aria-label="O‘qilmagan"
                        className="mr-2 inline-block size-2 rounded-full bg-red-600"
                      />
                    )}
                    {n.title}
                  </h3>
                  <p className="my-2 text-sm text-muted-foreground">{n.body}</p>
                  <time className="text-xs text-muted-foreground">
                    {new Date(n.created_at).toLocaleString('uz-UZ')}
                  </time>
                </div>
                <Bell className="size-4 shrink-0 text-primary" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    await mark(n.id);
                    if (
                      /^\/(?:account\/orders|promotions|#catalog)(?:[?#].*)?$/.test(
                        n.href,
                      )
                    )
                      navigate(n.href);
                  }}
                >
                  Ko‘rish
                </Button>
                {!n.read_at && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void mark(n.id)}
                  >
                    O‘qilgan deb belgilash
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {feed.total > 20 && (
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => set({ page: String(page - 1) })}
          >
            Oldingi
          </Button>
          <span>
            {page} / {Math.ceil(feed.total / 20)}
          </span>
          <Button
            variant="outline"
            disabled={page * 20 >= feed.total}
            onClick={() => set({ page: String(page + 1) })}
          >
            Keyingi
          </Button>
        </div>
      )}
    </section>
  );
}
