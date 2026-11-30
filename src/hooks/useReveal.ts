import { useEffect, useRef } from 'react';
// Adapted from the reference project's viewport observer; new catalog rows register too.
export function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (!element || !('IntersectionObserver' in window)) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const seen = new WeakSet<Element>();
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove('reveal-pending');
            entry.target.classList.add('reveal-visible');
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.05, rootMargin: '0px 0px -12px 0px' },
    );
    const register = () =>
      element.querySelectorAll<HTMLElement>('[data-reveal]').forEach((node, index) => {
        if (seen.has(node)) return;
        seen.add(node);
        if (media.matches) return;
        node.style.setProperty('--reveal-delay', `${(index % 6) * 45}ms`);
        node.classList.add('reveal-pending');
        observer.observe(node);
      });
    const motionChanged = () => {
      if (media.matches)
        element
          .querySelectorAll('.reveal-pending')
          .forEach((node) => node.classList.remove('reveal-pending'));
    };
    register();
    const mutations = new MutationObserver(register);
    mutations.observe(element, { childList: true, subtree: true });
    media.addEventListener('change', motionChanged);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      media.removeEventListener('change', motionChanged);
    };
  }, []);
  return root;
}
