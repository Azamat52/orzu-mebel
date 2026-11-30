BEGIN;
ALTER TABLE public.orzu_categories
    ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT TRUE;
ALTER TABLE public.orzu_products
    ADD COLUMN IF NOT EXISTS availability text NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'upcoming'));
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'fixed'));
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS discount_amount bigint NOT NULL DEFAULT 0 CHECK (discount_amount BETWEEN 0 AND 1000000000);
DROP POLICY IF EXISTS "public categories" ON public.orzu_categories;
CREATE POLICY "public categories" ON public.orzu_categories
    FOR SELECT TO anon, authenticated
        USING (active);
DROP POLICY IF EXISTS "public active catalog" ON public.orzu_products;
CREATE POLICY "public active catalog" ON public.orzu_products
    FOR SELECT TO anon, authenticated
        USING (active
            AND EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_categories c
                WHERE
                    c.name = category AND c.active));
DROP POLICY IF EXISTS promotions_read ON public.orzu_promotions;
CREATE POLICY promotions_read ON public.orzu_promotions
    FOR SELECT TO anon, authenticated
        USING (active
            AND EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_products p
                    JOIN public.orzu_categories c ON c.name = p.category
                WHERE
                    p.id = product_id AND p.active AND c.active));
CREATE OR REPLACE FUNCTION public.orzu_sale_price (p_id uuid, p_price bigint)
    RETURNS bigint
    LANGUAGE sql
    STABLE
    SET search_path = ''
    AS $$
    SELECT
        greatest (1, least (p_price, coalesce(min(
                        CASE WHEN discount_type = 'fixed' THEN
                            p_price - discount_amount
                        ELSE
                            floor(p_price * (100 - discount_percent) / 100.0)::bigint
                        END), p_price)))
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
        to_jsonb (p) || jsonb_build_object('price', public.orzu_sale_price (p.id, p.price), 'base_price', p.price, 'old_price', CASE WHEN public.orzu_sale_price (p.id, p.price) < p.price THEN
                p.price
            ELSE
                p.old_price
            END)
    FROM
        public.orzu_products p
        JOIN public.orzu_categories c ON c.name = p.category
    WHERE
        p.active
        AND c.active;
$$;
CREATE OR REPLACE FUNCTION public.orzu_validate_promotion ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SET search_path = ''
    AS $$
BEGIN
    IF NEW.discount_type = 'fixed' AND NEW.discount_amount <= 0 THEN
        RAISE EXCEPTION 'Chegirma summasi noldan katta bo‘lsin';
    END IF;
    RETURN new;
END
$$;
DROP TRIGGER IF EXISTS orzu_validate_promotion ON public.orzu_promotions;
CREATE TRIGGER orzu_validate_promotion
    BEFORE INSERT OR UPDATE ON public.orzu_promotions FOR EACH ROW
    EXECUTE FUNCTION public.orzu_validate_promotion ();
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
            IF p.availability = 'upcoming' OR NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_categories c
                WHERE
                    c.name = p.category AND c.active) THEN
                RAISE EXCEPTION 'Mahsulot hozir sotuvda emas';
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
                IF found AND p.availability = 'available' AND EXISTS (
                    SELECT
                        1
                    FROM
                        public.orzu_categories c
                    WHERE
                        c.name = p.category AND c.active) THEN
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
            IF v_product.availability = 'upcoming' OR NOT EXISTS (
                SELECT
                    1
                FROM
                    public.orzu_categories c
                WHERE
                    c.name = v_product.category AND c.active) THEN
                RAISE EXCEPTION 'Mahsulot hozir sotuvda emas';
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
                VALUES ('promotion', 'Yangi aksiya', NEW.title || ' · ' || CASE WHEN NEW.discount_type = 'fixed' THEN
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
                VALUES (NEW.user_id, 'order', label, 'Buyurtma #' || upper(
                    LEFT (NEW.id::text, 8)), '/account/orders?order=' || NEW.id);
        END IF;
    END IF;
    RETURN new;
END
$$;
COMMIT;

