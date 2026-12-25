-- Tests are open to every signed-in student.
CREATE OR REPLACE FUNCTION public.tests_unlocked_for_me()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT auth.uid() IS NOT NULL $f$;
