DO $$
DECLARE
  pid uuid := '691271e6-e46f-4745-8efb-200500e819f0';
  cc uuid; po uuid; amt numeric;
BEGIN
  SELECT id, cost_code_id INTO po, cc FROM public.project_purchase_orders WHERE project_id = pid AND po_number = '2026-100N-0109';
  BEGIN
    UPDATE public.project_purchase_orders SET total_amount = total_amount + 1900 WHERE id = po;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND cost_code_id = cc;
    IF amt <> 8843 THEN RAISE EXCEPTION 'amount change: %', amt; END IF;

    UPDATE public.project_purchase_orders SET status = 'pending' WHERE id = po;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND cost_code_id = cc;
    IF amt <> 5000 THEN RAISE EXCEPTION 'status change: %', amt; END IF;

    UPDATE public.projects SET budget_locked = true WHERE id = pid;
    UPDATE public.project_purchase_orders SET status = 'approved' WHERE id = po;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND cost_code_id = cc;
    IF amt <> 5000 THEN RAISE EXCEPTION 'locked moved: %', amt; END IF;

    UPDATE public.projects SET budget_locked = false WHERE id = pid;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND cost_code_id = cc;
    IF amt <> 8843 THEN RAISE EXCEPTION 'unlock: %', amt; END IF;

    RAISE EXCEPTION USING ERRCODE = 'ZZ001', MESSAGE = 'undo test changes';
  EXCEPTION WHEN SQLSTATE 'ZZ001' THEN NULL;
  END;
  SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND cost_code_id = cc;
  IF amt <> 8743 THEN RAISE EXCEPTION 'not restored: %', amt; END IF;
END $$;