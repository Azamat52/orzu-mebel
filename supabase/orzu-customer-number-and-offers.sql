BEGIN;
LOCK TABLE public.orzu_orders IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.orzu_orders ADD COLUMN IF NOT EXISTS customer_order_number bigint;
WITH ranked AS (
 SELECT id, row_number() OVER(PARTITION BY user_id ORDER BY created_at,id) AS n
 FROM public.orzu_orders
)
UPDATE public.orzu_orders o SET customer_order_number=r.n FROM ranked r
WHERE r.id=o.id AND o.customer_order_number IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orzu_customer_number_unique ON public.orzu_orders(user_id,customer_order_number);
CREATE TABLE IF NOT EXISTS public.orzu_customer_order_counters(user_id uuid PRIMARY KEY, last_number bigint NOT NULL);
REVOKE ALL ON public.orzu_customer_order_counters FROM PUBLIC, anon, authenticated;
INSERT INTO public.orzu_customer_order_counters SELECT user_id,max(customer_order_number) FROM public.orzu_orders WHERE user_id IS NOT NULL GROUP BY user_id
ON CONFLICT(user_id) DO UPDATE SET last_number=greatest(excluded.last_number,orzu_customer_order_counters.last_number);
CREATE OR REPLACE FUNCTION public.orzu_assign_customer_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.user_id IS NOT NULL AND (TG_OP='INSERT' OR OLD.user_id IS DISTINCT FROM NEW.user_id) THEN
 INSERT INTO public.orzu_customer_order_counters VALUES(NEW.user_id,1)
 ON CONFLICT(user_id) DO UPDATE SET last_number=orzu_customer_order_counters.last_number+1
 RETURNING last_number INTO NEW.customer_order_number;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orzu_assign_customer_number ON public.orzu_orders;
CREATE TRIGGER orzu_assign_customer_number BEFORE INSERT OR UPDATE OF user_id ON public.orzu_orders FOR EACH ROW EXECUTE FUNCTION public.orzu_assign_customer_number();
CREATE OR REPLACE FUNCTION public.orzu_sync_notification_number() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.orzu_notifications SET body='Buyurtma No'||NEW.customer_order_number WHERE kind='order' AND href='/account/orders?order='||NEW.id;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orzu_sync_number ON public.orzu_orders;
CREATE TRIGGER orzu_sync_number AFTER UPDATE OF user_id ON public.orzu_orders FOR EACH ROW EXECUTE FUNCTION public.orzu_sync_notification_number();
UPDATE public.orzu_notifications n SET body='Buyurtma No'||o.customer_order_number FROM public.orzu_orders o WHERE n.kind='order' AND n.href='/account/orders?order='||o.id;
ALTER TABLE public.orzu_promotions DROP CONSTRAINT IF EXISTS orzu_promotions_discount_type_check;
ALTER TABLE public.orzu_promotions ADD CONSTRAINT orzu_promotions_discount_type_check CHECK(discount_type IN ('percent','fixed','special_price') AND (discount_type <> 'special_price' OR discount_amount>0));
CREATE OR REPLACE FUNCTION public.orzu_track_order (p_token uuid)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = ''
    AS $$
    SELECT
        jsonb_build_object('id', id, 'order_number', order_number, 'customer_order_number',customer_order_number, 'status', status, 'delivery', delivery, 'created_at', created_at, 'cancel_reason', cancel_reason)
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_token;
$$;
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (1, least (p_price, coalesce(min(
                        CASE WHEN discount_type='special_price' THEN discount_amount WHEN discount_type = 'fixed' THEN
                            p_price - discount_amount
                        ELSE
                            floor(p_price * (100 - discount_percent) / 100.0)::bigint
                        END), p_price)))
    FROM
        public.orzu_promotions
    WHERE (product_id = p_id
        OR p_id = ANY (product_ids))
    AND active
    AND starts_at <= now()
    AND ends_at > now();
$$;
CREATE OR REPLACE FUNCTION public.orzu_create_notification ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    label text;
BEGIN
    IF tg_table_name = 'orzu_products' THEN
        IF NEW.active AND (tg_op = 'INSERT' OR NOT OLD.active) THEN
            INSERT INTO public.orzu_notifications (kind, title, body, href)
                VALUES ('product', 'Yangi mahsulot', NEW.name, '/#catalog');
        END IF;
    ELSIF tg_table_name = 'orzu_promotions' THEN
        IF NEW.active AND NEW.ends_at > now() AND (tg_op = 'INSERT' OR NOT OLD.active) THEN
            INSERT INTO public.orzu_notifications (kind, title, body, href)
                VALUES ('promotion', 'Yangi aksiya', NEW.title || ' · ' || CASE WHEN NEW.discount_type IN ('special_price','fixed') THEN
                        NEW.discount_amount || ' so‘m'
                    ELSE
                        NEW.discount_percent || '%'
                    END, '/promotions');
        END IF;
    ELSE
        IF NEW.user_id IS NULL THEN
            RETURN new;
        END IF;
        label := CASE NEW.status
        WHEN 'new' THEN
            'Buyurtma qabul qilindi'
        WHEN 'confirmed' THEN
            'Buyurtma tasdiqlandi'
        WHEN 'preparing' THEN
            'Buyurtma tayyorlanmoqda'
        WHEN 'shipping' THEN
            'Buyurtma yetkazilmoqda'
        WHEN 'ready' THEN
            'Olib ketishga tayyor'
        WHEN 'completed' THEN
            'Buyurtma yakunlandi'
        ELSE
            'Buyurtma bekor qilindi'
        END;
        IF tg_op = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status OR NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
            IF tg_op = 'UPDATE' AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
                label := CASE NEW.payment_status
                WHEN 'confirmed' THEN
                    'To‘lov tasdiqlandi'
                WHEN 'rejected' THEN
                    'To‘lov cheki rad etildi'
                ELSE
                    'To‘lov cheki tekshirilmoqda'
                END;
            END IF;
            INSERT INTO public.orzu_notifications (recipient_id, kind, title, body, href)
                VALUES (NEW.user_id, 'order', label, 'Buyurtma No' || NEW.customer_order_number, '/account/orders?order=' || NEW.id);
        END IF;
    END IF;
    RETURN new;
END
$$;
COMMIT;
