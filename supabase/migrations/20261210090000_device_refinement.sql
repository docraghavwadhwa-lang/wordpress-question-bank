-- Device slots: one slot per physical device/browser, freed on sign-out or after 30 days unused.
-- 1. Signing in again on the same device (same device_id) reuses its slot instead of taking a second one.
-- 2. Slots unused for 30 days are released automatically.
-- 3. Admins can sign a student's device out from the student record.

CREATE INDEX IF NOT EXISTS account_devices_active_idx
  ON public.account_devices (user_id, device_id) WHERE revoked_at IS NULL;

CREATE OR REPLACE FUNCTION public.register_account_device(_device uuid, _name text, _replace uuid DEFAULT NULL::uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE uid uuid := auth.uid(); sid uuid := (auth.jwt()->>'session_id')::uuid; devices jsonb;
  nm text := left(coalesce(nullif(btrim(_name),''),'Device'),80);
BEGIN
  IF uid IS NULL OR sid IS NULL THEN RAISE EXCEPTION 'Sign in again to register this device'; END IF;
  PERFORM 1 FROM public.profiles WHERE id = uid FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.account_devices WHERE user_id = uid AND session_id = sid AND revoked_at IS NOT NULL) THEN
    RETURN jsonb_build_object('status','revoked');
  END IF;
  IF EXISTS (SELECT 1 FROM public.account_devices WHERE user_id = uid AND session_id = sid AND revoked_at IS NULL) THEN
    UPDATE public.account_devices SET device_name = nm WHERE user_id = uid AND session_id = sid;
    RETURN jsonb_build_object('status','active');
  END IF;
  -- Same phone/browser signing in again: its older session gives up the slot.
  UPDATE public.account_devices SET revoked_at = now()
   WHERE user_id = uid AND device_id = _device AND revoked_at IS NULL;
  -- Devices unused for 30 days no longer hold a slot.
  UPDATE public.account_devices SET revoked_at = now()
   WHERE user_id = uid AND revoked_at IS NULL AND updated_at < now() - interval '30 days';
  IF _replace IS NOT NULL THEN
    UPDATE public.account_devices SET revoked_at = now()
     WHERE user_id = uid AND session_id = _replace AND revoked_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'That device is no longer active'; END IF;
  END IF;
  IF (SELECT count(*) FROM public.account_devices WHERE user_id = uid AND revoked_at IS NULL) >= 2 THEN
    SELECT jsonb_agg(jsonb_build_object('session_id',session_id,'device_name',device_name,'updated_at',updated_at,'created_at',created_at) ORDER BY updated_at DESC)
      INTO devices FROM public.account_devices WHERE user_id = uid AND revoked_at IS NULL;
    RETURN jsonb_build_object('status','choose','devices',devices);
  END IF;
  INSERT INTO public.account_devices(user_id, session_id, device_id, device_name) VALUES (uid, sid, _device, nm);
  RETURN jsonb_build_object('status','active');
END; $function$;

CREATE OR REPLACE FUNCTION public.admin_release_device(_user uuid, _session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only admins can sign out a student device'; END IF;
  UPDATE public.account_devices SET revoked_at = now() WHERE user_id = _user AND session_id = _session AND revoked_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'That device is already signed out'; END IF;
  INSERT INTO public.admin_audit(actor_id, action, entity, record_key, changed_fields)
  VALUES (auth.uid(), 'delete', 'account_devices', _user::text || ':' || _session::text, to_jsonb(ARRAY['revoked_at']));
END $fn$;
REVOKE ALL ON FUNCTION public.admin_release_device(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_release_device(uuid, uuid) TO authenticated;

-- One-time tidy-up: where one device holds two slots, keep only its most recent session.
UPDATE public.account_devices d SET revoked_at = now()
 WHERE d.revoked_at IS NULL AND EXISTS (
   SELECT 1 FROM public.account_devices n
    WHERE n.user_id = d.user_id AND n.device_id = d.device_id AND n.revoked_at IS NULL
      AND (n.updated_at, n.session_id::text) > (d.updated_at, d.session_id::text));
