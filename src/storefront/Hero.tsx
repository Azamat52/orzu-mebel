import { Armchair, ArrowUpRight } from 'lucide-react';
import { Button } from '../ui/button';

export function Hero() {
  return (
    <section className="hero site-container">
      <div className="hero-copy">
        <p className="eyebrow">
          <span /> YANGI KOLLEKSIYA
        </p>
        <h1>
          Uyingizga
          <br />
          <em>iliqlik</em> olib
          <br />
          keling.
        </h1>
        <p>
          Tabiiy ranglar, nafis shakllar va har kuningiz
          <br className="desktop" /> uchun o‘ylangan qulaylik.
        </p>
        <Button asChild>
          <a href="#catalog">
            Kolleksiyani ko‘rish <ArrowUpRight size={19} />
          </a>
        </Button>
        <div className="hero-note">
          <span>ORZU / UY</span>
          <div />
          <small>Yashash uchun yaratilgan.</small>
        </div>
      </div>
      <div className="hero-visual">
        <img
          src="/images/hero.jpg"
          alt="OrZu Mebel uchun ilhom: yorug‘ mehmonxonadagi yumshoq divan"
        />
        <div className="hero-label">
          <span>YANGICHA HAYOT TARZI</span>
          <strong>Sokinlikdan ilhomlaning.</strong>
          <a href="#catalog" aria-label="Kolleksiyaga o‘tish">
            <ArrowUpRight />
          </a>
        </div>
        <div className="round-note">
          tabiiy ilhom
          <br />
          <Armchair size={24} />
          <br />
          OrZu Mebel
        </div>
      </div>
    </section>
  );
}
