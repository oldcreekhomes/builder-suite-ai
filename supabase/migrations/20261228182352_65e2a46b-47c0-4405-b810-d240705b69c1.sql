-- 1. Locked job(s): freeze amounts that were still being read live from the bid, at exactly what is displayed today.
UPDATE public.project_budgets b
SET budget_source = 'vendor-bid', quantity = 1, unit_price = pb.price, bid_allocation_mode = 'full'
FROM public.project_bids pb, public.projects p
WHERE pb.id = b.selected_bid_id AND p.id = b.project_id AND p.budget_locked AND pb.price > 0
  AND (b.budget_source IS NULL
    OR (b.budget_source = 'vendor-bid' AND NOT (coalesce(b.quantity,0) > 0 AND coalesce(b.unit_price,0) > 0)));

-- 2. Lines saved as an exact per-lot share but missing their source, so the full bid was displayed.
UPDATE public.project_budgets b
SET budget_source = 'vendor-bid', bid_allocation_mode = 'per-lot'
FROM public.project_bids pb, public.projects p
WHERE pb.id = b.selected_bid_id AND p.id = b.project_id AND NOT p.budget_locked
  AND b.budget_source IS NULL AND pb.price > 0
  AND (SELECT count(*) FROM public.project_lots l WHERE l.project_id = b.project_id) > 1
  AND abs(b.quantity * b.unit_price - pb.price / (SELECT count(*) FROM public.project_lots l WHERE l.project_id = b.project_id)) < 0.1;

-- 3. Remaining unlabelled lines are one-house jobs, or 103 E Oxford where the bids were billed in full to the one budgeted lot.
UPDATE public.project_budgets b SET bid_allocation_mode = 'full'
FROM public.project_bids pb
WHERE pb.id = b.selected_bid_id AND pb.price > 0
  AND b.budget_source = 'vendor-bid' AND b.bid_allocation_mode IS NULL;

-- 4. Correct all unlocked jobs (both functions skip locked ones).
DO $$
DECLARE pid uuid;
BEGIN
  FOR pid IN SELECT id FROM public.projects LOOP
    PERFORM public.sync_bid_budget(pid);
    PERFORM public.sync_po_budget(pid);
  END LOOP;
END $$;

-- 5. The existing lock policies are permissive, so other policies override them. Enforce the lock with a clear error.
-- Runs as the caller: only app users are blocked, internal maintenance and foreign-key cleanup are not.
CREATE OR REPLACE FUNCTION public.guard_locked_budget()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  r jsonb;
  pids uuid[] := '{}';
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    FOREACH r IN ARRAY CASE TG_OP
      WHEN 'INSERT' THEN ARRAY[to_jsonb(NEW)]
      WHEN 'DELETE' THEN ARRAY[to_jsonb(OLD)]
      ELSE ARRAY[to_jsonb(OLD), to_jsonb(NEW)] END
    LOOP
      IF TG_TABLE_NAME = 'budget_subcategory_selections' THEN
        pids := pids || ARRAY(SELECT project_id FROM project_budgets WHERE id = (r->>'project_budget_id')::uuid);
      ELSE
        pids := pids || (r->>'project_id')::uuid;
      END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM projects WHERE id = ANY(pids) AND budget_locked) THEN
      RAISE EXCEPTION 'This budget is locked. Unlock it before making changes.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER a_guard_locked_budget BEFORE INSERT OR UPDATE OR DELETE ON public.project_budgets
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_budget();
CREATE TRIGGER a_guard_locked_budget BEFORE INSERT OR UPDATE OR DELETE ON public.project_budget_manual_lines
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_budget();
CREATE TRIGGER a_guard_locked_budget BEFORE INSERT OR UPDATE OR DELETE ON public.budget_subcategory_selections
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_budget();

-- 6. Self-undoing check as a real owner: a locked budget refuses edits, an unlocked one accepts them.
DO $$
DECLARE
  own uuid; locked_row uuid; open_row uuid; n integer; blocked boolean := false;
BEGIN
  SELECT p.owner_id, b.id INTO own, locked_row FROM public.projects p JOIN public.project_budgets b ON b.project_id = p.id WHERE p.budget_locked LIMIT 1;
  SELECT b.id INTO open_row FROM public.projects p JOIN public.project_budgets b ON b.project_id = p.id WHERE NOT p.budget_locked AND p.owner_id = own LIMIT 1;
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    BEGIN
      UPDATE public.project_budgets SET unit_price = 1 WHERE id = locked_row;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN blocked := true;
    END;
    IF NOT blocked THEN RAISE EXCEPTION 'locked budget accepted a change' USING ERRCODE = 'ZZ002'; END IF;
    UPDATE public.project_budgets SET unit_price = 1 WHERE id = open_row;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN RAISE EXCEPTION 'unlocked budget refused a change' USING ERRCODE = 'ZZ002'; END IF;
    RAISE EXCEPTION USING ERRCODE = 'ZZ001', MESSAGE = 'undo test changes';
  EXCEPTION WHEN SQLSTATE 'ZZ001' THEN NULL;
  END;
END $$;