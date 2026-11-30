import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
const ids = ['latest', 'catalog', 'about'];
export function useSectionNavigation() {
  const location = useLocation(),
    navigate = useNavigate(),
    [active, setActive] = useState('');
  const locationRef = useRef(location),
    navigateRef = useRef(navigate),
    passive = useRef(''),
    locked = useRef<{ id: string; until: number } | null>(null);
  locationRef.current = location;
  navigateRef.current = navigate;
  const go = useCallback((id: string) => {
    locked.current = { id, until: Date.now() + 1600 };
    setActive(id);
    navigateRef.current(
      { pathname: '/', search: locationRef.current.search, hash: '#' + id },
      { preventScrollReset: true },
    );
    document.getElementById(id)?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }, []);
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id && passive.current !== location.hash) {
      locked.current = null;
      setActive('');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (!ids.includes(id) || passive.current === location.hash) {
      passive.current = '';
      return;
    }
    locked.current = { id, until: Date.now() + 1600 };
    setActive(id);
    const scroll = () => {
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: 'instant' });
        return true;
      }
      return false;
    };
    if (scroll()) return;
    const changes = new MutationObserver(() => {
      if (scroll()) changes.disconnect();
    });
    changes.observe(document.body, { childList: true, subtree: true });
    return () => changes.disconnect();
  }, [location.hash]);
  useEffect(() => {
    let frame = 0;
    let lockTimer: ReturnType<typeof setTimeout> | undefined;
    const seen = new Set<Element>();
    const update = () => {
      frame = 0;
      const elements = ids
        .map((id) => document.getElementById(id))
        .filter((e): e is HTMLElement => !!e && e.getClientRects().length > 0);
      const target = locked.current;
      if (target && Date.now() < target.until) {
        const top = document.getElementById(target.id)?.getBoundingClientRect().top;
        if (top === undefined || Math.abs(top - 112) > 45) {
          clearTimeout(lockTimer);
          lockTimer = setTimeout(schedule, Math.max(20, target.until - Date.now() + 20));
          return;
        }
        locked.current = null;
      }
      const current =
        scrollY < 100
          ? undefined
          : [...elements].reverse().find((el) => el.getBoundingClientRect().top <= 180);
      setActive(current?.id || '');
      const hash = current ? '#' + current.id : '';
      if (locationRef.current.hash !== hash) {
        passive.current = hash;
        navigateRef.current(
          { pathname: '/', search: locationRef.current.search, hash },
          { replace: true, preventScrollReset: true },
        );
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new IntersectionObserver(schedule, {
      rootMargin: '-80px 0px -50% 0px',
      threshold: [0, 0.1, 0.5, 1],
    });
    const register = () => {
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el && !seen.has(el)) {
          seen.add(el);
          observer.observe(el);
        }
      });
    };
    register();
    const mutations = new MutationObserver(register);
    mutations.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      clearTimeout(lockTimer);
      observer.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);
  return { active, go };
}
