import { BackLink } from '../ui/BackLink';
import { unlockOrderSound } from '../lib/orderSound';
import { Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import * as api from '../lib/api';
import { toast, reportError as message } from '../lib/feedback';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { Brand } from '../ui/Brand';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Loader } from '../ui/Loader';
import { AdminPanel } from './AdminPanel';
export function Admin() {
  const location = useLocation();
  const allowed =
    /^\/admin(?:\/(?:products|orders|customers|settings|categories|statistics|promotions))?$/;
  const requested = new URLSearchParams(location.search).get('next') || '/admin';
  const destination = allowed.test(requested.split('?')[0]) ? requested : '/admin';
  const [authorized, setAuthorized] = useState(false),
    [checking, setChecking] = useState(true),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .isAdmin()
      .then((value) => {
        if (active) setAuthorized(value);
      })
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    const sub = api.supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setAuthorized(false);
    });
    return () => {
      active = false;
      sub?.data.subscription.unsubscribe();
    };
  }, []);
  if (checking) return <Loader />;
  if (!authorized && location.pathname !== '/admin/login')
    return (
      <Navigate
        replace
        to={
          '/admin/login' +
          (allowed.test(location.pathname) && location.pathname !== '/admin'
            ? '?next=' + encodeURIComponent(location.pathname + location.search)
            : '')
        }
      />
    );
  if (authorized && location.pathname === '/admin/login')
    return <Navigate replace to={destination} />;
  if (authorized)
    return (
      <>
        <AdminPanel
          onLogout={async () => {
            setError('');
            try {
              await api.logout();
              toast.success('Hisobdan chiqildi');
              setAuthorized(false);
            } catch (e) {
              setError(message(e));
            }
          }}
        />
        {error && (
          <div role="alert" className="toast text-destructive">
            {error}
          </div>
        )}
      </>
    );
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-24">
      <div className="absolute right-5 top-5">
        <ThemeSwitcher compact />
      </div>
      <main className="page-enter w-full max-w-md rounded-3xl border bg-card p-7 shadow-xl sm:p-10">
        <div className="flex justify-center">
          <Brand admin />
        </div>
        <div className="mb-7 mt-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <LockKeyhole />
          </div>
          <h1 className="text-3xl">Xush kelibsiz.</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Boshqaruv paneliga login va parol bilan kiring.
          </p>
        </div>
        <form
          className="form"
          aria-busy={busy}
          onSubmit={async (e) => {
            e.preventDefault();
            void unlockOrderSound().catch(() => {});
            setBusy(true);
            setError('');
            const f = new FormData(e.currentTarget);
            try {
              await api.login(String(f.get('username')), String(f.get('password')));
              setAuthorized(true);
              toast.success('Xush kelibsiz');
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Login
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-10"
                name="username"
                placeholder="admin"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                minLength={3}
                maxLength={32}
                pattern="[a-zA-Z0-9_]{3,32}"
                disabled={busy}
              />
            </div>
          </label>
          <label>
            Parol
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Parolingizni kiriting"
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                required
                maxLength={256}
                className="pl-10 pr-12"
                disabled={busy}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0"
                aria-label={visible ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </Button>
            </div>
          </label>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Kirilmoqda…' : 'Kirish'}
          </Button>
          <BackLink className="w-full" />
        </form>
      </main>
    </div>
  );
}
