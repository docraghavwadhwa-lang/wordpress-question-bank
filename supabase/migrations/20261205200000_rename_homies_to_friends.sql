-- Rename "Homies" to "Friends" in notifications sent by the database.
-- Same function bodies as 20261128050000, with only the wording and link changed.

CREATE OR REPLACE FUNCTION public.send_buddy_request(target_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req_id uuid;
  v_sender_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.device_session_active() THEN
    RAISE EXCEPTION 'Device session inactive';
  END IF;
  IF v_uid = target_user_id THEN
    RAISE EXCEPTION 'Cannot add yourself as a buddy';
  END IF;

  INSERT INTO public.buddies (requester_id, recipient_id, status)
  VALUES (v_uid, target_user_id, 'pending')
  ON CONFLICT (requester_id, recipient_id)
  DO UPDATE SET status = CASE WHEN buddies.status = 'declined' THEN 'pending' ELSE buddies.status END,
                updated_at = now()
  RETURNING id INTO v_req_id;

  -- Lookup sender display name
  SELECT coalesce(nullif(btrim(full_name), ''), nullif(btrim(handle), ''), 'A fellow doctor')
  INTO v_sender_name
  FROM public.profiles
  WHERE id = v_uid;

  -- Insert notification for recipient
  INSERT INTO public.notifications (created_by, recipient_id, title, message, type, link)
  VALUES (
    v_uid,
    target_user_id,
    '🤝 New Friend Request!',
    '✨ ' || coalesce(v_sender_name, 'A fellow doctor') || ' wants to lock in and study together! Tap to accept and keep each other accountable 🎯',
    'direct',
    '/friends'
  );

  RETURN v_req_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_buddy_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.send_study_together_invite(p_group_id uuid, p_target_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sender_name text;
  v_group_name text;
  v_code text;
  v_invite_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.device_session_active() THEN
    RAISE EXCEPTION 'Device session inactive';
  END IF;
  IF v_uid = p_target_user_id THEN
    RAISE EXCEPTION 'Cannot invite yourself';
  END IF;

  SELECT name, invite_code INTO v_group_name, v_code FROM public.study_groups WHERE id = p_group_id;
  IF v_code IS NULL THEN
    RAISE EXCEPTION 'Study room not found';
  END IF;

  SELECT coalesce(nullif(btrim(full_name), ''), nullif(btrim(handle), ''), 'Your Friend')
  INTO v_sender_name
  FROM public.profiles
  WHERE id = v_uid;

  -- Insert record into study_together_invites
  INSERT INTO public.study_together_invites (group_id, group_code, group_name, inviter_id, recipient_id, status)
  VALUES (p_group_id, v_code, v_group_name, v_uid, p_target_user_id, 'pending')
  RETURNING id INTO v_invite_id;

  -- Insert notification into notifications bell for recipient
  INSERT INTO public.notifications (created_by, recipient_id, title, message, type, link)
  VALUES (
    v_uid,
    p_target_user_id,
    '👥 Study Together Invitation',
    'Your friend ' || coalesce(v_sender_name, 'A doctor') || ' has invited you to Study Together.',
    'direct',
    '/friends'
  );

  RETURN v_invite_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_study_together_invite(uuid, uuid) TO authenticated;

-- Point notifications already sent at the new page and wording (old /homies links also redirect in the app).
UPDATE public.notifications SET link = '/friends' WHERE link = '/homies';
UPDATE public.notifications SET title = replace(title, 'New Homie Request', 'New Friend Request') WHERE title LIKE '%Homie%';
UPDATE public.notifications
SET message = replace(replace(replace(message, 'Your Homie ', 'Your friend '), 'You are now Homies!', 'You are now Friends!'), 'add your Homies', 'add your Friends')
WHERE message LIKE '%Homie%';
