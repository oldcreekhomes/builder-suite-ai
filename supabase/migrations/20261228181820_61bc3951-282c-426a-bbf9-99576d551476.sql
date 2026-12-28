ALTER TABLE public.project_budgets
  ADD COLUMN IF NOT EXISTS bid_allocation_mode text
  CHECK (bid_allocation_mode IS NULL OR bid_allocation_mode IN ('full','per-lot'));

-- Label only lines whose saved amount already matches their bid. Others stay NULL and are never auto-changed.
WITH lots AS (
  SELECT project_id, count(*) AS n FROM public.project_lots GROUP BY 1
), m AS (
  SELECT b.id, CASE
    WHEN abs(b.quantity * b.unit_price - pb.price) < 0.02 THEN 'full'
    WHEN lots.n > 1 AND (
      abs(b.quantity * b.unit_price - trunc(pb.price / lots.n, 2)) < 0.02
      OR abs(b.quantity * b.unit_price - (pb.price - trunc(pb.price / lots.n, 2) * (lots.n - 1))) < 0.02
    ) THEN 'per-lot' END AS mode
  FROM public.project_budgets b
  JOIN public.project_bids pb ON pb.id = b.selected_bid_id
  LEFT JOIN lots ON lots.project_id = b.project_id
  WHERE b.budget_source = 'vendor-bid' AND pb.price > 0
)
UPDATE public.project_budgets b SET bid_allocation_mode = m.mode
FROM m WHERE m.id = b.id AND m.mode IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_bid_budget(_project_id uuid, _bid_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  lot_count integer;
BEGIN
  IF EXISTS (SELECT 1 FROM projects WHERE id = _project_id AND budget_locked) THEN
    RETURN;
  END IF;

  PERFORM 1 FROM project_budgets
  WHERE project_id = _project_id
    AND budget_source = 'vendor-bid'
    AND bid_allocation_mode IS NOT NULL
    AND (_bid_id IS NULL OR selected_bid_id = _bid_id)
  ORDER BY id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT greatest(count(*), 1) INTO lot_count FROM project_lots WHERE project_id = _project_id;

  UPDATE project_budgets b
  SET quantity = 1, unit_price = t.amount, updated_at = now()
  FROM (
    SELECT x.id,
      CASE
        WHEN x.bid_allocation_mode = 'full' THEN pb.price
        -- Leftover pennies go to the last lot only when every lot has its own line.
        WHEN x.siblings = lot_count AND x.rn = lot_count
          THEN pb.price - trunc(pb.price / lot_count, 2) * (lot_count - 1)
        ELSE trunc(pb.price / lot_count, 2)
      END AS amount
    FROM (
      SELECT id, selected_bid_id, bid_allocation_mode,
        count(*) OVER (PARTITION BY cost_code_id, selected_bid_id) AS siblings,
        row_number() OVER (PARTITION BY cost_code_id, selected_bid_id ORDER BY lot_id) AS rn
      FROM project_budgets
      WHERE project_id = _project_id
        AND budget_source = 'vendor-bid'
        AND bid_allocation_mode IS NOT NULL
        AND (_bid_id IS NULL OR selected_bid_id = _bid_id)
    ) x
    JOIN project_bids pb ON pb.id = x.selected_bid_id
    WHERE pb.price IS NOT NULL
  ) t
  WHERE b.id = t.id
    AND b.quantity * b.unit_price IS DISTINCT FROM t.amount;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_bid_budget(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_bid_budget_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  pid uuid;
BEGIN
  IF TG_TABLE_NAME = 'project_bids' THEN
    FOR pid IN SELECT DISTINCT project_id FROM project_budgets WHERE selected_bid_id = NEW.id LOOP
      PERFORM sync_bid_budget(pid, NEW.id);
    END LOOP;
  ELSIF TG_TABLE_NAME = 'project_lots' THEN
    PERFORM sync_bid_budget(CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END);
  ELSE
    PERFORM sync_bid_budget(NEW.id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_bid_budget_trigger() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS project_budgets_selected_bid_id_idx ON public.project_budgets (selected_bid_id);

CREATE TRIGGER sync_bid_budget_on_price
AFTER UPDATE OF price ON public.project_bids
FOR EACH ROW WHEN (OLD.price IS DISTINCT FROM NEW.price)
EXECUTE FUNCTION public.sync_bid_budget_trigger();

CREATE TRIGGER sync_bid_budget_on_lot_change
AFTER INSERT OR DELETE ON public.project_lots
FOR EACH ROW EXECUTE FUNCTION public.sync_bid_budget_trigger();

CREATE TRIGGER sync_bid_budget_on_unlock
AFTER UPDATE OF budget_locked ON public.projects
FOR EACH ROW WHEN (OLD.budget_locked AND NOT NEW.budget_locked)
EXECUTE FUNCTION public.sync_bid_budget_trigger();

-- Approved Nob Hill corrections, then a self-undoing check of the sync rules.
DO $$
DECLARE
  pid uuid := '691271e6-e46f-4745-8efb-200500e819f0';
  trim_bid uuid := '33490048-8d36-4a0e-97c8-3f938d060438';
  door_bid uuid := 'bae32936-0407-42f5-8e7c-af8708f80c3b';
  amt numeric;
BEGIN
  UPDATE public.project_budgets SET bid_allocation_mode = 'per-lot'
  WHERE project_id = pid AND selected_bid_id = trim_bid AND budget_source = 'vendor-bid';
  UPDATE public.project_budgets SET bid_allocation_mode = 'full'
  WHERE project_id = pid AND selected_bid_id = door_bid AND budget_source = 'vendor-bid';
  PERFORM public.sync_bid_budget(pid, trim_bid);
  PERFORM public.sync_bid_budget(pid, door_bid);

  SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND selected_bid_id = trim_bid;
  IF amt IS DISTINCT FROM 1821.05 THEN RAISE EXCEPTION '4400: %', amt; END IF;
  SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND selected_bid_id = door_bid;
  IF amt IS DISTINCT FROM 1725 THEN RAISE EXCEPTION '4490: %', amt; END IF;

  BEGIN
    UPDATE public.project_bids SET price = 38000 WHERE id = trim_bid;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND selected_bid_id = trim_bid;
    IF amt IS DISTINCT FROM 2000 THEN RAISE EXCEPTION 'price change: %', amt; END IF;

    UPDATE public.projects SET budget_locked = true WHERE id = pid;
    UPDATE public.project_bids SET price = 19000 WHERE id = trim_bid;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND selected_bid_id = trim_bid;
    IF amt IS DISTINCT FROM 2000 THEN RAISE EXCEPTION 'locked moved: %', amt; END IF;

    UPDATE public.projects SET budget_locked = false WHERE id = pid;
    SELECT unit_price INTO amt FROM public.project_budgets WHERE project_id = pid AND selected_bid_id = trim_bid;
    IF amt IS DISTINCT FROM 1000 THEN RAISE EXCEPTION 'unlock: %', amt; END IF;

    RAISE EXCEPTION USING ERRCODE = 'ZZ001', MESSAGE = 'undo test changes';
  EXCEPTION WHEN SQLSTATE 'ZZ001' THEN NULL;
  END;
END $$;