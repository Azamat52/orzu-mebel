import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from '../ui/sheet';
import { ScrollProgress } from '../ui/ScrollProgress';
import {
  Armchair,
  Tag,
  FolderTree,
  ChartNoAxesCombined,
  Globe,
  Menu,
  LayoutDashboard,
  LogOut,
  Settings,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { cn } from '../lib/utils';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { Brand, BrandLogo } from '../ui/Brand';
import { Button } from '../ui/button';
const navigation = [
  { to: '/admin', label: 'Boshqaruv', short: 'Asosiy', icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Buyurtmalar', short: 'Buyurtma', icon: ShoppingBag },
  { to: '/admin/products', label: 'Mahsulotlar', short: 'Mahsulotlar', icon: Armchair },
  { to: '/admin/promotions', label: 'Aksiyalar', short: 'Aksiya', icon: Tag },
  { to: '/admin/categories', label: 'Kategoriyalar', short: 'Tur', icon: FolderTree },
  { to: '/admin/customers', label: 'Mijozlar', short: 'Mijozlar', icon: Users },
  {
    to: '/admin/statistics',
    label: 'Statistika',
    short: 'Hisobot',
    icon: ChartNoAxesCombined,
  },
  { to: '/admin/settings', label: 'Sozlamalar', short: 'Sozlash', icon: Settings },
];
export function AdminLayout({
  children,
  title,
  active,
  onLogout,
}: {
  children: ReactNode;
  title: string;
  active: number;
  onLogout: () => void;
}) {
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  const link = (mobile: boolean, items = navigation) =>
    items.map(({ to, label, short, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        onClick={() => setMore(false)}
        aria-label={label}
        end
        className={({ isActive }) =>
          cn(
            'relative flex items-center rounded-xl text-sm transition-colors',
            mobile ? 'min-w-0 flex-col gap-1 px-1 py-1.5 text-[11px]' : 'gap-3 px-4 py-3',
            isActive
              ? 'bg-primary/10 font-semibold text-primary'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )
        }
      >
        <span className="relative">
          <Icon className="size-5" />
          {to === '/admin/orders' && active > 0 && (
            <span className="absolute -right-2 -top-2 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] text-primary-foreground">
              {active > 99 ? '99+' : active}
            </span>
          )}
        </span>
        {mobile ? short : label}
      </NavLink>
    ));
  return (
    <div className="min-h-dvh bg-background md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card px-4 py-6 md:flex">
        <Brand admin />
        <p className="mb-3 mt-10 px-4 text-xs font-medium tracking-widest text-muted-foreground">
          ISH MAYDONI
        </p>
        <nav aria-label="Admin bo‘limlari" className="grid gap-1">
          {link(false)}
        </nav>
        <div className="mt-auto grid gap-3 border-t pt-5">
          <Button
            asChild
            variant="outline"
            className="min-h-11 justify-start border-primary/40 bg-primary/10 text-primary"
          >
            <Link to="/">
              <Globe />
              Do‘konni ochish
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-muted-foreground"
            onClick={onLogout}
          >
            <LogOut />
            Chiqish
          </Button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex min-h-14 items-center md:min-h-20 justify-between gap-3 border-b bg-card/90 px-4 backdrop-blur-xl md:px-8">
          <Button asChild variant="outline" className="h-9 gap-2 px-2 md:hidden">
            <Link to="/" aria-label="Do‘kon">
              <BrandLogo className="size-6" /> Do‘kon
            </Link>
          </Button>
          <div className="hidden md:block">
            <p className="text-sm text-muted-foreground">
              OrZu Mebel / <span className="text-foreground">{title}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher compact />
            <Button
              asChild
              size="icon"
              variant="ghost"
              className="hidden md:inline-flex"
              aria-label="Do‘konni ochish"
            >
              <Link to="/">
                <Globe />
              </Link>
            </Button>
            <Button size="icon" variant="ghost" aria-label="Chiqish" onClick={onLogout}>
              <LogOut />
            </Button>
          </div>
          <ScrollProgress />
        </header>
        <main className="mx-auto max-w-[1500px] p-4 pb-28 md:p-8">{children}</main>
      </div>
      <nav
        aria-label="Mobil admin bo‘limlari"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-card/95 px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:hidden"
      >
        {link(true, navigation.slice(0, 3))}
        <Sheet open={more} onOpenChange={setMore}>
          <SheetTrigger asChild>
            <button
              className={cn(
                'flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-[11px]',
                navigation.slice(3).some((item) => item.to === pathname) &&
                  'bg-primary/10 text-primary',
              )}
            >
              <Menu size={20} /> Bo‘limlar
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-card"
          >
            <SheetHeader>
              <SheetTitle>Boshqaruv bo‘limlari</SheetTitle>
              <SheetDescription className="sr-only">Bo‘limni tanlang</SheetDescription>
            </SheetHeader>
            <nav className="mt-4 grid gap-1">{link(false, navigation.slice(3))}</nav>
          </SheetContent>
        </Sheet>
      </nav>
    </div>
  );
}
