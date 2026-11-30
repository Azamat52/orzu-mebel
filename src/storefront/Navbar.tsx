import { useCustomer } from '../account/CustomerProvider';
import { ScrollProgress } from '../ui/ScrollProgress';
import { AccountButton } from '../account/AccountButton';
import { Link } from 'react-router-dom';
import {
  LayoutGrid,
  Menu,
  ShoppingCart,
  House,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Info,
  Tags,
  UserRound,
  LayoutDashboard,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useSectionNavigation } from '../hooks/useSectionNavigation';
import { useShop } from '../store/useShop';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { Brand } from '../ui/Brand';
import { Button } from '../ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '../ui/sheet';
const links = [
  ['latest', 'Yangiliklar'],
  ['catalog', 'Kolleksiya'],
  ['about', 'Biz haqimizda'],
];
export function Navbar({
  openCart,
  openTracking,
}: {
  openCart: () => void;
  openTracking: () => void;
}) {
  const { user } = useCustomer();
  const { cart } = useShop(),
    { active, go } = useSectionNavigation(),
    [menu, setMenu] = useState(false),
    [hover, setHover] = useState<string | null>(null),
    [pill, setPill] = useState({ left: 0, width: 0 });
  const nav = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const position = () => {
      const el = nav.current?.querySelector<HTMLElement>(
        `[data-section="${hover || active}"]`,
      );
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
      else setPill({ left: 0, width: 0 });
    };
    position();
    const resize = new ResizeObserver(position);
    if (nav.current) resize.observe(nav.current);
    return () => resize.disconnect();
  }, [active, hover]);
  const renderLinks = (mobile = false) =>
    links.map(([id, label]) => (
      <Button
        key={id}
        data-section={id}
        variant="ghost"
        aria-current={active === id ? 'location' : undefined}
        onMouseEnter={() => setHover(id)}
        onFocus={() => setHover(id)}
        onBlur={() => setHover(null)}
        onClick={() => {
          setMenu(false);
          go(id);
        }}
        className={`relative z-10 rounded-full hover:bg-transparent ${active === id ? 'text-primary font-semibold' : ''} ${mobile && active === id ? 'bg-primary/15' : ''}`}
      >
        {label}
      </Button>
    ));
  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-xl">
        <div className="site-container flex min-h-16 sm:min-h-20 items-center justify-between gap-3">
          <div className="min-w-0 [&_small]:hidden sm:[&_small]:block">
            <Brand />
          </div>
          <nav aria-label="Asosiy navigatsiya" className="hidden xl:block">
            <div
              ref={nav}
              onMouseLeave={() => setHover(null)}
              className="relative flex items-center gap-1"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 rounded-full border border-primary/20 bg-primary/15 transition-[transform,width] duration-300"
                style={{
                  width: pill.width,
                  opacity: pill.width ? 1 : 0,
                  transform: `translateX(${pill.left}px)`,
                }}
              />
              {renderLinks()}
              <Link
                className="rounded-full px-4 py-2 text-sm font-semibold transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-primary"
                to="/promotions"
              >
                Aksiyalar
              </Link>
              <Button variant="ghost" onClick={openTracking}>
                Kuzatish
              </Button>
            </div>
          </nav>
          <div className="flex items-center gap-2">
            <Button
              className="sm:hidden"
              variant="ghost"
              size="icon"
              aria-label="Qidiruvga o‘tish"
              onClick={() => document.getElementById('market-search')?.focus()}
            >
              <Search />
            </Button>
            <AccountButton />
            <div className="hidden sm:block">
              <ThemeSwitcher compact />
            </div>
            <Button
              variant="outline"
              size="icon"
              className="relative"
              aria-label="Savatni ochish"
              onClick={openCart}
            >
              <ShoppingCart />
              <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                {cart.reduce((n, row) => n + row.qty, 0)}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="xl:hidden"
              aria-label="Menyu"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </Button>
          </div>
        </div>
        <ScrollProgress />
      </header>
      <nav className="mobile-dock" aria-label="Do‘kon bo‘limlari">
        <button
          aria-current={!active ? 'location' : undefined}
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
        >
          <House /> Bosh sahifa
        </button>
        <button
          aria-current={active === 'catalog' ? 'location' : undefined}
          onClick={() => go('catalog')}
        >
          <Package /> Mahsulotlar
        </button>
        <button
          aria-current={active === 'about' ? 'location' : undefined}
          onClick={() => go('about')}
        >
          <Info /> Biz haqimizda
        </button>
        <button onClick={openTracking}>
          <ShoppingBag /> <span>Buyurtmani kuzatish</span>
        </button>
      </nav>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent
          side="left"
          className="shop-menu w-[min(22rem,92vw)] overflow-y-auto bg-card"
        >
          <SheetHeader>
            <SheetTitle>OrZu Mebel</SheetTitle>
            <SheetDescription>Do‘kon menyusi</SheetDescription>
          </SheetHeader>
          <nav aria-label="Do‘kon menyusi" className="my-5 grid gap-1">
            <Link
              to="/"
              onClick={() => {
                setMenu(false);
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
            >
              <House /> Bosh sahifa
            </Link>
            {links.map(([id, label], index) => {
              const Icon = [Sparkles, LayoutGrid, Info][index];
              return (
                <button
                  key={id}
                  aria-current={active === id ? 'location' : undefined}
                  onClick={() => {
                    setMenu(false);
                    go(id);
                  }}
                >
                  <Icon />
                  {label}
                </button>
              );
            })}
            <Link to="/promotions">
              <Tags /> Aksiyalar
            </Link>
            <button
              onClick={() => {
                setMenu(false);
                openTracking();
              }}
            >
              <ShoppingBag /> Buyurtmani kuzatish
            </button>
            <Link to={user ? '/account/profile' : '/auth'}>
              <UserRound /> Hisobim
            </Link>
            <Link to="/admin">
              <LayoutDashboard /> Boshqaruv paneli
            </Link>
          </nav>
          <ThemeSwitcher />
        </SheetContent>
      </Sheet>
    </>
  );
}
