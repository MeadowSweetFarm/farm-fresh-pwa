-- Farm Fresh Montana — Server-Side Login RPC & Settings Secret Column Lock-Down
-- Date: 2026-12-23
-- Idempotent migration: safe to re-run in Supabase SQL Editor.
-- No hardcoded credentials or secrets.

CREATE OR REPLACE FUNCTION public.verify_ffm_login(
  p_role text,
  p_email text,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := lower(trim(coalesce(p_role, '')));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_rec record;
BEGIN
  IF v_email = '' OR coalesce(p_password, '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Email and password are required');
  END IF;

  IF v_role = 'admin' THEN
    SELECT name, email, password_hash
      INTO v_rec
      FROM public.settings
     WHERE lower(trim(coalesce(email, ''))) = v_email
     LIMIT 1;

    IF NOT FOUND OR v_rec.password_hash IS DISTINCT FROM p_password THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Invalid admin credentials');
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'user', jsonb_build_object(
        'id', 1,
        'name', coalesce(v_rec.name, 'Admin'),
        'email', v_rec.email,
        'role', 'admin'
      )
    );
  ELSIF v_role = 'producer' THEN
    SELECT id, name, email, phone, password_hash, coalesce(suspended, false) AS suspended
      INTO v_rec
      FROM public.vendors
     WHERE lower(trim(coalesce(email, ''))) = v_email
     LIMIT 1;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Producer not found');
    END IF;
    IF v_rec.suspended THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Account suspended');
    END IF;
    IF v_rec.password_hash IS DISTINCT FROM p_password THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Wrong password');
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'user', jsonb_build_object(
        'id', v_rec.id,
        'name', v_rec.name,
        'email', v_rec.email,
        'phone', v_rec.phone,
        'role', 'producer'
      )
    );
  ELSIF v_role = 'location' THEN
    SELECT id, name, email, password_hash
      INTO v_rec
      FROM public.locations
     WHERE lower(trim(coalesce(email, ''))) = v_email
     LIMIT 1;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Location not found');
    END IF;
    IF v_rec.password_hash IS DISTINCT FROM p_password THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Wrong password');
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'user', jsonb_build_object(
        'id', v_rec.id,
        'name', v_rec.name,
        'email', v_rec.email,
        'role', 'location'
      )
    );
  ELSIF v_role = 'customer' THEN
    SELECT id, name, email, phone, password_hash
      INTO v_rec
      FROM public.customers
     WHERE lower(trim(coalesce(email, ''))) = v_email
     LIMIT 1;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Customer not found');
    END IF;
    IF v_rec.password_hash IS DISTINCT FROM p_password THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Wrong password');
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'user', jsonb_build_object(
        'id', v_rec.id,
        'name', v_rec.name,
        'email', v_rec.email,
        'phone', v_rec.phone,
        'role', 'customer'
      )
    );
  ELSE
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid role');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_ffm_login(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_ffm_login(text, text, text) TO anon, authenticated;

-- Revoke anon SELECT on settings.password_hash while keeping non-secret settings readable
REVOKE SELECT ON public.settings FROM anon;
GRANT SELECT (key, value, email, name) ON public.settings TO anon;
