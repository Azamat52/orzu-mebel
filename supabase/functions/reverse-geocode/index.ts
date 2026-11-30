import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization,apikey,content-type,x-client-info',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply(405, { message: 'POST required' });
  try {
    const url = Deno.env.get('SUPABASE_URL')!,
      key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const db = createClient(url, key, { auth: { persistSession: false } });
    const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
    if (!token) return reply(401, { message: 'Session required' });
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user) return reply(401, { message: 'Invalid session' });
    // Read a bounded body rather than trusting Content-Length.
    const reader = req.body?.getReader();
    if (!reader) return reply(400, { message: 'Coordinates required' });
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024) {
        await reader.cancel();
        return reply(413, { message: 'Too large' });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const { lat, lng } = JSON.parse(new TextDecoder().decode(bytes));
    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      return reply(400, { message: 'Invalid coordinates' });
    const cacheKey = 'place:' + lat.toFixed(4) + ',' + lng.toFixed(4);
    const { data: cached } = await db
      .from('orzu_geocode_cache')
      .select('label')
      .eq('id', cacheKey)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (cached) return reply(200, { label: cached.label });
    const { data: allowed, error: rateError } = await db.rpc('orzu_geocode_slot');
    if (rateError || !allowed)
      return reply(429, { message: 'Joy nomi xizmati band. Qayta urining.' });
    const endpoint = new URL(
      Deno.env.get('GEOCODE_URL') || 'https://nominatim.openstreetmap.org/reverse',
    );
    endpoint.search = new URLSearchParams({
      format: 'jsonv2',
      lat: String(lat),
      lon: String(lng),
      zoom: '18',
      'accept-language': 'uz,ru,en',
    }).toString();
    const response = await fetch(endpoint, {
      headers: { 'User-Agent': 'OrZuMebel/1.0 (' + url + ')' },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return reply(502, { message: 'Joy nomi topilmadi' });
    const result = await response.json();
    const address = result.address || {};
    const nearby =
      result.name ||
      address.amenity ||
      address.shop ||
      address.road ||
      address.neighbourhood;
    const city = address.city || address.town || address.village;
    const label = (
      [...new Set([nearby, city].filter(Boolean))].join(', ') ||
      String(result.display_name || '')
    ).slice(0, 500);
    if (!label) return reply(404, { message: 'Joy nomi topilmadi' });
    await db.from('orzu_geocode_cache').upsert({
      id: cacheKey,
      label,
      expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
    });
    return reply(200, { label });
  } catch {
    return reply(502, { message: 'Joy nomi xizmati vaqtincha ishlamayapti' });
  }
});
