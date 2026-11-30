import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import { toast, reportError as message } from '../lib/feedback';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Loader } from '../ui/Loader';

export function AccountSettings() {
  const [username, setUsername] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .getAdminLogin()
      .then((value) => {
        if (active) setUsername(value);
      })
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(form: HTMLFormElement, kind: 'username' | 'password') {
    const data = new FormData(form);
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      if (kind === 'username')
        setUsername(
          await api.changeAdminLogin(
            String(data.get('username')),
            String(data.get('currentPassword')),
          ),
        );
      else {
        if (data.get('password') !== data.get('confirm'))
          throw new Error('Yangi parollar mos kelmadi.');
        await api.changeAdminPassword(
          String(data.get('currentPassword')),
          String(data.get('password')),
        );
      }
      form.reset();
      toast.success('Hisob sozlamalari yangilandi');
      setSuccess(kind === 'username' ? 'Login nomi yangilandi.' : 'Parol yangilandi.');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel settings-panel">
      <h2>Hisob va xavfsizlik</h2>
      <p className="mb-6 text-sm text-muted-foreground">
        Login yoki parolni almashtirish uchun joriy parolingizni tasdiqlang.
      </p>
      {loading ? (
        <Loader />
      ) : (
        <>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="mb-5 rounded-xl bg-primary/10 p-4 text-sm text-primary"
            >
              {success}
            </p>
          )}
          {!username ? (
            <p className="text-sm text-muted-foreground">
              Login nomi hali biriktirilmagan. Supabase sozlash ko‘rsatmasidagi SQL orqali
              login yarating.
            </p>
          ) : (
            <div className="grid gap-8">
              <form
                className="form"
                aria-busy={busy}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(e.currentTarget, 'username');
                }}
              >
                <h3>Login nomi</h3>
                <label>
                  Login
                  <Input
                    name="username"
                    defaultValue={username}
                    key={username}
                    required
                    minLength={3}
                    maxLength={32}
                    pattern="[a-zA-Z0-9_]{3,32}"
                    autoCapitalize="none"
                    autoComplete="username"
                    disabled={busy}
                  />
                </label>
                <small>
                  3–32 ta lotin harfi, raqam yoki pastki chiziq. Katta harflar kichik
                  harfga aylanadi.
                </small>
                <label>
                  Joriy parol
                  <Input
                    type="password"
                    name="currentPassword"
                    autoComplete="current-password"
                    required
                    maxLength={256}
                    disabled={busy}
                  />
                </label>
                <Button type="submit" disabled={busy}>
                  Loginni yangilash
                </Button>
              </form>
              <form
                className="form border-t pt-7"
                aria-busy={busy}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(e.currentTarget, 'password');
                }}
              >
                <h3>Parolni o‘zgartirish</h3>
                <input
                  type="hidden"
                  name="username"
                  value={username}
                  autoComplete="username"
                />
                <label>
                  Joriy parol
                  <Input
                    type="password"
                    name="currentPassword"
                    autoComplete="current-password"
                    required
                    maxLength={256}
                    disabled={busy}
                  />
                </label>
                <label>
                  Yangi parol
                  <Input
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={256}
                    disabled={busy}
                  />
                </label>
                <label>
                  Yangi parolni takrorlang
                  <Input
                    type="password"
                    name="confirm"
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={256}
                    disabled={busy}
                  />
                </label>
                <small>Kamida 12 belgi ishlating.</small>
                <Button type="submit" disabled={busy}>
                  Parolni yangilash
                </Button>
              </form>
            </div>
          )}
        </>
      )}
    </section>
  );
}
