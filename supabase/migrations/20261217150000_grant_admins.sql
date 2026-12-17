-- Give full admin access to the owner accounts.
-- Applies now to existing confirmed accounts, and automatically when either email signs up / confirms later.
CREATE OR REPLACE FUNCTION public.grant_owner_admin_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND lower(NEW.email) IN ('docraghavwadhwa@gmail.com', 'obgpgr@gmail.com') THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.grant_owner_admin_role() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_grant_owner_admin ON auth.users;
CREATE TRIGGER on_auth_user_grant_owner_admin
  AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_owner_admin_role();

INSERT INTO public.user_roles(user_id, role)
SELECT id, 'admin' FROM auth.users
WHERE lower(email) IN ('docraghavwadhwa@gmail.com', 'obgpgr@gmail.com') AND email_confirmed_at IS NOT NULL
ON CONFLICT (user_id, role) DO NOTHING;
