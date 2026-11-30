import { shopperClient, shopHttp } from './shopper';
const claimKey = 'orzu-cart-claim-token';
export async function prepareGuestClaim() {
  const {
    data: { session },
  } = await shopperClient().auth.getSession();
  if (!session?.user.is_anonymous) return;
  const { data } = await shopHttp.post<string | null>('/rpc/orzu_prepare_claim');
  if (data) localStorage.setItem(claimKey, data);
}
let claiming: Promise<void> | null = null;
export function claimGuest() {
  if (claiming) return claiming;
  claiming = (async () => {
    const token = localStorage.getItem(claimKey);
    const {
      data: { session },
    } = await shopperClient().auth.getSession();
    if (!token || !session || session.user.is_anonymous) return;
    await shopHttp.post('/rpc/orzu_claim_guest', { p_token: token });
    localStorage.removeItem(claimKey);
  })().finally(() => {
    claiming = null;
  });
  return claiming;
}
