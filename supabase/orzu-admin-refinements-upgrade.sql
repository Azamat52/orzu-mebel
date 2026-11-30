BEGIN;
LOCK TABLE public.orzu_orders IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.orzu_orders
    ADD COLUMN IF NOT EXISTS order_number bigint;
CREATE SEQUENCE IF NOT EXISTS public.orzu_order_number_seq;
WITH numbered AS (
    SELECT
        id,
        row_number() OVER (ORDER BY created_at,
            id) + (
        SELECT
            coalesce(max(order_number), 0)
        FROM public.orzu_orders) AS number
FROM
    public.orzu_orders
    WHERE
        order_number IS NULL)
UPDATE
    public.orzu_orders o
SET
    order_number = n.number
FROM
    numbered n
WHERE
    o.id = n.id;
SELECT
    setval('public.orzu_order_number_seq', greatest (coalesce(max(order_number), 0), 1), count(*) > 0)
FROM
    public.orzu_orders;
ALTER SEQUENCE public.orzu_order_number_seq OWNED BY public.orzu_orders.order_number;
ALTER TABLE public.orzu_orders
    ALTER COLUMN order_number SET DEFAULT nextval('public.orzu_order_number_seq');
ALTER TABLE public.orzu_orders
    ALTER COLUMN order_number SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orzu_order_number_unique ON public.orzu_orders (order_number);
CREATE OR REPLACE FUNCTION public.orzu_track_order (p_token uuid)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = ''
    AS $$
    SELECT
        jsonb_build_object('id', id, 'order_number', order_number, 'status', status, 'delivery', delivery, 'created_at', created_at, 'cancel_reason', cancel_reason)
    FROM
        public.orzu_orders
    WHERE
        tracking_token = p_token;
$$;
CREATE OR REPLACE FUNCTION public.orzu_delete_product (p_id uuid)
    RETURNS void
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = ''
    AS $$
DECLARE
    offer public.orzu_promotions%rowtype;
    remaining uuid[];
BEGIN
    IF NOT public.orzu_is_admin () THEN
        RAISE EXCEPTION 'Administrator huquqi talab qilinadi';
    END IF;
    PERFORM
        1
    FROM
        public.orzu_products
    WHERE
        id = p_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Mahsulot topilmadi';
    END IF;
    FOR offer IN
    SELECT
        *
    FROM
        public.orzu_promotions
    WHERE
        product_id = p_id
        OR p_id = ANY (product_ids)
    FOR UPDATE LOOP
        SELECT
            coalesce(array_agg(DISTINCT id), '{}') INTO remaining
        FROM
            unnest(offer.product_ids || ARRAY[offer.product_id]) id
WHERE
    id <> p_id;
        IF cardinality(remaining) = 0 THEN
            DELETE FROM public.orzu_promotions
            WHERE id = offer.id;
        ELSE
            UPDATE
                public.orzu_promotions
            SET
                product_ids = remaining,
                product_id = remaining[1]
            WHERE
                id = offer.id;
        END IF;
    END LOOP;
    DELETE FROM public.orzu_products
    WHERE id = p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.orzu_delete_product (uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.orzu_delete_product (uuid) TO authenticated;
COMMIT;

