-- Run in the Angry Words Neon database before payments.sql and push.sql.
-- Safe to rerun. The server is the only database client.
BEGIN;

CREATE TABLE IF NOT EXISTS public.aw_profiles (
  profile_key text COLLATE "C" PRIMARY KEY CHECK (profile_key ~ '^[a-f0-9]{32}$'),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 12),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_profiles_recent ON public.aw_profiles (created_at DESC, profile_key);

CREATE TABLE IF NOT EXISTS public.aw_daily_results (
  profile_key text COLLATE "C" NOT NULL REFERENCES public.aw_profiles ON DELETE CASCADE,
  day date NOT NULL,
  won boolean NOT NULL,
  guesses smallint NOT NULL CHECK (guesses BETWEEN 1 AND 6),
  points integer NOT NULL CHECK (points >= 0),
  PRIMARY KEY (profile_key, day)
);

CREATE TABLE IF NOT EXISTS public.aw_invites (
  owner_key text COLLATE "C" PRIMARY KEY REFERENCES public.aw_profiles ON DELETE CASCADE,
  code text COLLATE "C" NOT NULL UNIQUE CHECK (code ~ '^[A-F0-9]{12}$'),
  expires_at timestamptz NOT NULL
);

-- One row represents both sides. Removing a friendship is a single DELETE.
CREATE TABLE IF NOT EXISTS public.aw_friendships (
  first_key text COLLATE "C" NOT NULL REFERENCES public.aw_profiles ON DELETE CASCADE,
  second_key text COLLATE "C" NOT NULL REFERENCES public.aw_profiles ON DELETE CASCADE,
  PRIMARY KEY (first_key, second_key),
  CHECK (first_key < second_key)
);
CREATE INDEX IF NOT EXISTS aw_friendships_by_second ON public.aw_friendships (second_key);

-- One transaction for both users. Lock the two profiles in a stable order so
-- simultaneous redemptions of different codes cannot bypass the friend cap.
CREATE OR REPLACE FUNCTION public.aw_accept_invite(recipient text, supplied_code text, at_time timestamptz)
RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  sender text;
BEGIN
  SELECT owner_key INTO sender FROM public.aw_invites
    WHERE code = supplied_code AND expires_at > at_time;
  IF sender IS NULL THEN RETURN 'expired'; END IF;
  IF sender = recipient THEN RETURN 'self'; END IF;

  PERFORM profile_key FROM public.aw_profiles
    WHERE profile_key IN (sender, recipient) ORDER BY profile_key FOR UPDATE;
  -- Another redeemer may have consumed the code while we waited.
  PERFORM 1 FROM public.aw_invites
    WHERE owner_key = sender AND code = supplied_code AND expires_at > at_time FOR UPDATE;
  IF NOT FOUND THEN RETURN 'expired'; END IF;

  IF (SELECT count(*) FROM public.aw_friendships WHERE first_key = sender OR second_key = sender) >= 50
     OR (SELECT count(*) FROM public.aw_friendships WHERE first_key = recipient OR second_key = recipient) >= 50
  THEN RETURN 'full'; END IF;

  DELETE FROM public.aw_invites WHERE owner_key = sender;
  INSERT INTO public.aw_friendships (first_key, second_key)
    VALUES (least(sender COLLATE "C", recipient), greatest(sender COLLATE "C", recipient))
    ON CONFLICT DO NOTHING;
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.aw_accept_invite(text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON public.aw_profiles, public.aw_daily_results, public.aw_invites, public.aw_friendships FROM PUBLIC;
COMMIT;
