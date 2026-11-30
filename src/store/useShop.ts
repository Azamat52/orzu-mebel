import { useCallback } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { toast } from '../lib/feedback';
import type { Product } from '../types';
import type { RootState, AppDispatch } from './index';
import { loadShop, persistShopper } from './shopSlice';
export function useShop() {
  const state = useSelector((state: RootState) => state.shop),
    dispatch = useDispatch<AppDispatch>(),
    store = useStore<RootState>();
  const reload = useCallback(async () => {
    await dispatch(loadShop());
  }, [dispatch]);
  const persist = useCallback(
    async (action = 'read', payload: unknown = {}) => {
      const result = await dispatch(persistShopper({ action, payload }));
      return persistShopper.fulfilled.match(result);
    },
    [dispatch],
  );
  const add = useCallback(
    async (product: Product, delta = 1) => {
      const current =
        store.getState().shop.cart.find((row) => row.id === product.id)?.qty || 0;
      if (delta > 0 && current >= Math.min(product.stock, 20)) {
        toast.error(`Qoldiq yetarli emas. Mavjud: ${product.stock} dona`);
        return;
      }
      if (await persist('cart_delta', { id: product.id, delta }))
        toast.success(delta > 0 ? 'Mahsulot savatga qo‘shildi' : 'Savat yangilandi');
    },
    [persist, store],
  );
  const favorite = useCallback(
    async (id: string) => {
      if (await persist('favorite', { id })) toast.success('Sevimlilar yangilandi');
    },
    [persist],
  );
  return { ...state, reload, persist, add, favorite, notify: toast.success };
}
