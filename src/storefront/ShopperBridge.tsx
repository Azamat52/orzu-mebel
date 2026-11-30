import { useDispatch } from 'react-redux';
import { clearShopper } from '../store/shopSlice';
import { useRealtime } from '../hooks/useRealtime';
import { shopperClient } from '../lib/shopper';
import { claimGuest } from '../lib/customerAuth';
import { reportError } from '../lib/feedback';
import { useEffect } from 'react';
import { useShop } from '../store/useShop';
export function ShopperBridge() {
  const { persist } = useShop();
  const dispatch = useDispatch();
  useEffect(() => {
    let id: string | null | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = shopperClient().auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id || null;
      if (id !== undefined && id !== next) {
        dispatch(clearShopper());
        clearTimeout(timer);
        timer = setTimeout(() => void persist(), 0);
      }
      id = next;
    });
    return () => {
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [dispatch, persist]);
  useRealtime(shopperClient(), ['orzu_shopper_state'], persist);
  useEffect(() => {
    void claimGuest()
      .then(() => persist())
      .catch(reportError);
    const refresh = () => {
      if (document.visibilityState === 'visible') void persist();
    };
    const timer = setInterval(refresh, 20000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [persist]);
  return null;
}
