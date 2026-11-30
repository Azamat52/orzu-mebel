import { configureStore } from '@reduxjs/toolkit';
import shop from './shopSlice';
export const store = configureStore({ reducer: { shop } });
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
