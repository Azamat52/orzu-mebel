import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import * as api from '../lib/api';
import { reportError } from '../lib/feedback';
import { updateShopper } from '../lib/shopper';
import type { Category, Product, Settings, ShopperState } from '../types';
export interface ShopState {
  products: Product[];
  categories: Category[];
  settings: Settings | null;
  cart: ShopperState['cart'];
  favorites: string[];
  checkout: ShopperState['checkout'];
  tracking_tokens: string[];
  request_id: string;
  shopperEpoch: number;
  shopperRequests: Record<string, number>;
  shopperReady: boolean;
  shopperPending: number;
  shopperError: string;
  loading: boolean;
  refreshing: boolean;
  error: string;
}
export const loadShop = createAsyncThunk(
  'shop/load',
  async (_, { rejectWithValue }) => {
    try {
      const [products, settings, categories] = await Promise.all([
        api.getProducts(),
        api.getSettings(),
        api.getCategories(),
      ]);
      return { products, settings, categories };
    } catch (error) {
      return rejectWithValue(reportError(error));
    }
  },
  {
    condition: (_, { getState }) => !(getState() as { shop: ShopState }).shop.refreshing,
  },
);
export const persistShopper = createAsyncThunk(
  'shop/persist',
  async (
    { action = 'read', payload = {} }: { action?: string; payload?: unknown },
    { rejectWithValue },
  ) => {
    try {
      return await updateShopper(action, payload);
    } catch (error) {
      return rejectWithValue(reportError(error));
    }
  },
);
const initialState: ShopState = {
  products: [],
  categories: [],
  settings: null,
  cart: [],
  favorites: [],
  checkout: {},
  tracking_tokens: [],
  request_id: '',
  shopperEpoch: 0,
  shopperRequests: {},
  shopperReady: false,
  shopperPending: 0,
  shopperError: '',
  loading: true,
  refreshing: false,
  error: '',
};
const slice = createSlice({
  name: 'shop',
  initialState,
  reducers: {
    clearShopper(state) {
      state.shopperEpoch++;
      state.cart = [];
      state.favorites = [];
      state.checkout = {};
      state.tracking_tokens = [];
      state.request_id = '';
      state.shopperReady = false;
      state.shopperError = '';
    },
  },
  extraReducers: (builder) =>
    builder
      .addCase(loadShop.pending, (state) => {
        state.refreshing = true;
      })
      .addCase(loadShop.fulfilled, (state, action) => {
        Object.assign(state, action.payload);
        state.loading = false;
        state.refreshing = false;
        state.error = '';
      })
      .addCase(loadShop.rejected, (state, action) => {
        state.loading = false;
        state.refreshing = false;
        state.error = String(action.payload || 'Xatolik yuz berdi.');
      })
      .addCase(persistShopper.pending, (state, action) => {
        state.shopperRequests[action.meta.requestId] = state.shopperEpoch;
        state.shopperPending++;
      })
      .addCase(persistShopper.fulfilled, (state, action) => {
        const epoch = state.shopperRequests[action.meta.requestId];
        delete state.shopperRequests[action.meta.requestId];
        if (epoch !== state.shopperEpoch) {
          state.shopperPending = Math.max(0, state.shopperPending - 1);
          return;
        }
        Object.assign(state, action.payload);
        state.shopperReady = true;
        state.shopperPending--;
        state.shopperError = '';
      })
      .addCase(persistShopper.rejected, (state, action) => {
        const epoch = state.shopperRequests[action.meta.requestId];
        delete state.shopperRequests[action.meta.requestId];
        state.shopperPending = Math.max(0, state.shopperPending - 1);
        if (epoch !== state.shopperEpoch) return;
        state.shopperError = String(action.payload || 'Saqlab bo‘lmadi.');
      }),
});
export const { clearShopper } = slice.actions;
export default slice.reducer;
