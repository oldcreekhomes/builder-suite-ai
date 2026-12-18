CREATE OR REPLACE FUNCTION public.update_transaction_category(p_source_type text, p_source_id uuid, p_line_id uuid, p_account_id uuid DEFAULT NULL, p_cost_code_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE
 t text; parent_col text; s record; h record; j record; g record; a record;
 source_json jsonb; parent_json jsonb; owner uuid; job uuid; old_account uuid; new_account uuid; wip uuid; matched uuid[]; je_ids uuid[]; je_id uuid; old_cost uuid; new_lot uuid; n integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to edit categories'; END IF;
 IF (p_account_id IS NULL) = (p_cost_code_id IS NULL) THEN RAISE EXCEPTION 'Select one account or cost code'; END IF;
 CASE p_source_type
 WHEN 'credit_card' THEN t := 'credit_card_lines'; parent_col := 'credit_card_id';
 WHEN 'check' THEN t := 'check_lines'; parent_col := 'check_id';
 WHEN 'deposit' THEN t := 'deposit_lines'; parent_col := 'deposit_id';
 WHEN 'bill' THEN t := 'bill_lines'; parent_col := 'bill_id';
 WHEN 'manual' THEN t := 'journal_entry_lines'; parent_col := 'journal_entry_id';
 ELSE RAISE EXCEPTION 'Unsupported transaction type'; END CASE;
 EXECUTE format('SELECT to_jsonb(l) FROM public.%I l WHERE id=$1 AND %I=$2 FOR UPDATE',t,parent_col) INTO source_json USING p_line_id,p_source_id;
 IF source_json IS NULL THEN RAISE EXCEPTION 'Transaction line is unavailable'; END IF;
 owner := (source_json->>'owner_id')::uuid; job := (source_json->>'project_id')::uuid;
 IF owner IS DISTINCT FROM public.get_caller_tenant_id() THEN RAISE EXCEPTION 'Cannot edit another company transaction'; END IF;
 IF owner <> auth.uid() AND NOT EXISTS (SELECT 1 FROM public.users u JOIN public.user_notification_preferences p ON p.user_id=u.id WHERE u.id=auth.uid() AND u.confirmed AND (CASE WHEN p_source_type='bill' THEN p.can_edit_bills ELSE p.can_access_transactions END)) THEN RAISE EXCEPTION 'Transaction editing permission is required'; END IF;
 IF job IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=job) THEN RAISE EXCEPTION 'Job access is required'; END IF;
 IF p_source_type='manual' THEN
  SELECT to_jsonb(e) INTO parent_json FROM public.journal_entries e WHERE id=p_source_id FOR UPDATE;
 ELSE
  EXECUTE format('SELECT to_jsonb(h) FROM public.%I h WHERE id=$1 FOR UPDATE', CASE p_source_type WHEN 'credit_card' THEN 'credit_cards' WHEN 'check' THEN 'checks' WHEN 'deposit' THEN 'deposits' ELSE 'bills' END) INTO parent_json USING p_source_id;
 END IF;
 IF parent_json IS NULL OR COALESCE((parent_json->>'is_reversal')::boolean,false) OR parent_json->>'reversed_at' IS NOT NULL OR parent_json->>'reversed_by_id' IS NOT NULL THEN RAISE EXCEPTION 'Transaction is unavailable or reversed'; END IF;
 IF COALESCE((parent_json->>'reconciled')::boolean,false) OR parent_json->>'reconciliation_id' IS NOT NULL OR parent_json->>'reconciliation_date' IS NOT NULL THEN RAISE EXCEPTION 'Reconciled transactions cannot be edited'; END IF;
 IF public.is_period_closed(COALESCE((parent_json->>'entry_date')::date,(parent_json->>'transaction_date')::date,(parent_json->>'check_date')::date,(parent_json->>'deposit_date')::date,(parent_json->>'bill_date')::date),COALESCE(job,(parent_json->>'project_id')::uuid),owner) THEN RAISE EXCEPTION 'Books are closed for this transaction'; END IF;
 IF p_account_id IS NOT NULL THEN
  SELECT * INTO a FROM public.accounts WHERE id=p_account_id AND owner_id=owner AND is_active AND (project_id IS NULL OR project_id=job);
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.accounts WHERE parent_id=p_account_id AND is_active) OR EXISTS(SELECT 1 FROM public.project_account_exclusions WHERE project_id=job AND account_id=p_account_id) THEN RAISE EXCEPTION 'Select an active, available detail account'; END IF;
  new_account:=p_account_id;
 ELSE
  IF job IS NULL THEN RAISE EXCEPTION 'A job is required for a cost code'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.cost_codes WHERE id=p_cost_code_id AND owner_id=owner) THEN RAISE EXCEPTION 'Cost code is unavailable'; END IF;
  SELECT wip_account_id INTO wip FROM public.accounting_settings WHERE owner_id=owner;
  IF wip IS NULL THEN RAISE EXCEPTION 'Configure the WIP account first'; END IF;
  new_account:=wip;
 END IF;
 old_cost:=(source_json->>'cost_code_id')::uuid;
 old_account:=(source_json->>'account_id')::uuid;
 IF old_cost IS NOT NULL AND p_source_type <> 'manual' THEN
  SELECT wip_account_id INTO old_account FROM public.accounting_settings WHERE owner_id=owner;
 END IF;
 new_lot:=CASE WHEN p_cost_code_id IS NOT NULL THEN (source_json->>'lot_id')::uuid ELSE NULL END;
 IF p_source_type='manual' THEN
  je_ids:=ARRAY[p_source_id]; matched:=ARRAY[p_line_id];
 ELSE
  SELECT array_agg(id) INTO je_ids FROM public.journal_entries WHERE source_type=p_source_type AND source_id=p_source_id AND NOT COALESCE(is_reversal,false) AND reversed_at IS NULL AND reversed_by_id IS NULL;
  IF COALESCE(array_length(je_ids,1),0)=0 AND NOT (p_source_type='bill' AND parent_json->>'status'='draft') THEN RAISE EXCEPTION 'No active ledger entry found'; END IF;
  IF COALESCE(array_length(je_ids,1),0)>1 THEN RAISE EXCEPTION 'Multiple active ledger entries need review before editing'; END IF;
  IF COALESCE(array_length(je_ids,1),0)=1 THEN
   je_id:=je_ids[1];
   PERFORM 1 FROM public.journal_entries WHERE id=je_id FOR UPDATE;
   PERFORM 1 FROM public.journal_entry_lines WHERE journal_entry_id=je_id FOR UPDATE;
   SELECT array_agg(id ORDER BY line_number) INTO matched FROM public.journal_entry_lines WHERE journal_entry_id=je_id AND account_id=old_account AND cost_code_id IS NOT DISTINCT FROM old_cost AND project_id IS NOT DISTINCT FROM job AND lot_id IS NOT DISTINCT FROM (source_json->>'lot_id')::uuid AND ROUND(ABS(debit-credit),2)=ROUND(ABS((source_json->>'amount')::numeric),2);
   IF COALESCE(array_length(matched,1),0)<>1 THEN RAISE EXCEPTION 'The matching ledger allocation is ambiguous; review this transaction before editing'; END IF;
  END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM public.journal_entry_lines WHERE journal_entry_id=ANY(je_ids) AND (COALESCE(reconciled,false) OR reconciliation_id IS NOT NULL OR reconciliation_date IS NOT NULL)) THEN RAISE EXCEPTION 'Reconciled transactions cannot be edited'; END IF;
 IF p_source_type <> 'manual' THEN
  EXECUTE format('UPDATE public.%I SET account_id=$1,cost_code_id=$2,lot_id=$3,line_type=$4 WHERE id=$5',t) USING CASE WHEN p_cost_code_id IS NULL THEN p_account_id ELSE NULL END,p_cost_code_id,new_lot,CASE WHEN p_cost_code_id IS NULL THEN CASE WHEN p_source_type='deposit' THEN 'other' ELSE 'expense' END ELSE CASE WHEN p_source_type='deposit' THEN 'customer_payment' ELSE 'job_cost' END END,p_line_id;
 END IF;
 UPDATE public.journal_entry_lines SET account_id=new_account,cost_code_id=p_cost_code_id,lot_id=new_lot WHERE id=ANY(matched);
 GET DIAGNOSTICS n=ROW_COUNT;
 IF COALESCE(array_length(matched,1),0)>0 AND n<>array_length(matched,1) THEN RAISE EXCEPTION 'Ledger update was not applied'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.update_transaction_category(text,uuid,uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_transaction_category(text,uuid,uuid,uuid,uuid) TO authenticated;