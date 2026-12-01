ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS show_in_cash_position boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.get_project_cash_position(p_days integer)
 RETURNS TABLE(project_id uuid, address text, account_id uuid, account_code text, account_name text, bank_balance numeric, approved_due numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH t AS (SELECT public.get_caller_tenant_id() AS tid),
  def AS (
    SELECT a.id FROM public.accounts a, t
    WHERE a.owner_id = t.tid AND a.subtype = 'bank' AND COALESCE(a.is_active, true)
    ORDER BY COALESCE(a.is_default_bank,false) DESC, a.code LIMIT 1
  ),
  p AS (
    SELECT pr.id, pr.address,
      COALESCE((SELECT pdba.account_id FROM public.project_default_bank_accounts pdba WHERE pdba.project_id = pr.id LIMIT 1), (SELECT id FROM def)) AS acct
    FROM public.projects pr, t
    WHERE pr.owner_id = t.tid
      AND pr.show_in_cash_position
      AND (
        COALESCE(pr.status,'') NOT IN ('Completed','Permanently Closed')
        OR EXISTS (
          SELECT 1 FROM public.bills b
          WHERE b.project_id = pr.id AND b.status = 'posted' AND b.archived_at IS NULL
            AND round(b.total_amount - COALESCE(b.amount_paid,0), 2) > 0
        )
      )
  )
  SELECT p.id, p.address, a.id, a.code,
    COALESCE((SELECT o.display_name FROM public.project_account_overrides o WHERE o.project_id = p.id AND o.account_id = a.id LIMIT 1), a.name),
    COALESCE((SELECT SUM(jel.debit - jel.credit) FROM public.journal_entry_lines jel
              WHERE jel.account_id = p.acct AND jel.project_id = p.id), 0)::numeric,
    COALESCE((SELECT SUM(GREATEST(b.total_amount - COALESCE(b.amount_paid,0),0)) FROM public.bills b
              WHERE b.project_id = p.id AND b.status = 'posted' AND b.archived_at IS NULL
                AND b.due_date IS NOT NULL AND b.due_date <= CURRENT_DATE + p_days), 0)::numeric
  FROM p LEFT JOIN public.accounts a ON a.id = p.acct
  ORDER BY p.address;
$function$;

CREATE OR REPLACE FUNCTION public.set_project_banking(p_project_id uuid, p_show boolean, p_bank_account_row_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_tid uuid := public.get_caller_tenant_id(); v_acct uuid;
BEGIN
  IF v_tid IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_notification_preferences
      WHERE user_id = auth.uid() AND can_connect_bank_accounts) THEN
    RAISE EXCEPTION 'You do not have Manage Banking access';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.projects WHERE id = p_project_id AND owner_id = v_tid) THEN
    RAISE EXCEPTION 'Project not found';
  END IF;
  UPDATE public.projects SET show_in_cash_position = p_show WHERE id = p_project_id;

  SELECT COALESCE(
    (SELECT account_id FROM public.project_default_bank_accounts WHERE project_id = p_project_id LIMIT 1),
    (SELECT id FROM public.accounts WHERE owner_id = v_tid AND subtype = 'bank' AND COALESCE(is_active,true)
      ORDER BY COALESCE(is_default_bank,false) DESC, code LIMIT 1)) INTO v_acct;

  UPDATE public.bank_connection_accounts SET project_id = NULL, account_id = NULL, updated_at = now()
   WHERE owner_id = v_tid AND project_id = p_project_id
     AND (p_bank_account_row_id IS NULL OR id <> p_bank_account_row_id);

  IF p_bank_account_row_id IS NOT NULL THEN
    UPDATE public.bank_connection_accounts SET project_id = p_project_id, account_id = v_acct, updated_at = now()
     WHERE id = p_bank_account_row_id AND owner_id = v_tid;
    IF NOT FOUND THEN RAISE EXCEPTION 'Bank account not found'; END IF;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.set_project_banking(uuid, boolean, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_project_banking(uuid, boolean, uuid) TO authenticated;