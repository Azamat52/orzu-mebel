BEGIN;
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS product_ids uuid[] NOT NULL DEFAULT '{}';
UPDATE
    public.orzu_promotions
SET
    product_ids = ARRAY[product_id]
WHERE
    cardinality(product_ids) = 0;
CREATE OR REPLACE FUNCTION public.orzu_validate_promotion ()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SET search_path = ''
    AS $$
BEGIN
    IF NEW.discount_type = 'fixed' AND NEW.discount_amount <= 0 THEN
        RAISE EXCEPTION 'Chegirma summasi noldan katta bo‘lsin';
    END IF;
    IF cardinality(NEW.product_ids) = 0 THEN
        NEW.product_ids := ARRAY[NEW.product_id];
    END IF;
    IF cardinality(NEW.product_ids) > 100 OR EXISTS (
        SELECT
            1
        FROM
            unnest(NEW.product_ids) AS item (id)
    WHERE
        item.id IS NULL OR NOT EXISTS (
        SELECT
            1
        FROM
            public.orzu_products p
        WHERE
            p.id = item.id)) THEN
        RAISE EXCEPTION 'Aksiya uchun mavjud mahsulotlarni tanlang (100 tagacha)';
    END IF;
    NEW.product_id := NEW.product_ids[1];
    RETURN NEW;
END;
$$;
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
    WHERE (product_id = p_id
        OR p_id = ANY (product_ids))
    AND active
    AND starts_at <= now()
    AND ends_at > now();
$$;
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
                WHERE (p.id = product_id OR p.id = ANY (product_ids)) AND p.active AND c.active));
COMMIT;

