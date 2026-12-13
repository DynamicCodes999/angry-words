-- Run after schema.sql. A device opts in for one account at a time.
BEGIN;

CREATE TABLE IF NOT EXISTS public.aw_reminders (
  fid text COLLATE "C" PRIMARY KEY CHECK (fid ~ '^[cdef][A-Za-z0-9_-]{21}$'),
  profile_key text COLLATE "C" NOT NULL REFERENCES public.aw_profiles ON DELETE CASCADE,
  registration_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS aw_reminders_by_profile ON public.aw_reminders (profile_key);
CREATE INDEX IF NOT EXISTS aw_reminders_by_expiry ON public.aw_reminders (expires_at);

-- Keep only a daily deduplication hash after a device opts out. This prevents
-- another send on retries, including a disable/re-enable on the same day.
CREATE TABLE IF NOT EXISTS public.aw_reminder_claims (
  day date NOT NULL,
  fingerprint bytea NOT NULL,
  PRIMARY KEY (day, fingerprint)
);

REVOKE ALL ON public.aw_reminders, public.aw_reminder_claims FROM PUBLIC;
COMMIT;
