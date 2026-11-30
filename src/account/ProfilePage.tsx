import { LocateButton } from '../ui/LocateButton';
import { useShop } from '../store/useShop';
import { useEffect, useState } from 'react';
import { useCustomer } from './CustomerProvider';
import { shopHttp } from '../lib/shopper';
import { reportError, toast } from '../lib/feedback';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Loader } from '../ui/Loader';
export function ProfilePage() {
  const { checkout, persist, shopperPending } = useShop();
  const { user } = useCustomer();
  const [profile, setProfile] = useState({ name: '', phone: '', address: '' }),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    void shopHttp
      .get('/orzu_profiles', { params: { user_id: 'eq.' + user!.id } })
      .then(({ data }) => {
        if (active) setProfile(data[0] || { name: '', phone: '', address: '' });
      })
      .catch((e) => {
        if (active) setError(reportError(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user!.id]);
  if (loading) return <Loader />;
  return (
    <section>
      <h2 className="mb-5 text-xl font-semibold">Profil</h2>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await shopHttp.post(
              '/orzu_profiles',
              { ...profile, user_id: user!.id },
              {
                params: { on_conflict: 'user_id' },
                headers: { Prefer: 'resolution=merge-duplicates' },
              },
            );
            setError('');
            toast.success('Profil saqlandi');
          } catch (e) {
            setError(reportError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Email
          <Input value={user?.email || ''} readOnly />
        </label>
        <label>
          Ismingiz
          <Input
            value={profile.name}
            placeholder="Ism va familiyangiz"
            maxLength={100}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
          />
        </label>
        <label>
          Telefon
          <Input
            type="tel"
            placeholder="+998 90 123 45 67"
            value={profile.phone}
            maxLength={30}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
          />
        </label>
        <label>
          Manzil
          <Input
            placeholder="Shahar, ko‘cha va uy raqami"
            value={profile.address}
            maxLength={500}
            onChange={(e) => setProfile({ ...profile, address: e.target.value })}
          />
        </label>
        <LocateButton
          disabled={busy || shopperPending > 0}
          onFound={(location, address) => {
            setProfile((current) => ({ ...current, address }));
            void persist('checkout', {
              ...checkout,
              location,
              address,
              location_name: address,
            });
          }}
        />
        <Button disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Profilni saqlash'}</Button>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
