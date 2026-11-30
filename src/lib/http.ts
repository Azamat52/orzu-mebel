import axios from 'axios';
import { client, publishableKey, supabaseUrl } from './supabase';
export const http = axios.create({ baseURL: `${supabaseUrl}/rest/v1`, timeout: 15000 });
http.interceptors.request.use(async (config) => {
  const { data, error } = await client().auth.getSession();
  if (error) throw error;
  config.headers.set('apikey', publishableKey);
  if (data.session)
    config.headers.set('Authorization', `Bearer ${data.session.access_token}`);
  return config;
});
