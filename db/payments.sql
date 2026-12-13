-- Run after schema.sql. One row represents one $5 ad-free checkout attempt.
BEGIN;
CREATE TABLE IF NOT EXISTS public.aw_ad_payments (
  order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_key text COLLATE "C" NOT NULL REFERENCES public.aw_profiles ON DELETE CASCADE,
  live boolean NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'paid', 'refunded', 'expired')),
  checkout_id text UNIQUE,
  intent_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state IN ('paid', 'refunded')) = (intent_id IS NOT NULL)),
  CHECK (state = 'pending' OR checkout_id IS NOT NULL)
);
-- Concurrent opens across tabs and devices reuse the same order. A full
-- refund or expired Checkout Session frees the slot for a fresh purchase.
CREATE UNIQUE INDEX IF NOT EXISTS aw_ad_active
  ON public.aw_ad_payments (profile_key, live) WHERE state IN ('pending', 'paid');
REVOKE ALL ON public.aw_ad_payments FROM PUBLIC;
COMMIT;
