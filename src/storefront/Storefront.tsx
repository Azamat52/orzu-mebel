import { LatestProducts } from './LatestProducts';
import { hoursLabel, shopIsOpen } from '../lib/workHours';
import { Armchair, ArrowUpRight, ShieldCheck, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useReveal } from '../hooks/useReveal';
import { Brand } from '../ui/Brand';
import { Button } from '../ui/button';
import { Loader } from '../ui/Loader';
import { Navbar } from './Navbar';

import { useShop } from '../store/useShop';
import { Cart } from '../storefront/Cart';
import { Catalog } from '../storefront/Catalog';
import { MobileHome } from './MobileHome';
import { Hero } from '../storefront/Hero';
import { Tracking } from '../storefront/Tracking';
export function Storefront() {
  const { settings, error, loading, reload } = useShop();
  const reveal = useReveal();
  const [cartOpen, setCartOpen] = useState(false),
    [track, setTrack] = useState(false);
  const location = useLocation();
  useEffect(() => {
    document.title = 'OrZu Mebel — Uyga iliqlik olib keling';
  }, [location]);
  return (
    <div ref={reveal} className="storefront">
      <div className="announcement">
        Tabiiy ilhom. Zamonaviy qulaylik. <span>OrZu Mebel kolleksiyasi</span>
      </div>
      <Navbar openCart={() => setCartOpen(true)} openTracking={() => setTrack(true)} />
      {error ? (
        <div className="error site-container" role="alert">
          {error}{' '}
          <Button variant="ghost" onClick={reload}>
            Qayta urinish
          </Button>
        </div>
      ) : loading ? (
        <Loader />
      ) : (
        <>
          <MobileHome openTracking={() => setTrack(true)} />
          <Hero />
          <LatestProducts />
          <Catalog />
          <section data-reveal id="about" className="story site-container">
            <div className="story-photo">
              <img
                src="/images/interior.jpg"
                alt="Tabiiy ranglardagi shinam mehmonxona"
              />
              <span>
                ODDIY SHAKLLAR.
                <br />
                CHUQUR MA’NO.
              </span>
            </div>
            <div>
              <p className="eyebrow">ORZU FALSAFASI</p>
              <h2>
                Shunchaki mebel emas.
                <br />
                <em>Uyingizning bir qismi.</em>
              </h2>
              <p>
                Uy — o‘zingiz bo‘la oladigan joy. Biz kundalik hayotingizga qulaylik va
                iliqlik qo‘shadigan mebellarni bir joyga jamladik.
              </p>
              <a className="text-link" href="#catalog">
                O‘z uslubingizni toping <ArrowUpRight size={20} />
              </a>
            </div>
          </section>
          <section data-reveal className="benefits site-container">
            <div>
              <Truck />
              <h3>Yetkazib berish</h3>
              <p>Manzilingizga qulay yetkazish yoki o‘zingiz olib ketish.</p>
            </div>
            <div>
              <ShieldCheck />
              <h3>E’tibor har bir detalda</h3>
              <p>Material va o‘lchamlar har bir mahsulot sahifasida.</p>
            </div>
            <div>
              <Armchair />
              <h3>Sizga mos tanlov</h3>
              <p>Mehmonxonadan yotoqxonagacha bir butun uslub.</p>
            </div>
          </section>
        </>
      )}
      <footer>
        <div className="site-container footer-grid">
          <div>
            <Brand />
            <p>Orzularingizdagi uy shu yerdan boshlanadi.</p>
          </div>
          <div>
            <b>Biz bilan bog‘laning</b>
            <p>{settings?.phone}</p>
            <p>{settings?.address}</p>
            <p>{hoursLabel(settings)}</p>
          </div>
          <div>
            <b>OrZu Mebel</b>
            <p>
              <Link to="/admin">Boshqaruv paneli ↗</Link>
            </p>
            <p>To‘lov buyurtma tasdiqlangandan keyin kelishiladi.</p>
          </div>
        </div>
        <div className="site-container footer-bottom">
          © {new Date().getFullYear()} OrZu Mebel <span>Qulaylikni his qiling.</span>
        </div>
      </footer>
      {cartOpen && <Cart onClose={() => setCartOpen(false)} />}{' '}
      {track && <Tracking onClose={() => setTrack(false)} />}
    </div>
  );
}
