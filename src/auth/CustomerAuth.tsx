import { BackLink } from '../ui/BackLink';
import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { LockKeyhole, Mail } from 'lucide-react';
import { useCustomer } from '../account/CustomerProvider';
import { GoogleIcon } from '../ui/GoogleIcon';
import { shopperClient } from '../lib/shopper';
import { prepareGuestClaim, claimGuest } from '../lib/customerAuth';
import { reportError, toast } from '../lib/feedback';
import { Brand } from '../ui/Brand';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { Loader } from '../ui/Loader';
export function CustomerAuth() {
  const [params, setParams] = useSearchParams(),
    tab = params.get('tab') === 'login' ? 'login' : 'register';
  const { user, loading } = useCustomer();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const customer = shopperClient();
  const signedIn = !!user;
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(reportError(e));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Loader />;
  if (signedIn) return <Navigate to="/" replace />;
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto mb-6 flex max-w-3xl justify-end">
        <ThemeSwitcher />
      </div>
      <section
        className={
          'mx-auto rounded-3xl border bg-card p-6 shadow-sm sm:p-10 ' +
          (signedIn ? 'max-w-3xl' : 'max-w-md')
        }
      >
        <div className="mb-8 flex justify-center">
          <Brand />
        </div>
        <>
          <div
            role="tablist"
            aria-label="Hisobga kirish"
            className="mb-8 grid grid-cols-2 rounded-xl bg-muted p-1"
          >
            {(['login', 'register'] as const).map((value) => (
              <button
                role="tab"
                aria-selected={tab === value}
                aria-controls="auth-panel"
                id={'tab-' + value}
                key={value}
                onClick={() =>
                  setParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.set('tab', value);
                    return next;
                  })
                }
                className={
                  'rounded-lg p-3 transition-colors ' +
                  (tab === value
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground')
                }
              >
                {value === 'login' ? 'Kirish' : 'Ro‘yxatdan o‘tish'}
              </button>
            ))}
          </div>
          <div role="tabpanel" id="auth-panel" aria-labelledby={'tab-' + tab}>
            <h1 className="mb-6 text-center text-2xl font-semibold">
              {tab === 'login' ? 'Xush kelibsiz.' : 'Hisob yarating.'}
            </h1>
            <Button
              className="mb-5 min-h-12 h-auto w-full whitespace-normal border-2 bg-white py-3 text-sm sm:text-base font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await prepareGuestClaim();
                  const { error } = await customer.auth.signInWithOAuth({
                    provider: 'google',
                    options: { redirectTo: location.origin + '/auth' },
                  });
                  if (error) throw error;
                })
              }
            >
              <GoogleIcon /> Google bilan{' '}
              {tab === 'login' ? 'kirish' : 'ro‘yxatdan o‘tish'}
            </Button>
            <div className="mb-5 text-center text-sm text-muted-foreground">
              yoki email bilan
            </div>
            <form
              className="grid gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  await prepareGuestClaim();
                  const email = String(f.get('email')),
                    password = String(f.get('password'));
                  const result =
                    tab === 'login'
                      ? await customer.auth.signInWithPassword({ email, password })
                      : await customer.auth.signUp({
                          email,
                          password,
                          options: { emailRedirectTo: location.origin + '/auth' },
                        });
                  if (result.error) throw result.error;
                  if (result.data.session) {
                    await claimGuest();
                    toast.success('Hisobga kirdingiz');
                  } else
                    toast.success(
                      'Emailingizga yuborilgan tasdiqlash havolasini oching.',
                    );
                });
              }}
            >
              <label className="grid gap-2">
                Email
                <div className="relative">
                  <Mail className="absolute left-3 top-3 size-4 text-muted-foreground" />
                  <Input
                    className="pl-10"
                    type="email"
                    name="email"
                    placeholder="siz@example.com"
                    autoComplete="email"
                    required
                    maxLength={254}
                  />
                </div>
              </label>
              <label className="grid gap-2">
                Parol
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
                  <Input
                    className="pl-10"
                    type="password"
                    name="password"
                    placeholder={
                      tab === 'register'
                        ? 'Kamida 8 belgili parol'
                        : 'Parolingizni kiriting'
                    }
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={tab === 'register' ? 8 : 1}
                  />
                </div>
              </label>
              <Button disabled={busy}>
                {busy ? 'Kutilmoqda…' : tab === 'login' ? 'Kirish' : 'Ro‘yxatdan o‘tish'}
              </Button>
            </form>
          </div>
        </>
        {error && (
          <p className="error mt-5" role="alert">
            {error}
          </p>
        )}
        <BackLink className="mt-8 w-full" />
      </section>
    </main>
  );
}
