import { shopperClient, sessionToken, shopHttp } from './shopper';
import { client } from './supabase';
export async function uploadReceipt(file: File) {
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
  };
  if (!extensions[file.type] || !file.size || file.size > 10 * 1024 * 1024)
    throw new Error('JPG, PNG, WebP yoki PDF tanlang (10 MB gacha).');
  await sessionToken();
  const {
    data: { session },
  } = await shopperClient().auth.getSession();
  if (!session) throw new Error('Hisobga kiring.');
  const path = session.user.id + '/' + crypto.randomUUID() + '.' + extensions[file.type];
  const { error } = await shopperClient()
    .storage.from('orzu-receipts')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}
export async function receiptUrl(path: string) {
  const { data, error } = await client()
    .storage.from('orzu-receipts')
    .createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}
export async function resubmitReceipt(id: string, path: string) {
  await shopHttp.post('/rpc/orzu_resubmit_receipt', { p_id: id, p_path: path });
}
