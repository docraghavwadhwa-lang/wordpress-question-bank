-- Support both percentage discounts and fixed rupee discounts while retaining the legacy percent column.
ALTER TABLE public.discount_coupons
  ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'percent',
  ADD COLUMN IF NOT EXISTS discount_amount_paise integer NOT NULL DEFAULT 0;
ALTER TABLE public.discount_coupons
  DROP CONSTRAINT IF EXISTS discount_coupons_discount_type_check;
ALTER TABLE public.discount_coupons
  ADD CONSTRAINT discount_coupons_discount_type_check CHECK (discount_type IN ('percent', 'fixed'));
ALTER TABLE public.discount_coupons
  DROP CONSTRAINT IF EXISTS discount_coupons_discount_amount_paise_check;
ALTER TABLE public.discount_coupons
  ADD CONSTRAINT discount_coupons_discount_amount_paise_check CHECK (discount_amount_paise >= 0);

ALTER TABLE public.payment_requests
  ADD COLUMN IF NOT EXISTS discount_amount_paise integer NOT NULL DEFAULT 0;
ALTER TABLE public.payment_requests
  DROP CONSTRAINT IF EXISTS payment_requests_discount_amount_paise_check;
ALTER TABLE public.payment_requests
  ADD CONSTRAINT payment_requests_discount_amount_paise_check CHECK (discount_amount_paise >= 0);

CREATE OR REPLACE FUNCTION public.subscription_validate() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.updated_at=now();
  IF TG_TABLE_NAME='discount_coupons' THEN
    NEW.code=upper(btrim(NEW.code));
    IF NEW.code !~ '^[A-Z0-9_-]{3,32}$' THEN
      RAISE EXCEPTION 'Use a 3–32 character coupon code';
    END IF;
    IF NEW.discount_type='percent' THEN
      IF NEW.percent<1 OR NEW.percent>100 OR NEW.discount_amount_paise<>0 THEN
        RAISE EXCEPTION 'Percentage coupons need a discount from 1 to 100 percent';
      END IF;
    ELSIF NEW.discount_type='fixed' THEN
      IF NEW.discount_amount_paise<100 OR NEW.percent<>0 THEN
        RAISE EXCEPTION 'Fixed coupons need an amount of at least ₹1';
      END IF;
    ELSE
      RAISE EXCEPTION 'Choose a valid coupon discount type';
    END IF;
  ELSIF TG_TABLE_NAME='subscriptions' THEN
    IF NEW.ends_at<=NEW.starts_at THEN RAISE EXCEPTION 'End date must follow start date'; END IF;
  ELSIF TG_TABLE_NAME='payment_requests' THEN
    IF NEW.months<1 OR NEW.months>36 OR NEW.total_paise<0 OR NEW.status NOT IN ('pending','approved','rejected') OR NEW.discount_amount_paise<0 THEN
      RAISE EXCEPTION 'Invalid payment request';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- PostgreSQL cannot change a function's table return shape with CREATE OR REPLACE.
DROP FUNCTION IF EXISTS public.quote_plan(text, integer, text);
CREATE FUNCTION public.quote_plan(_plan text,_months integer,_coupon text DEFAULT '')
RETURNS TABLE(total_paise integer, discount_percent integer, discount_amount_paise integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  p public.subscription_plans;
  c public.discount_coupons;
  amount integer;
  applied_percent integer := 0;
  applied_discount integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.device_session_active() THEN
    RAISE EXCEPTION 'Sign in on an active device to select a plan';
  END IF;
  IF NOT public.feature_enabled('checkout') AND NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'Plan purchases are currently disabled';
  END IF;
  SELECT * INTO p FROM public.subscription_plans WHERE id=_plan AND enabled;
  IF NOT FOUND OR _months NOT IN (12,24,36) OR (_months=36 AND p.price_three_year IS NULL) THEN
    RAISE EXCEPTION 'Choose a valid plan and duration';
  END IF;
  amount := CASE _months WHEN 12 THEN p.price_year WHEN 24 THEN p.price_two_year ELSE p.price_three_year END;

  IF btrim(coalesce(_coupon,''))<>'' AND upper(btrim(_coupon)) NOT IN ('AIR-PG','NIRMAYACARE') THEN
    SELECT * INTO c FROM public.discount_coupons
    WHERE code=upper(btrim(_coupon)) AND enabled;
    IF NOT FOUND THEN RAISE EXCEPTION 'The coupon you have applied is invalid'; END IF;
    IF c.discount_type='fixed' THEN
      -- Keep the checkout total at least ₹1, as required by the payment provider.
      applied_discount := least(c.discount_amount_paise, greatest(amount-100,0));
    ELSE
      applied_percent := c.percent;
      applied_discount := amount-round(amount*(100-c.percent)/100.0)::integer;
    END IF;
  END IF;
  RETURN QUERY SELECT (amount-applied_discount)::integer, applied_percent, applied_discount;
END $$;
REVOKE ALL ON FUNCTION public.quote_plan(text,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quote_plan(text,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_payment_request(_plan text,_months integer,_coupon text,_reference text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE q record; rid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(btrim(_reference))<3 OR length(_reference)>150 THEN RAISE EXCEPTION 'Enter a valid payment reference'; END IF;
  SELECT * INTO q FROM public.quote_plan(_plan,_months,_coupon);
  IF EXISTS(SELECT 1 FROM public.payment_requests WHERE user_id=auth.uid() AND status='pending' AND plan_id=_plan) THEN
    RAISE EXCEPTION 'Your payment is already awaiting verification';
  END IF;
  INSERT INTO public.payment_requests(user_id,plan_id,months,total_paise,coupon_code,discount_percent,discount_amount_paise,payment_reference)
  VALUES(auth.uid(),_plan,_months,q.total_paise,nullif(upper(btrim(_coupon)),''),q.discount_percent,q.discount_amount_paise,btrim(_reference))
  RETURNING id INTO rid;
  RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.submit_payment_request(text,integer,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_payment_request(text,integer,text,text) TO authenticated;

-- Replace the server-only reservation function with a version that records exact rupee savings.
DROP FUNCTION IF EXISTS public.reserve_cashfree_payment(uuid,text,integer,text,integer,integer,text);
CREATE FUNCTION public.reserve_cashfree_payment(_user uuid,_plan text,_months integer,_coupon text,_total integer,_discount integer,_discount_amount_paise integer,_environment text)
RETURNS SETOF public.payment_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.payment_requests;
BEGIN
  IF _environment NOT IN ('sandbox','live') OR _months NOT IN (12,24,36) OR _total<100 OR _discount<0 OR _discount>100 OR _discount_amount_paise<0 THEN
    RAISE EXCEPTION 'Invalid payment choice';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user::text||':'||_plan,0));
  SELECT * INTO r FROM public.payment_requests
  WHERE user_id=_user AND plan_id=_plan AND status='pending'
  ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    IF r.cashfree_order_id IS NULL THEN RAISE EXCEPTION 'An earlier payment for this plan is awaiting administrator review'; END IF;
    IF r.months<>_months OR r.total_paise<>_total OR r.discount_percent<>_discount OR r.discount_amount_paise<>_discount_amount_paise OR r.coupon_code IS DISTINCT FROM nullif(upper(btrim(_coupon)),'') OR r.cashfree_environment<>_environment THEN
      RAISE EXCEPTION 'A payment for a different offer is already pending. Please complete it or contact us before changing your offer';
    END IF;
    RETURN NEXT r;
    RETURN;
  END IF;
  INSERT INTO public.payment_requests(user_id,plan_id,months,total_paise,coupon_code,discount_percent,discount_amount_paise,payment_reference,cashfree_environment)
  VALUES(_user,_plan,_months,_total,nullif(upper(btrim(_coupon)),''),_discount,_discount_amount_paise,'Cashfree — awaiting payment',_environment)
  RETURNING * INTO r;
  UPDATE public.payment_requests SET cashfree_order_id='elixir_'||replace(r.id::text,'-',''),payment_reference='Cashfree elixir_'||replace(r.id::text,'-','')
  WHERE id=r.id RETURNING * INTO r;
  RETURN NEXT r;
END $$;
REVOKE ALL ON FUNCTION public.reserve_cashfree_payment(uuid,text,integer,text,integer,integer,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_cashfree_payment(uuid,text,integer,text,integer,integer,integer,text) TO service_role;
