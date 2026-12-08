-- Personal coupons: sales offers locked to one student (audience = 'student').
-- Creation, checkout validation and single use already run through sales_save_offer and quote_plan.
-- This adds safe deletion of offers nobody has tried yet, and a fast lookup for a student's coupons.

CREATE INDEX IF NOT EXISTS sales_offers_student_idx
  ON public.sales_offers (audience_value) WHERE audience = 'student';

CREATE OR REPLACE FUNCTION public.sales_delete_offer(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE o public.sales_offers;
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  SELECT * INTO o FROM public.sales_offers WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This coupon no longer exists'; END IF;
  IF EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.coupon_code = o.code) THEN
    RAISE EXCEPTION 'This coupon has already been used at checkout. Pause it instead so its sales history stays intact';
  END IF;
  DELETE FROM public.sales_offers WHERE id = _id;
  INSERT INTO public.admin_audit(actor_id, action, entity, record_key, changed_fields)
  VALUES (auth.uid(), 'delete', 'sales_offers', _id::text, to_jsonb(ARRAY[o.code]));
END $fn$;
REVOKE ALL ON FUNCTION public.sales_delete_offer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sales_delete_offer(uuid) TO authenticated;
