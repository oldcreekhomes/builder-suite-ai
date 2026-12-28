ALTER TABLE public.project_budgets
  ADD COLUMN IF NOT EXISTS po_allocation_mode text
  CHECK (po_allocation_mode IS NULL OR po_allocation_mode IN ('full','per-lot'));

-- Label existing PO-sourced lines by whichever amount they were saved closest to.
WITH po AS (
  SELECT project_id, cost_code_id, sum(total_amount) AS total
  FROM public.project_purchase_orders WHERE status = 'approved' GROUP BY 1, 2
), lots AS (
  SELECT project_id, count(*) AS n FROM public.project_lots GROUP BY 1
)
UPDATE public.project_budgets b
SET po_allocation_mode = CASE
  WHEN lots.n > 1 AND abs(b.quantity * b.unit_price - po.total / lots.n) < abs(b.quantity * b.unit_price - po.total)
  THEN 'per-lot' ELSE 'full' END
FROM po JOIN lots ON lots.project_id = po.project_id
WHERE b.budget_source = 'purchase-orders'
  AND b.project_id = po.project_id AND b.cost_code_id = po.cost_code_id;

CREATE OR REPLACE FUNCTION public.sync_po_budget(_project_id uuid, _cost_code_id uuid DEFAULT NULL)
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

  -- Serialize concurrent purchase order changes so the later one sees both.
  PERFORM 1 FROM project_budgets
  WHERE project_id = _project_id
    AND budget_source = 'purchase-orders'
    AND (_cost_code_id IS NULL OR cost_code_id = _cost_code_id)
  ORDER BY id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT greatest(count(*), 1) INTO lot_count FROM project_lots WHERE project_id = _project_id;

  UPDATE project_budgets b
  SET quantity = 1, unit_price = t.amount, updated_at = now()
  FROM (
    SELECT x.id,
      CASE WHEN x.po_allocation_mode = 'per-lot' THEN trunc(po.total / lot_count, 2) ELSE po.total END AS amount
    FROM project_budgets x
    JOIN (
      SELECT cost_code_id, sum(total_amount) AS total
      FROM project_purchase_orders
      WHERE project_id = _project_id AND status = 'approved'
      GROUP BY cost_code_id
    ) po ON po.cost_code_id = x.cost_code_id
    WHERE x.project_id = _project_id
      AND x.budget_source = 'purchase-orders'
      AND x.po_allocation_mode IS NOT NULL
      AND (_cost_code_id IS NULL OR x.cost_code_id = _cost_code_id)
  ) t
  WHERE b.id = t.id
    AND (b.quantity IS DISTINCT FROM 1 OR b.unit_price IS DISTINCT FROM t.amount);
END;
$$;
REVOKE ALL ON FUNCTION public.sync_po_budget(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_po_budget_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'project_purchase_orders' THEN
    IF TG_OP <> 'INSERT' THEN
      PERFORM sync_po_budget(OLD.project_id, OLD.cost_code_id);
    END IF;
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND (NEW.project_id, NEW.cost_code_id) IS DISTINCT FROM (OLD.project_id, OLD.cost_code_id)) THEN
      PERFORM sync_po_budget(NEW.project_id, NEW.cost_code_id);
    END IF;
  ELSIF TG_TABLE_NAME = 'project_lots' THEN
    PERFORM sync_po_budget(CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END);
  ELSE
    PERFORM sync_po_budget(NEW.id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_po_budget_trigger() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER sync_po_budget_on_po_write
AFTER INSERT OR DELETE OR UPDATE OF total_amount, status, cost_code_id, project_id
ON public.project_purchase_orders
FOR EACH ROW EXECUTE FUNCTION public.sync_po_budget_trigger();

CREATE TRIGGER sync_po_budget_on_lot_change
AFTER INSERT OR DELETE ON public.project_lots
FOR EACH ROW EXECUTE FUNCTION public.sync_po_budget_trigger();

CREATE TRIGGER sync_po_budget_on_unlock
AFTER UPDATE OF budget_locked ON public.projects
FOR EACH ROW WHEN (OLD.budget_locked AND NOT NEW.budget_locked)
EXECUTE FUNCTION public.sync_po_budget_trigger();