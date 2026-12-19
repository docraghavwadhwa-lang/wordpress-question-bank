-- niramayacare01@gmail.com is the only admin. Remove the other owner accounts and stop auto-granting them.
DROP TRIGGER IF EXISTS on_auth_user_grant_owner_admin ON auth.users;
DROP FUNCTION IF EXISTS public.grant_owner_admin_role();

DELETE FROM public.user_roles r
USING auth.users u
WHERE r.user_id = u.id
  AND r.role = 'admin'
  AND lower(u.email) <> 'niramayacare01@gmail.com';
