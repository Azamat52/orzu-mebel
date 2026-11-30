import { createClient } from '@supabase/supabase-js';
export const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL;
export const publishableKey = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase =
  supabaseUrl && publishableKey
    ? createClient(supabaseUrl, publishableKey, { auth: { detectSessionInUrl: false } })
    : null;
export function client() {
  if (!supabase)
    throw new Error(
      'Supabase sozlanmagan. .env faylidagi URL va publishable key ni tekshiring.',
    );
  return supabase;
}
