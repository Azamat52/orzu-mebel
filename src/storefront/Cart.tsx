
import { customerOrderNumber } from '../lib/orderNumber';
import { ReceiptUpload } from '../ui/ReceiptUpload';
import { Check, MapPin, ShoppingCart, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as api from '../lib/api';
import { reportError, toast } from '../lib/feedback';
import { money, resolveCart } from '../lib/rules';
import { hoursLabel, shopIsOpen } from '../lib/workHours';
import { useShop } from '../store/useShop';
import type { Checkout, Order } from '../types';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/input';
import { Loader } from '../ui/Loader';
import { LocateButton } from '../ui/LocateButton';
import { Modal } from '../ui/Modal';
import { ProductImage } from '../ui/ProductImage';
import { Textarea } from '../ui/textarea';
import { ProductCartControl } from './ProductCartControl';
import { useCustomer } from '../account/CustomerProvider';
import { shopHttp } from '../lib/shopper';

export function Cart({ onClose }: { onClose: () => void }) {
  const {
    cart,
    products,
    settings,
    reload,
    checkout,
    persist,
    shopperReady,
    shopperPending,
    shopperError,
    request_id,
  } = useShop();

  const { user } = useCustomer();

  const [draft, setDraft] = useState<Checkout>({
    customer: '',
    phone: '',
    address: '',
    note: '',
    delivery: 'delivery',
    ...checkout,
  });

  const hydrated = useRef(shopperReady),
    requestId = useRef(request_id);

  const [uploading, setUploading] = useState(false);

  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState<Order | null>(null),
    [now, setNow] = useState(new Date());

  useEffect(() => {
    if (!hydrated.current && shopperReady) {
      setDraft({
        customer: '',
        phone: '',
        address: '',
        note: '',
        delivery: 'delivery',
        ...checkout,
      });

      hydrated.current = true;
    }

    if (!requestId.current && request_id) {
      requestId.current = request_id;
    }
  }, [shopperReady, checkout, request_id]);

  // Profil ma'lumotlarini avtomatik yuklash
  const hasItems = cart.length > 0;

  useEffect(() => {
    if (!user?.id || !shopperReady || !hasItems) return;

    let active = true;

    void shopHttp
      .get('/orzu_profiles', {
        params: {
          user_id: 'eq.' + user.id,
          select: 'name,phone',
        },
      })
      .then(({ data }) => {
        if (!active || !data?.[0]) return;

        const profile = data[0];

        setDraft((prev) => ({
          ...prev,
          customer: profile.name?.trim() || prev.customer,
          phone: profile.phone?.trim() || prev.phone,
        }));
      })
      .catch((error) => {
        if (active) {
          console.error(
            'Profilni yuklashda xatolik:',
            error
          );
        }
      });

    return () => {
      active = false;
    };
  }, [user?.id, shopperReady, hasItems]);

  useEffect(() => {
    const timer = setInterval(
      () => setNow(new Date()),
      30000
    );

    return () => clearInterval(timer);
  }, []);

  const rows = resolveCart(cart, products),
    subtotal = rows.reduce(
      (n, r) => n + r.product.price * r.qty,
      0
    ),
    fee =
      draft.delivery === 'pickup'
        ? 0
        : settings?.delivery_fee || 0;

  const invalid =
      rows.length !== cart.length ||
      rows.some(
        (r) =>
          r.qty > r.product.stock ||
          r.product.availability === 'upcoming'
      ),
    open = shopIsOpen(settings, now);

  function field(name: keyof Checkout, value: string) {
    setDraft((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  return (
    <Modal
      title={
        done
          ? 'Buyurtma qabul qilindi'
          : 'Sizning savatingiz'
      }
      onClose={onClose}
    >
      {done ? (
        <div className="success">
          <div className="success-icon">
            <Check />
          </div>

          <h2>Rahmat, {done.customer}!</h2>

          <p>
            Buyurtmani tasdiqlash uchun siz bilan
            bog‘lanamiz.
          </p>

          <b>{customerOrderNumber(done)}</b>

          <p>{money(done.total)}</p>

          <label>
            Kuzatish kodi
            <Input
              readOnly
              value={done.tracking_token}
            />
          </label>

          <small>
            Kod shu mehmon sessiyasining kuzatish
            tarixiga saqlandi.
          </small>

          <Button onClick={onClose}>
            Xaridni davom ettirish
          </Button>
        </div>
      ) : !shopperReady ? (
        <>
          <Loader />

          {shopperError && (
            <div className="error">
              {shopperError}

              <Button
                onClick={() => void persist()}
              >
                Qayta urinish
              </Button>
            </div>
          )}
        </>
      ) : !cart.length ? (
        <EmptyState
          icon={ShoppingCart}
          title="Savat hozircha bo‘sh"
        >
          <Button onClick={onClose}>
            Kolleksiyaga qaytish
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="cart-items">
            {rows.map((row) => (
              <div
                className="cart-row"
                key={row.id}
              >
                <ProductImage
                  product={row.product}
                />

                <div>
                  <b>{row.product.name}</b>

                  <p>
                    {money(row.product.price)}
                  </p>

                  <ProductCartControl
                    product={row.product}
                  />
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  disabled={
                    shopperPending > 0 || busy
                  }
                  aria-label={`${row.product.name} olib tashlash`}
                  onClick={() =>
                    void persist('remove', {
                      id: row.id,
                    })
                  }
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>

          {invalid && (
            <div className="error">
              Qoldiq o‘zgardi.{' '}

              <Button
                disabled={shopperPending > 0}
                onClick={() =>
                  void persist('repair')
                }
              >
                Savatni yangilash
              </Button>
            </div>
          )}

          <form
            className="form"
            aria-busy={busy}
            onBlur={(e) => {
              if (
                e.target.matches(
                  'input, textarea, select'
                )
              ) {
                void persist('checkout', draft);
              }
            }}
            onSubmit={async (e) => {
              e.preventDefault();

              if (
                busy ||
                uploading ||
                !requestId.current
              ) {
                return;
              }

              if (
                draft.payment_method === 'card' &&
                !draft.receipt_path
              ) {
                setError(
                  reportError(
                    new Error(
                      'To‘lov chekini yuklang.'
                    )
                  )
                );

                return;
              }

              setBusy(true);
              setError('');

              try {
                const order = await api.placeOrder(
                  draft,
                  cart,
                  requestId.current
                );

                setDone(order);

                toast.success(
                  'Buyurtma qabul qilindi'
                );

                await persist();
                await reload();
              } catch (e) {
                setError(reportError(e));
                await reload();
              } finally {
                setBusy(false);
              }
            }}
          >
            <h3>Buyurtma ma’lumotlari</h3>

            <div className="form-grid">
              <label>
                Ismingiz

                <Input
                  name="customer"
                  value={draft.customer}
                  onChange={(e) =>
                    field(
                      'customer',
                      e.target.value
                    )
                  }
                  required
                  minLength={2}
                  maxLength={100}
                />
              </label>

              <label>
                Telefon

                <Input
                  name="phone"
                  type="tel"
                  value={draft.phone}
                  onChange={(e) =>
                    field(
                      'phone',
                      e.target.value
                    )
                  }
                  required
                  pattern="\+?[0-9 ()\-]{7,20}"
                />
              </label>
            </div>

            <label>
              Qabul qilish usuli

              <select
                value={draft.delivery}
                onChange={(e) =>
                  field(
                    'delivery',
                    e.target.value
                  )
                }
              >
                <option value="delivery">
                  Yetkazib berish
                </option>

                <option value="pickup">
                  O‘zim olib ketaman
                </option>
              </select>
            </label>

            {draft.delivery === 'delivery' ? (
              <>
                <label>
                  Manzil

                  <Input
                    name="address"
                    value={draft.address}
                    onChange={(e) =>
                      field(
                        'address',
                        e.target.value
                      )
                    }
                    required
                    minLength={5}
                    maxLength={500}
                  />
                </label>

                <LocateButton
                  disabled={busy}
                  onFound={(location, address) => {
                    const next = {
                      ...draft,
                      location,
                      address,
                      location_name: address,
                    };

                    setDraft(next);

                    void persist(
                      'checkout',
                      next
                    );
                  }}
                />

                {draft.location && (
                  <a
                    className="text-link"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://www.google.com/maps?q=${draft.location.lat},${draft.location.lng}`}
                  >
                    Joylashuvni xaritada
                    tekshirish
                  </a>
                )}
              </>
            ) : (
              <p>
                <MapPin className="inline size-4" />
                {' '}
                {settings?.address}
              </p>
            )}

            <fieldset className="grid gap-3 rounded-xl border p-4">
              <legend className="px-2 font-semibold">
                To‘lov usuli
              </legend>

              <div className="flex flex-wrap gap-3">
                {(
                  ['cash', 'card'] as const
                ).map((method) => (
                  <label
                    key={method}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      checked={
                        (draft.payment_method ||
                          'cash') === method
                      }
                      onChange={() => {
                        const next = {
                          ...draft,
                          payment_method: method,
                        };

                        setDraft(next);

                        void persist(
                          'checkout',
                          next
                        );
                      }}
                    />

                    {method === 'cash'
                      ? 'Naqd'
                      : 'Kartaga o‘tkazma'}
                  </label>
                ))}
              </div>

              {draft.payment_method === 'card' && (
                <>
                  {settings?.payment_card_number ? (
                    <div className="rounded-lg bg-muted p-3">
                      <p className="text-sm">
                        To‘lov kartasi
                      </p>

                      <strong className="font-mono text-lg">
                        {
                          settings.payment_card_number
                        }
                      </strong>

                      <p>
                        {
                          settings.payment_card_holder
                        }
                      </p>

                      <p className="mt-2 text-sm">
                        Jami:{' '}
                        {money(subtotal + fee)}.
                        O‘tkazmadan keyin chekni
                        yuklang.
                      </p>
                    </div>
                  ) : (
                    <p className="text-destructive">
                      Karta hali sozlanmagan.
                      Naqd to‘lovni tanlang.
                    </p>
                  )}

                  <ReceiptUpload
                    onBusy={setUploading}
                    value={draft.receipt_path}
                    disabled={
                      busy ||
                      !settings?.payment_card_number
                    }
                    onUploaded={async (path) => {
                      const next = {
                        ...draft,
                        receipt_path: path,
                      };

                      setDraft(next);

                      await persist(
                        'checkout',
                        next
                      );
                    }}
                  />
                </>
              )}
            </fieldset>

            <label>
              Izoh

              <Textarea
                name="note"
                value={draft.note}
                onChange={(e) =>
                  field('note', e.target.value)
                }
                maxLength={1000}
              />
            </label>

            <div className="totals">
              <p>
                <span>Mahsulotlar</span>
                {money(subtotal)}
              </p>

              <p>
                <span>Yetkazib berish</span>
                {money(fee)}
              </p>

              <h3>
                <span>Jami</span>
                {money(subtotal + fee)}
              </h3>
            </div>

            <small>
              To‘lov operator bilan kelishiladi.
              Ish vaqti: {hoursLabel(settings)}.
            </small>

            {!open && (
              <p
                role="status"
                className="text-sm text-destructive"
              >
                Hozir buyurtma qabul qilinmayapti.
              </p>
            )}

            {error && (
              <p
                className="error"
                role="alert"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              disabled={
                busy ||
                uploading ||
                invalid ||
                !open ||
                !requestId.current
              }
            >
              {busy
                ? 'Yuborilmoqda…'
                : 'Buyurtma berish'}
            </Button>
          </form>
        </>
      )}
    </Modal>
  );
}
