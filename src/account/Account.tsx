import { BackLink } from '../ui/BackLink';
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Bell, LogOut, Package, UserRound } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { useState } from 'react';
import { clearShopper } from '../store/shopSlice';
import { shopperClient } from '../lib/shopper';
import { reportError, toast } from '../lib/feedback';
import { useCustomer } from './CustomerProvider';
import { UnreadBadge } from './AccountButton';
import { ProfilePage } from './ProfilePage';
import { OrdersPage } from './OrdersPage';
import { NotificationsPage } from './NotificationsPage';
import { Brand } from '../ui/Brand';
import { Button } from '../ui/button';
import { Loader } from '../ui/Loader';
import { EmptyState } from '../ui/EmptyState';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
export function Account() {
  const { user, loading, unread } = useCustomer(),
    location = useLocation(),
    navigate = useNavigate(),
    dispatch = useDispatch();
  const [busy, setBusy] = useState(false);
  if (loading) return <Loader />;
  if (!user)
    return (
      <Navigate
        replace
        to={
          '/auth?tab=login&next=' +
          encodeURIComponent(location.pathname + location.search)
        }
      />
    );
  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Brand />
          <ThemeSwitcher />
        </header>
        <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">Hisobim</h1>
              <p className="mt-1 break-all text-sm text-muted-foreground">{user.email}</p>
            </div>
            <Button
              variant="outline"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const { error } = await shopperClient().auth.signOut();
                  if (error) throw error;
                  dispatch(clearShopper());
                  navigate('/auth?tab=login', { replace: true });
                  toast.success('Hisobdan chiqdingiz');
                } catch (e) {
                  reportError(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LogOut />
              <span className="hidden sm:inline">Chiqish</span>
            </Button>
          </div>
          <nav
            aria-label="Hisob bo‘limlari"
            className="mb-8 grid grid-cols-3 gap-2 rounded-xl bg-muted p-1"
          >
            {[
              { path: 'profile', title: 'Profil', icon: UserRound },
              { path: 'orders', title: 'Buyurtmalar', icon: Package },
              { path: 'notifications', title: 'Xabarlar', icon: Bell },
            ].map(({ path, title, icon: Icon }) => (
              <NavLink
                key={path}
                to={'/account/' + path}
                className={({ isActive }) =>
                  'flex flex-wrap items-center justify-center gap-2 rounded-lg px-2 py-3 text-sm transition-colors ' +
                  (isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-background')
                }
              >
                <Icon className="size-4" />
                {title}
                {path === 'notifications' && <UnreadBadge count={unread} />}
              </NavLink>
            ))}
          </nav>
          <Routes>
            <Route index element={<Navigate to="profile" replace />} />
            <Route path="profile" element={<ProfilePage key={user.id} />} />
            <Route path="orders" element={<OrdersPage key={user.id} />} />
            <Route path="notifications" element={<NotificationsPage key={user.id} />} />
            <Route
              path="*"
              element={
                <EmptyState title="Sahifa topilmadi">
                  <Link to="/account/profile">Profilga qaytish</Link>
                </EmptyState>
              }
            />
          </Routes>
        </section>
        <BackLink className="mt-6" />
      </div>
    </main>
  );
}
