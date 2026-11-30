import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, content-type, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers });
}
async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
}
Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return reply(405, { message: 'POST talab qilinadi.' });
  try {
    // Bound the streamed body too; Content-Length alone can be missing or forged.
    const reader = request.body?.getReader();
    if (!reader) return reply(400, { message: 'Login va parolni kiriting.' });
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return reply(413, { message: 'So‘rov juda katta.' });
      }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
    let input: { username?: unknown; password?: unknown };
    try {
      input = JSON.parse(new TextDecoder().decode(body));
    } catch {
      return reply(400, { message: 'So‘rov noto‘g‘ri.' });
    }
    const username =
      typeof input?.username === 'string' ? input.username.trim().toLowerCase() : '';
    const password = typeof input?.password === 'string' ? input.password : '';
    if (!/^[a-z0-9_]{3,32}$/.test(username) || !password || password.length > 256)
      return reply(400, { message: 'Login yoki parol noto‘g‘ri.' });

    const url = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    if (!url || !serviceKey || !authKey)
      return reply(503, { message: 'Kirish xizmati sozlanmagan.' });
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    // Username counter still applies if an upstream allows a caller-controlled IP header.
    for (const [key, limit] of [
      [`ip:${ip}`, 50],
      [`user:${username}`, 10],
    ] as const) {
      const { data, error } = await admin.rpc('orzu_allow_login', {
        p_bucket: await digest(serviceKey + key),
        p_limit: limit,
      });
      if (error) return reply(503, { message: 'Kirish xizmatini sozlash kerak.' });
      if (!data)
        return reply(429, {
          message: 'Urinishlar ko‘p. 15 daqiqadan keyin qayta urinib ko‘ring.',
        });
    }
    const { data: mapping, error: mappingError } = await admin
      .from('orzu_admin_logins')
      .select('user_id')
      .eq('username', username)
      .maybeSingle();
    if (mappingError) return reply(503, { message: 'Kirish xizmatini sozlash kerak.' });
    const invalid = () => reply(401, { message: 'Login yoki parol noto‘g‘ri.' });
    if (!mapping) return invalid();
    const { data: account, error: accountError } = await admin.auth.admin.getUserById(
      mapping.user_id,
    );
    if (accountError || !account.user?.email) return invalid();
    const auth = createClient(url, authKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await auth.auth.signInWithPassword({
      email: account.user.email,
      password,
    });
    if (error || !data.session || data.user?.id !== mapping.user_id) return invalid();
    return reply(200, {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch {
    return reply(503, {
      message: 'Kirish xizmati vaqtincha ishlamayapti. Qayta urinib ko‘ring.',
    });
  }
});
