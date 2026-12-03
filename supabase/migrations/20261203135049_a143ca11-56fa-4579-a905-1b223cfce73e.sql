ALTER TABLE public.bills
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejected_by uuid,
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz;

CREATE OR REPLACE FUNCTION public.stamp_bill_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'posted' AND (TG_OP = 'INSERT' OR OLD.status IN ('draft','void')) THEN
      NEW.approved_by := COALESCE(auth.uid(), NEW.approved_by);
      NEW.approved_at := now();
    ELSIF NEW.status = 'void' THEN
      NEW.rejected_by := COALESCE(auth.uid(), NEW.rejected_by);
      NEW.rejected_at := now();
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS stamp_bill_approval_trg ON public.bills;
CREATE TRIGGER stamp_bill_approval_trg BEFORE INSERT OR UPDATE OF status ON public.bills
FOR EACH ROW EXECUTE FUNCTION public.stamp_bill_approval();

ALTER TABLE public.bills DISABLE TRIGGER stamp_bill_approval_trg;
UPDATE public.bills SET approved_by = COALESCE(updated_by, created_by), approved_at = updated_at
  WHERE status = 'posted' AND approved_by IS NULL;
UPDATE public.bills SET rejected_by = COALESCE(updated_by, created_by), rejected_at = updated_at
  WHERE status = 'void' AND rejected_by IS NULL;
ALTER TABLE public.bills ENABLE TRIGGER stamp_bill_approval_trg;