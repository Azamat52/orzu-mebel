import { createClient } from '@supabase/supabase-js';
import axios from 'axios';
import { publishableKey, supabaseUrl } from './supabase';
import type { ShopperState } from '../types';
// Guest tokens are separate from the admin session. No cart or personal data is stored locally.
const guest =
  supabaseUrl && publishableKey
    ? createClient(supabaseUrl, publishableKey, {
        auth: { storageKey: 'orzu-shop-session' },
      })
    : null;
let sessionPromise: Promise<string> | null = null;
export async function sessionToken() {
  if (!guest) throw new Error('Supabase sozlanmagan.');
  const { data, error } = await guest.auth.getSession();
  if (error) throw error;
  if (data.session) return data.session.access_token;
  if (!sessionPromise)
    sessionPromise = guest.auth
      .signInAnonymously()
      .then(({ data, error }) => {
        if (error || !data.session)
          throw new Error(
            'Savatni ulab bo‘lmadi. Supabase Anonymous Sign-Ins sozlamasini tekshiring.',
          );
        return data.session.access_token;
      })
      .finally(() => {
        sessionPromise = null;
      });
  return sessionPromise;
}
export const shopHttp = axios.create({
  baseURL: `${supabaseUrl}/rest/v1`,
  timeout: 15000,
});
shopHttp.interceptors.request.use(async (config) => {
  config.headers.set('apikey', publishableKey);
  if (!config.headers.has('Authorization'))
    config.headers.set('Authorization', `Bearer ${await sessionToken()}`);
  return config;
});
let queue: Promise<unknown> = Promise.resolve();
export function enqueueShopper<T>(action: () => Promise<T>): Promise<T> {
  const task = queue.then(action, action);
  queue = task.catch(() => {});
  return task;
}
export async function updateShopper(
  action = 'read',
  payload: unknown = {},
): Promise<ShopperState> {
  const token = await sessionToken();
  return enqueueShopper(async () => {
    const { data } = await shopHttp.post<ShopperState>(
      '/rpc/orzu_update_shopper',
      {
        p_action: action,
        p_payload: payload,
      },
      { headers: { Authorization: 'Bearer ' + token } },
    );
    return data;
  });
}

export function shopperClient() {
  if (!guest) throw new Error('Supabase sozlanmagan.');
  return guest;
}
