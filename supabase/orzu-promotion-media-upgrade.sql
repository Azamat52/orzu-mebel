BEGIN;
ALTER TABLE public.orzu_promotions
    ADD COLUMN IF NOT EXISTS image text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
COMMIT;
