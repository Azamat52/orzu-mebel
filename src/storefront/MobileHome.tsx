import { ArrowRight, Package, Search, Tag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export function MobileHome({ openTracking }: { openTracking: () => void }) {
  const navigate = useNavigate();
  return (
    <section className="market-home site-container">
      <header>
        <p>OrZu Mebel kolleksiyasi</p>
        <h1>Uyingiz uchun mebel kashf eting</h1>
        <Link className="market-offers" to="/promotions">
          <Tag size={15} /> Aksiyalar <ArrowRight size={14} />
        </Link>
      </header>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const q = String(new FormData(event.currentTarget).get('q') || '').trim();
          navigate({
            pathname: '/',
            search: new URLSearchParams(q ? { q } : {}).toString(),
            hash: '#catalog',
          });
        }}
      >
        <button aria-label="Qidirish">
          <Search size={20} />
        </button>
        <input
          id="market-search"
          name="q"
          aria-label="Mahsulot qidirish"
          placeholder="Mebel yoki mahsulot qidirish"
        />
      </form>
      <div className="market-panel">
        <Package size={21} />
        <div>
          <h2>Buyurtmani kuzatish</h2>
          <p>Kod orqali buyurtma holatini ko‘ring.</p>
        </div>
        <button onClick={openTracking} aria-label="Buyurtmani kuzatish">
          <ArrowRight />
        </button>
      </div>
    </section>
  );
}
