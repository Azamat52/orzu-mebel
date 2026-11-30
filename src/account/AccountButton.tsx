import { Link } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { clearShopper } from '../store/shopSlice';
import { useShop } from '../store/useShop';
import { shopperClient } from '../lib/shopper';
import { reportError, toast } from '../lib/feedback';
import { LocateButton } from '../ui/LocateButton';
import { UserRound, Bell, Package, LogOut } from 'lucide-react';
import { useCustomer } from './CustomerProvider';
import { Button } from '../ui/button';
export function UnreadBadge({ count }: { count: number }) {
  return count > 0 ? (
    <span
      aria-label={`${count} ta o‘qilmagan bildirishnoma`}
      className="inline-flex min-w-5 items-center justify-center rounded-md bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white"
    >
      {count > 99 ? '99+' : count}
    </span>
  ) : null;
}
export function AccountButton() {
  const { user, unread } = useCustomer();
  const { checkout, persist, shopperPending } = useShop();
  const dispatch = useDispatch();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  if (!user)
    return (
      <Button asChild variant="outline" className="rounded-full">
        <Link to="/auth" aria-label="Hisobim">
          <UserRound />
          <span className="hidden sm:inline">Kirish</span>
        </Link>
      </Button>
    );
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'Hisobim';
  return (
    <div
      ref={root}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!root.current?.contains(document.activeElement)) setOpen(false);
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <Button
        ref={trigger}
        variant="ghost"
        className="relative rounded-full border px-2 sm:pr-4"
        aria-label="Hisobim"
        aria-expanded={open}
        aria-controls="profile-menu"
        onClick={() => setOpen(true)}
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
          <UserRound className="size-4" />
        </span>
        <span className="hidden max-w-24 truncate sm:block">{name}</span>
        <UnreadBadge count={unread} />
      </Button>
      {open && (
        <div
          id="profile-menu"
          aria-label="Hisob menyusi"
          className="absolute right-0 top-full z-50 w-[min(20rem,calc(100vw-2rem))] pt-3"
        >
          <div className="grid gap-2 rounded-2xl border bg-card p-4 shadow-xl">
            <p className="truncate font-semibold">{name}</p>
            <p className="mb-2 truncate text-xs text-muted-foreground">{user.email}</p>
            {[
              ['/account/profile', 'Profil', UserRound],
              ['/account/orders', 'Buyurtmalar', Package],
              ['/account/notifications', 'Bildirishnomalar', Bell],
            ].map(([href, label, Icon]) => {
              const ItemIcon = Icon as typeof UserRound;
              return (
                <Link
                  key={String(href)}
                  to={String(href)}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-muted"
                >
                  <ItemIcon className="size-4" />
                  {String(label)}
                  {href === '/account/notifications' && <UnreadBadge count={unread} />}
                </Link>
              );
            })}
            <div className="my-1 border-t pt-3">
              <LocateButton
                disabled={shopperPending > 0}
                onFound={(location, address) => {
                  void persist('checkout', {
                    ...checkout,
                    location,
                    address,
                    location_name: address,
                  });
                }}
              />
              {checkout.address && (
                <p className="mt-2 text-xs text-muted-foreground">{checkout.address}</p>
              )}
            </div>
            <Button
              variant="ghost"
              disabled={busy}
              className="justify-start text-destructive"
              onClick={async () => {
                setBusy(true);
                try {
                  const { error } = await shopperClient().auth.signOut();
                  if (error) throw error;
                  dispatch(clearShopper());
                  setOpen(false);
                  toast.success('Hisobdan chiqdingiz');
                } catch (e) {
                  reportError(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LogOut />
              Chiqish
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
