import { ShopperBridge } from './storefront/ShopperBridge';
import { CustomerProvider } from './account/CustomerProvider';
import { useRealtime } from './hooks/useRealtime';
import { supabase } from './lib/supabase';
import { Toaster } from 'sonner';
import { useTheme } from './theme/ThemeProvider';
import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useShop } from './store/useShop';
import { EmptyState } from './ui/EmptyState';
import { Loader } from './ui/Loader';
const DetailRoute = lazy(() =>
  import('./storefront/DetailRoute').then((m) => ({ default: m.DetailRoute })),
);
const Storefront = lazy(() =>
  import('./storefront/Storefront').then((module) => ({ default: module.Storefront })),
);
const Admin = lazy(() =>
  import('./admin/Admin').then((module) => ({ default: module.Admin })),
);
const Promotions = lazy(() =>
  import('./storefront/Promotions').then((m) => ({ default: m.Promotions })),
);
const CustomerAuth = lazy(() =>
  import('./auth/CustomerAuth').then((m) => ({ default: m.CustomerAuth })),
);
const Account = lazy(() =>
  import('./account/Account').then((m) => ({ default: m.Account })),
);
export default function App() {
  const location = useLocation();
  const background = location.state?.backgroundLocation;
  const { reload } = useShop();
  const { theme } = useTheme();
  useRealtime(
    supabase,
    ['orzu_products', 'orzu_settings', 'orzu_categories', 'orzu_promotions'],
    reload,
  );
  useEffect(() => {
    void reload();
    const interval = setInterval(reload, 20000);
    window.addEventListener('online', reload);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', reload);
    };
  }, [reload]);
  return (
    <CustomerProvider>
      <ShopperBridge />
      <Suspense fallback={<Loader />}>
        <Routes location={background || location}>
          <Route path="/" element={<Storefront />} />
          <Route path="/account/*" element={<Account />} />
          <Route path="/auth" element={<CustomerAuth />} />
          <Route path="/productdetail/:id" element={<DetailRoute />} />
          <Route path="/promotiondetail/:id" element={<DetailRoute promotion />} />
          <Route path="/promotions" element={<Promotions />} />

          <Route path="/admin/*" element={<Admin />} />
          <Route
            path="*"
            element={
              <EmptyState title="Sahifa topilmadi">
                <Link className="btn" to="/">
                  Do‘konga qaytish
                </Link>
              </EmptyState>
            }
          />
        </Routes>
        {background && (
          <Routes>
            <Route path="/productdetail/:id" element={<DetailRoute />} />
            <Route path="/promotiondetail/:id" element={<DetailRoute promotion />} />
          </Routes>
        )}
      </Suspense>
      <Toaster
        theme={theme}
        richColors
        closeButton
        mobileOffset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
        position="bottom-right"
      />
    </CustomerProvider>
  );
}
