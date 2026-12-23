BEGIN;
CREATE TABLE public.reading_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE ON UPDATE NO ACTION,
  usage_day date NOT NULL,
  kind varchar(8) NOT NULL CHECK (kind IN ('XAM','KEO')),
  request_key varchar(64) NOT NULL CHECK (request_key ~ '^[a-f0-9]{64}$'),
  status varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SUCCESS')),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  expires_at timestamptz(6) NOT NULL,
  completed_at timestamptz(6),
  CONSTRAINT reading_usage_state CHECK (
    expires_at > created_at AND
    ((status='PENDING' AND completed_at IS NULL) OR
     (status='SUCCESS' AND completed_at IS NOT NULL AND completed_at >= created_at AND completed_at < expires_at))
  ),
  CONSTRAINT reading_usage_request UNIQUE (user_id,usage_day,kind,request_key)
);
CREATE INDEX reading_usage_daily ON public.reading_usage(user_id,usage_day,status,expires_at);
ALTER TABLE public.reading_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reading_usage FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.reading_usage FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.reading_usage FROM authenticated;
  END IF;
END $$;
COMMIT;
