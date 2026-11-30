BEGIN;
ALTER TABLE public.orzu_settings
    ADD COLUMN IF NOT EXISTS payment_card_number text NOT NULL DEFAULT '';
ALTER TABLE public.orzu_settings
    ADD COLUMN IF NOT EXISTS payment_card_holder text NOT NULL DEFAULT '';
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card'));
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'confirmed', 'rejected'));
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS receipt_path text;
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS payment_note text NOT NULL DEFAULT '';
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS location_name text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS orzu_unique_receipt ON public.orzu_orders (receipt_path)
WHERE
    receipt_path IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.orzu_promotions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid (),
    title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    product_id uuid NOT NULL REFERENCES public.orzu_products (id) ON DELETE CASCADE,
    discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    active boolean NOT NULL DEFAULT TRUE,
    CHECK (ends_at > starts_at)
);
ALTER TABLE public.orzu_promotions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS promotions_read ON public.orzu_promotions;
CREATE POLICY promotions_read ON public.orzu_promotions
    FOR SELECT TO anon, authenticated
        USING (TRUE);
DROP POLICY IF EXISTS promotions_admin ON public.orzu_promotions;
CREATE POLICY promotions_admin ON public.orzu_promotions
    FOR ALL TO authenticated
        USING (public.orzu_is_admin ())
        WITH CHECK (public.orzu_is_admin ());
GRANT SELECT ON public.orzu_promotions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.orzu_promotions TO authenticated;
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (0, floor(p_price * (100 - coalesce(max(discount_percent), 0)) / 100.0))::bigint
    FROM
        public.orzu_promotions
    WHERE
        product_id = p_id
        AND active
        AND starts_at <= now()
        AND ends_at > now();
$$;
CREATE OR REPLACE FUNCTION public.orzu_catalog ()
    RETURNS SETOF jsonb
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        to_jsonb (p) || jsonb_build_object('price', public.orzu_sale_price (p.id, p.price), 'old_price', CASE WHEN public.orzu_sale_price (p.id, p.price) < p.price THEN
                p.price
            ELSE
                p.old_price
            END)
    FROM
        public.orzu_products p
    WHERE
        p.active;
$$;
GRANT EXECUTE ON FUNCTION public.orzu_catalog () TO anon, authenticated;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('orzu-receipts', 'orzu-receipts', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id)
    DO UPDATE SET
        public = FALSE,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
DROP POLICY IF EXISTS receipts_insert ON storage.objects;
CREATE POLICY receipts_insert ON storage.objects
    FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'orzu-receipts'
        AND (storage.foldername (name))[1] = auth.uid ()::text);
DROP POLICY IF EXISTS receipts_read ON storage.objects;
CREATE POLICY receipts_read ON storage.objects
    FOR SELECT TO authenticated
        USING (bucket_id = 'orzu-receipts'
            AND ((storage.foldername (name))[1] = auth.uid ()::text OR public.orzu_is_admin ()));
-- Immutable uploads: no update/delete policies, so submitted evidence cannot be replaced.
DROP POLICY IF EXISTS orders_owner_read ON public.orzu_orders;
CREATE POLICY orders_owner_read ON public.orzu_orders
    FOR SELECT TO authenticated
        USING (user_id = auth.uid ());
CREATE OR REPLACE FUNCTION public.orzu_update_shopper (p_action text DEFAULT 'read', p_payload jsonb DEFAULT '{}')
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v public.orzu_shopper_state%rowtype;
    p public.orzu_products%rowtype;
    pid uuid;
    qty integer;
    delta integer;
    item jsonb;
    result jsonb := '[]';
BEGIN
    IF auth.uid () IS NULL THEN
        RAISE EXCEPTION 'Mehmon sessiyasi talab qilinadi';
    END IF;
    INSERT INTO public.orzu_shopper_state (user_id)
        VALUES (auth.uid ())
    ON CONFLICT
        DO NOTHING;
    SELECT
        * INTO v
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = auth.uid ()
    FOR UPDATE;
    IF p_action = 'read' THEN
        RETURN to_jsonb (v) - 'user_id';
    END IF;
    IF p_action IS NULL THEN
        RAISE EXCEPTION 'Amal noto‘g‘ri';
    END IF;
    IF p_action IN ('cart_delta', 'remove', 'favorite') AND (p_payload ->> 'id') IS NULL THEN
        RAISE EXCEPTION 'Mahsulot talab qilinadi';
    END IF;
    IF p_action = 'cart_delta' THEN
        pid := (p_payload ->> 'id')::uuid;
        delta := (p_payload ->> 'delta')::integer;
        IF delta IS NULL OR delta NOT IN (-1, 1) THEN
            RAISE EXCEPTION 'Miqdor noto‘g‘ri';
        END IF;
        qty := coalesce((
            SELECT
                (value ->> 'qty')::integer FROM jsonb_array_elements(v.cart)
            WHERE
                value ->> 'id' = pid::text), 0) + delta;
        IF qty > 0 THEN
            SELECT
                * INTO p
            FROM
                public.orzu_products
            WHERE
                id = pid
                AND active;
            IF NOT found THEN
                RAISE EXCEPTION 'Mahsulot mavjud emas';
            END IF;
            IF qty > least (20, p.stock) THEN
                RAISE EXCEPTION 'Qoldiq yetarli emas. Mavjud: % dona', p.stock;
            END IF;
        END IF;
        SELECT
            coalesce(jsonb_agg(value), '[]') INTO result
        FROM
            jsonb_array_elements(v.cart)
        WHERE
            value ->> 'id' <> pid::text;
        IF qty > 0 THEN
            result := result || jsonb_build_array(jsonb_build_object('id', pid, 'qty', qty));
        END IF;
        IF jsonb_array_length(result) > 50 THEN
            RAISE EXCEPTION 'Savatda ko‘pi bilan 50 mahsulot';
        END IF;
        v.cart := result;
    ELSIF p_action = 'remove' THEN
        SELECT
            coalesce(jsonb_agg(value), '[]') INTO v.cart
        FROM
            jsonb_array_elements(v.cart)
        WHERE
            value ->> 'id' <> (p_payload ->> 'id');
    ELSIF p_action = 'repair' THEN
        FOR item IN
        SELECT
            value
        FROM
            jsonb_array_elements(v.cart)
            LOOP
                SELECT
                    * INTO p
                FROM
                    public.orzu_products
                WHERE
                    id = (item ->> 'id')::uuid
                    AND active
                    AND stock > 0;
                IF found THEN
                    result := result || jsonb_build_array(jsonb_build_object('id', p.id, 'qty', least (p.stock, (item ->> 'qty')::integer, 20)));
                END IF;
            END LOOP;
        v.cart := result;
    ELSIF p_action = 'favorite' THEN
        pid := (p_payload ->> 'id')::uuid;
        IF pid = ANY (v.favorites) THEN
            v.favorites := array_remove(v.favorites, pid);
        ELSE
            IF NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_products
                WHERE
                    id = pid
                    AND active) THEN
            RAISE EXCEPTION 'Mahsulot mavjud emas';
        END IF;
        IF cardinality(v.favorites) >= 200 THEN
            RAISE EXCEPTION 'Sevimlilar ro‘yxati to‘ldi';
        END IF;
        v.favorites := array_append(v.favorites, pid);
    END IF;
ELSIF p_action = 'checkout' THEN
    IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(coalesce(p_payload ->> 'customer', ''))>100 or length(coalesce(p_payload->>'phone','')) > 30 OR length(coalesce(p_payload ->> 'address', ''))>500 or length(coalesce(p_payload->>'note','')) > 1000 OR coalesce(p_payload ->> 'delivery', 'delivery')
        NOT IN ('delivery', 'pickup') OR NOT coalesce(public.orzu_location_valid (nullif (p_payload -> 'location', 'null'::jsonb)), FALSE) THEN
        RAISE EXCEPTION 'Buyurtma ma’lumotlari noto‘g‘ri';
    END IF;
    v.checkout := jsonb_build_object('customer', coalesce(p_payload ->> 'customer', ''),'phone',coalesce(p_payload->>'phone',''), 'address', coalesce(p_payload ->> 'address', ''),'note',coalesce(p_payload->>'note',''), 'delivery', coalesce(p_payload ->> 'delivery', 'delivery'), 'location', p_payload -> 'location', 'location_name',
    LEFT (coalesce(p_payload ->> 'location_name', ''), 500), 'payment_method', CASE WHEN p_payload ->> 'payment_method' = 'card' THEN
        'card'
    ELSE
        'cash'
    END, 'receipt_path', p_payload ->> 'receipt_path');
ELSIF p_action <> 'read' THEN
    RAISE EXCEPTION 'Amal noto‘g‘ri';
END IF;
    UPDATE
        public.orzu_shopper_state
    SET
        cart = v.cart,
        favorites = v.favorites,
        checkout = v.checkout,
        updated_at = now()
    WHERE
        user_id = auth.uid ()
    RETURNING
        * INTO v;
    RETURN to_jsonb (v) - 'user_id';
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_place_order (p_customer jsonb, p_items jsonb, p_request_id uuid)
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v_settings public.orzu_settings%rowtype;
    v_product public.orzu_products%rowtype;
    v_order public.orzu_orders%rowtype;
    v_item jsonb;
    v_items jsonb := '[]';
    v_qty integer;
    v_subtotal bigint := 0;
    v_fee bigint;
    v_delivery text := p_customer ->> 'delivery';
BEGIN
    IF auth.uid () IS NULL THEN
        RAISE EXCEPTION 'Mehmon sessiyasi talab qilinadi';
    END IF;
    PERFORM
        public.orzu_update_shopper ('read', '{}');
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'Buyurtma kodi talab qilinadi';
    END IF;
    -- Serialize retries of this particular request. UUID is also the private tracking capability.
    PERFORM
        pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
    SELECT
        * INTO v_order
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_request_id;
    IF found THEN
        IF v_order.user_id IS DISTINCT FROM auth.uid () THEN
            RAISE EXCEPTION 'Buyurtma kodi noto‘g‘ri';
        END IF;
        RETURN to_jsonb (v_order);
    END IF;
    IF jsonb_typeof(p_customer) IS DISTINCT FROM 'object' OR coalesce(length(trim(p_customer ->> 'customer')), 0)
        NOT BETWEEN 2 AND 100 OR coalesce(p_customer ->> 'phone', '') !~ '^\+?[0-9 ()-]{7,20}$' OR v_delivery IS NULL OR v_delivery NOT IN ('delivery', 'pickup') OR (v_delivery = 'delivery' AND coalesce(length(trim(p_customer ->> 'address')), 0) < 5) OR coalesce(length(p_customer ->> 'address'), 0) > 500 OR coalesce(length(p_customer ->> 'note'), 0) > 1000 THEN
        RAISE EXCEPTION 'Buyurtma ma’lumotlarini tekshiring';
    END IF;
    IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Savat noto‘g‘ri';
    END IF;
    IF jsonb_array_length(p_items)
        NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'Savatda 1–50 mahsulot bo‘lishi kerak';
    END IF;
    IF (
        SELECT
            count(DISTINCT value ->> 'id')
        FROM
            jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) THEN
        RAISE EXCEPTION 'Takroriy yoki noto‘g‘ri mahsulot';
    END IF;
    SELECT
        * INTO v_settings
    FROM
        public.orzu_settings
    WHERE
        id = 1 FOR share;
    IF NOT found OR NOT coalesce(public.orzu_shop_open (), FALSE) THEN
        RAISE EXCEPTION 'Hozir buyurtmalar qabul qilinmayapti';
    END IF;
    IF NOT coalesce(public.orzu_location_valid (nullif (p_customer -> 'location', 'null'::jsonb)), FALSE) THEN
        RAISE EXCEPTION 'Joylashuv noto‘g‘ri';
    END IF;
    IF coalesce(p_customer ->> 'payment_method', 'cash')
        NOT IN ('cash', 'card') THEN
        RAISE EXCEPTION 'To‘lov usuli noto‘g‘ri';
    END IF;
    IF p_customer ->> 'payment_method' = 'card' THEN
        IF length(regexp_replace(v_settings.payment_card_number, '[^0-9]', '', 'g'))
            NOT BETWEEN 16 AND 19 THEN
            RAISE EXCEPTION 'Do‘kon kartasi sozlanmagan';
        END IF;
        IF NOT EXISTS (
            SELECT
                1
            FROM
                storage.objects
            WHERE
                bucket_id = 'orzu-receipts'
                AND name = p_customer ->> 'receipt_path'
                AND (storage.foldername (name))[1] = auth.uid ()::text) THEN
        RAISE EXCEPTION 'To‘lov chekini yuklang';
    END IF;
END IF;
    -- Stable locking order prevents concurrent carts from deadlocking.
    FOR v_item IN
    SELECT
        value
    FROM
        jsonb_array_elements(p_items)
    ORDER BY
        value ->> 'id' LOOP
            IF coalesce(v_item ->> 'qty', '') !~ '^[0-9]{1,2}$' THEN
                RAISE EXCEPTION 'Miqdor noto‘g‘ri';
            END IF;
            v_qty := (v_item ->> 'qty')::integer;
            IF v_qty NOT BETWEEN 1 AND 20 THEN
                RAISE EXCEPTION 'Miqdor 1–20 oralig‘ida bo‘lishi kerak';
            END IF;
            SELECT
                * INTO v_product
            FROM
                public.orzu_products
            WHERE
                id = (v_item ->> 'id')::uuid
                AND active
            FOR UPDATE;
            IF NOT found THEN
                RAISE EXCEPTION 'Mahsulot mavjud emas';
            END IF;
            IF v_product.stock < v_qty THEN
                RAISE EXCEPTION 'Mahsulot qoldig‘i yetarli emas: %', v_product.name;
            END IF;
            v_product.price := public.orzu_sale_price (v_product.id, v_product.price);
            v_subtotal := v_subtotal + v_product.price * v_qty;
            v_items := v_items || jsonb_build_array(jsonb_build_object('id', v_product.id, 'name', v_product.name, 'price', v_product.price, 'qty', v_qty));
            UPDATE
                public.orzu_products
            SET
                stock = stock - v_qty
            WHERE
                id = v_product.id;
        END LOOP;
    v_fee := CASE WHEN v_delivery = 'pickup' THEN
        0
    ELSE
        v_settings.delivery_fee
    END;
INSERT INTO public.orzu_orders (payment_method, receipt_path, location_name, user_id, location, tracking_token, customer, phone, address, note, delivery, items, subtotal, delivery_fee, total)
    VALUES (coalesce(p_customer ->> 'payment_method', 'cash'), CASE WHEN p_customer ->> 'payment_method' = 'card' THEN
            p_customer ->> 'receipt_path'
        END,
    LEFT (coalesce(p_customer ->> 'location_name', ''),500),auth.uid(),nullif(p_customer->'location','null'::jsonb),p_request_id,trim(p_customer->>'customer'),p_customer->>'phone',coalesce(p_customer->>'address',''), coalesce(p_customer ->> 'note', ''), v_delivery, v_items, v_subtotal, v_fee, v_subtotal + v_fee)
RETURNING
    * INTO v_order;
    UPDATE
        public.orzu_shopper_state
    SET
        cart = '[]',
        request_id = gen_random_uuid (),
        tracking_tokens = array_prepend(v_order.tracking_token, tracking_tokens[1:99]),
        checkout = p_customer - 'receipt_path',
        updated_at = now()
    WHERE
        user_id = auth.uid ();
    RETURN to_jsonb (v_order);
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_change_status (p_id uuid, p_status text, p_reason text DEFAULT '')
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    v_order public.orzu_orders%rowtype;
    v_next text;
    v_item jsonb;
BEGIN
    IF NOT public.orzu_is_admin () THEN
        RAISE EXCEPTION 'Administrator huquqi talab qilinadi';
    END IF;
    SELECT
        * INTO v_order
    FROM
        public.orzu_orders
    WHERE
        id = p_id
    FOR UPDATE;
    IF NOT found THEN
        RAISE EXCEPTION 'Buyurtma topilmadi';
    END IF;
    IF v_order.payment_method = 'card' AND v_order.payment_status <> 'confirmed' AND p_status <> 'cancelled' THEN
        RAISE EXCEPTION 'Avval to‘lov chekini tasdiqlang';
    END IF;
    v_next := CASE v_order.status
    WHEN 'new' THEN
        'confirmed'
    WHEN 'confirmed' THEN
        'preparing'
    WHEN 'preparing' THEN
        CASE WHEN v_order.delivery = 'pickup' THEN
            'ready'
        ELSE
            'shipping'
        END
    WHEN 'ready' THEN
        'completed'
    WHEN 'shipping' THEN
        'completed'
    ELSE
        NULL
    END;
    IF v_next IS NULL OR p_status IS NULL OR p_status NOT IN (v_next, 'cancelled') THEN
        RAISE EXCEPTION 'Bu holatga o‘tish mumkin emas';
    END IF;
    IF p_status = 'cancelled' THEN
        IF coalesce(length(trim(p_reason)), 0)
            NOT BETWEEN 1 AND 500 THEN
            RAISE EXCEPTION 'Bekor qilish sababini kiriting';
        END IF;
        FOR v_item IN
        SELECT
            value
        FROM
            jsonb_array_elements(v_order.items)
        ORDER BY
            value ->> 'id' LOOP
                UPDATE
                    public.orzu_products
                SET
                    stock = stock + (v_item ->> 'qty')::integer
                WHERE
                    id = (v_item ->> 'id')::uuid;
            END LOOP;
    END IF;
    UPDATE
        public.orzu_orders
    SET
        status = p_status,
        cancel_reason = CASE WHEN p_status = 'cancelled' THEN
            trim(p_reason)
        ELSE
            ''
        END
    WHERE
        id = p_id;
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_review_payment (p_id uuid, p_confirm boolean, p_note text DEFAULT '')
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    o public.orzu_orders%rowtype;
BEGIN
    IF NOT public.orzu_is_admin () THEN
        RAISE EXCEPTION 'Administrator huquqi talab qilinadi';
    END IF;
    SELECT
        * INTO o
    FROM
        public.orzu_orders
    WHERE
        id = p_id
    FOR UPDATE;
    IF NOT found OR o.payment_method <> 'card' OR o.status IN ('cancelled', 'completed') THEN
        RAISE EXCEPTION 'To‘lovni tekshirib bo‘lmaydi';
    END IF;
    IF o.payment_status <> 'pending' OR p_confirm IS NULL THEN
        RAISE EXCEPTION 'To‘lov allaqachon tekshirilgan';
    END IF;
    IF NOT p_confirm AND length(trim(p_note))
        NOT BETWEEN 1 AND 500 THEN
        RAISE EXCEPTION 'Rad etish sababini kiriting';
    END IF;
    UPDATE
        public.orzu_orders
    SET
        payment_status = CASE WHEN p_confirm THEN
            'confirmed'
        ELSE
            'rejected'
        END,
        payment_note =
    LEFT (p_note,
        500)
WHERE
    id = p_id;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_review_payment (uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_review_payment (uuid, boolean, text) TO authenticated;
CREATE OR REPLACE FUNCTION public.orzu_resubmit_receipt (p_id uuid, p_path text)
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    o public.orzu_orders%rowtype;
BEGIN
    SELECT
        * INTO o
    FROM
        public.orzu_orders
    WHERE
        id = p_id
        AND user_id = auth.uid ()
    FOR UPDATE;
    IF NOT found OR o.payment_method <> 'card' OR o.payment_status <> 'rejected' OR o.status IN ('cancelled', 'completed') THEN
        RAISE EXCEPTION 'Chekni almashtirib bo‘lmaydi';
    END IF;
    IF NOT EXISTS (
        SELECT
            1
        FROM
            storage.objects
        WHERE
            bucket_id = 'orzu-receipts'
            AND name = p_path
            AND (storage.foldername (name))[1] = auth.uid ()::text) THEN
    RAISE EXCEPTION 'Chek topilmadi';
END IF;
    UPDATE
        public.orzu_orders
    SET
        receipt_path = p_path,
        payment_status = 'pending',
        payment_note = ''
    WHERE
        id = p_id;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_resubmit_receipt (uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_resubmit_receipt (uuid, text) TO authenticated;
DO $$
DECLARE
    t text;
BEGIN
    IF EXISTS (
        SELECT
            1
        FROM
            pg_publication
        WHERE
            pubname = 'supabase_realtime') THEN
    foreach t IN ARRAY ARRAY['orzu_products', 'orzu_settings', 'orzu_categories', 'orzu_promotions', 'orzu_orders', 'orzu_shopper_state', 'orzu_order_events', 'orzu_admin_preferences'] LOOP
        IF NOT EXISTS (
            SELECT
                1
            FROM
                pg_publication_tables
            WHERE
                pubname = 'supabase_realtime'
                AND schemaname = 'public'
                AND tablename = t) THEN
        EXECUTE format('alter publication supabase_realtime add table public.%I', t);
    END IF;
END LOOP;
END IF;
END
$$;
-- One-time bearer token safely transfers guest shopping state after account sign-in.
CREATE TABLE IF NOT EXISTS public.orzu_guest_claims (
    token uuid PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
ALTER TABLE public.orzu_guest_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orzu_guest_claims FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.orzu_prepare_claim ()
    RETURNS uuid
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    result uuid;
BEGIN
    IF NOT EXISTS (
        SELECT
            1
        FROM
            auth.users
        WHERE
            id = auth.uid ()
            AND is_anonymous) THEN
    RETURN NULL;
END IF;
    DELETE FROM public.orzu_guest_claims
    WHERE user_id = auth.uid ()
        OR expires_at < now();
INSERT INTO public.orzu_guest_claims (user_id)
    VALUES (auth.uid ())
RETURNING
    token INTO result;
    RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.orzu_claim_guest (p_token uuid)
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    guest_id uuid;
    source public.orzu_shopper_state%rowtype;
    target public.orzu_shopper_state%rowtype;
    merged jsonb;
BEGIN
    IF auth.uid () IS NULL OR NOT EXISTS (
        SELECT
            1
        FROM
            auth.users
        WHERE
            id = auth.uid () AND NOT is_anonymous) THEN
        RAISE EXCEPTION 'Hisobga kiring';
    END IF;
    SELECT
        user_id INTO guest_id
    FROM
        public.orzu_guest_claims
    WHERE
        token = p_token
        AND expires_at > now()
    FOR UPDATE;
    IF guest_id IS NULL THEN
        RETURN;
    END IF;
    PERFORM
        public.orzu_update_shopper ('read', '{}');
    SELECT
        * INTO target
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = auth.uid ()
    FOR UPDATE;
    SELECT
        * INTO source
    FROM
        public.orzu_shopper_state
    WHERE
        user_id = guest_id
    FOR UPDATE;
    IF source.user_id IS NOT NULL THEN
        SELECT
            coalesce(jsonb_agg(jsonb_build_object('id', id, 'qty', qty)), '[]') INTO merged
        FROM (
            SELECT
                p.id,
                least (max((i ->> 'qty')::integer), p.stock, 20) qty
            FROM
                jsonb_array_elements(target.cart || source.cart) i
                JOIN public.orzu_products p ON p.id = (i ->> 'id')::uuid
            WHERE
                p.active
                AND p.stock > 0
            GROUP BY
                p.id,
                p.stock
            LIMIT 50) m;
        UPDATE
            public.orzu_shopper_state
        SET
            cart = merged,
            favorites = ARRAY ( SELECT DISTINCT
                    x
                FROM
                    unnest(target.favorites || source.favorites) x
                LIMIT 200),
        tracking_tokens = ARRAY ( SELECT DISTINCT
                x
            FROM
                unnest(target.tracking_tokens || source.tracking_tokens) x
            LIMIT 100),
    checkout = CASE WHEN target.checkout = '{}' THEN
        source.checkout - 'receipt_path'
    ELSE
        target.checkout
    END,
    updated_at = now()
WHERE
    user_id = auth.uid ();
        UPDATE
            public.orzu_orders
        SET
            user_id = auth.uid ()
        WHERE
            user_id = guest_id;
        DELETE FROM public.orzu_shopper_state
        WHERE user_id = guest_id;
    END IF;
    DELETE FROM public.orzu_guest_claims
    WHERE user_id = guest_id;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_prepare_claim () FROM public, anon;
REVOKE ALL ON FUNCTION public.orzu_claim_guest (uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_prepare_claim (), public.orzu_claim_guest (uuid) TO authenticated;
CREATE TABLE IF NOT EXISTS public.orzu_geocode_cache (
    id text PRIMARY KEY,
    label text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.orzu_geocode_limit (
    id boolean PRIMARY KEY DEFAULT TRUE CHECK (id),
    next_at timestamptz NOT NULL
);
ALTER TABLE public.orzu_geocode_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orzu_geocode_limit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orzu_geocode_cache, public.orzu_geocode_limit FROM anon, authenticated;
GRANT ALL ON public.orzu_geocode_cache, public.orzu_geocode_limit TO service_role;
INSERT INTO public.orzu_geocode_limit (id, next_at)
    VALUES (TRUE, now())
ON CONFLICT
    DO NOTHING;
CREATE OR REPLACE FUNCTION public.orzu_geocode_slot ()
    RETURNS boolean
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
BEGIN
    UPDATE
        public.orzu_geocode_limit
    SET
        next_at = clock_timestamp() + interval '1100 milliseconds'
    WHERE
        id
        AND next_at <= clock_timestamp();
    RETURN found;
END
$$;
REVOKE ALL ON FUNCTION public.orzu_geocode_slot () FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.orzu_geocode_slot () TO service_role;
COMMIT;

