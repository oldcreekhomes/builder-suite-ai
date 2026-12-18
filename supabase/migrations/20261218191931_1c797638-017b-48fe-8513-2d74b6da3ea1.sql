CREATE OR REPLACE FUNCTION public.update_register_field(p_source_type text,p_source_id uuid,p_line_id uuid,p_field text,p_value text,p_expected text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE t text; lt text; pc text; dc text; nc text; h jsonb; s jsonb; owner uuid; job uuid; je uuid; ids uuid[]; matches uuid[]; target uuid; offset_id uuid; old_account uuid; old_cost uuid; amount_old numeric; amount_new numeric; delta numeric; total numeric; d date; current_value text; n integer; cnt integer; rank_n integer; g record; off record; uname text; memo_new text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to edit transactions'; END IF;
 IF p_field NOT IN ('date','name','description','amount') OR p_value IS NULL THEN RAISE EXCEPTION 'Invalid edit'; END IF;
 CASE p_source_type
 WHEN 'credit_card' THEN t:='credit_cards';lt:='credit_card_lines';pc:='credit_card_id';dc:='transaction_date';nc:='vendor';
 WHEN 'check' THEN t:='checks';lt:='check_lines';pc:='check_id';dc:='check_date';nc:='pay_to';
 WHEN 'deposit' THEN t:='deposits';lt:='deposit_lines';pc:='deposit_id';dc:='deposit_date';nc:='company_name';
 WHEN 'bill' THEN t:='bills';lt:='bill_lines';pc:='bill_id';dc:='bill_date';nc:='vendor_id';
 WHEN 'manual' THEN t:='journal_entries';lt:='journal_entry_lines';pc:='journal_entry_id';dc:='entry_date';nc:='description';
 ELSE RAISE EXCEPTION 'Payment edits must use the payment editor to preserve bill allocations'; END CASE;
 EXECUTE format('SELECT to_jsonb(h) FROM public.%I h WHERE id=$1 FOR UPDATE',t) INTO h USING p_source_id;
 IF h IS NULL THEN RAISE EXCEPTION 'Transaction is unavailable'; END IF;
 owner:=(h->>'owner_id')::uuid;job:=(h->>'project_id')::uuid;
 IF owner IS DISTINCT FROM public.get_caller_tenant_id() THEN RAISE EXCEPTION 'Cannot edit another company transaction'; END IF;
 IF owner<>auth.uid() AND NOT EXISTS(SELECT 1 FROM public.users u JOIN public.user_notification_preferences p ON p.user_id=u.id WHERE u.id=auth.uid() AND u.confirmed AND (CASE WHEN p_source_type='bill' THEN p.can_edit_bills ELSE p.can_access_transactions END)) THEN RAISE EXCEPTION 'Transaction editing permission is required'; END IF;
 IF COALESCE((h->>'is_reversal')::boolean,false) OR h->>'reversed_at' IS NOT NULL OR h->>'reversed_by_id' IS NOT NULL THEN RAISE EXCEPTION 'Reversed transactions cannot be edited'; END IF;
 IF COALESCE((h->>'reconciled')::boolean,false) OR h->>'reconciliation_id' IS NOT NULL OR h->>'reconciliation_date' IS NOT NULL THEN RAISE EXCEPTION 'Reconciled transactions cannot be edited'; END IF;
 IF job IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=job) THEN RAISE EXCEPTION 'Job access is required'; END IF;
 IF public.is_period_closed((h->>dc)::date,job,owner) THEN RAISE EXCEPTION 'Books are closed for this transaction'; END IF;
 EXECUTE format('SELECT to_jsonb(l) FROM public.%I l WHERE id=$1 AND %I=$2 FOR UPDATE',lt,pc) INTO s USING p_line_id,p_source_id;
 IF s IS NULL THEN RAISE EXCEPTION 'Allocation is unavailable'; END IF;
 IF (s->>'project_id') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM projects WHERE id=(s->>'project_id')::uuid) THEN RAISE EXCEPTION 'Job access is required'; END IF;
 IF public.is_period_closed((h->>dc)::date,(s->>'project_id')::uuid,owner) THEN RAISE EXCEPTION 'Books are closed for this allocation'; END IF;
 IF p_source_type='manual' THEN ids:=ARRAY[p_source_id]; ELSE SELECT array_agg(id) INTO ids FROM journal_entries WHERE source_type=p_source_type AND source_id=p_source_id AND NOT COALESCE(is_reversal,false) AND reversed_at IS NULL AND reversed_by_id IS NULL; END IF;
 IF COALESCE(array_length(ids,1),0)<>1 THEN RAISE EXCEPTION 'This transaction needs an accounting review before inline editing'; END IF; je:=ids[1];
 PERFORM 1 FROM journal_entries WHERE id=je FOR UPDATE;
 PERFORM 1 FROM journal_entry_lines WHERE journal_entry_id=je FOR UPDATE;
 IF EXISTS(SELECT 1 FROM journal_entry_lines WHERE journal_entry_id=je AND (reconciled OR reconciliation_id IS NOT NULL OR reconciliation_date IS NOT NULL)) THEN RAISE EXCEPTION 'Reconciled transactions cannot be edited'; END IF;
 IF EXISTS(SELECT 1 FROM journal_entry_lines l JOIN journal_entries e ON e.id=l.journal_entry_id WHERE e.id=je AND (public.is_period_closed(e.entry_date,l.project_id,owner) OR (l.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM projects WHERE id=l.project_id)))) THEN RAISE EXCEPTION 'A transaction allocation is closed or unavailable'; END IF;
 current_value:=CASE p_field WHEN 'date' THEN h->>dc WHEN 'name' THEN h->>nc WHEN 'description' THEN s->>'memo' ELSE CASE WHEN p_source_type='manual' THEN abs((s->>'debit')::numeric-(s->>'credit')::numeric)::text ELSE s->>'amount' END END;
 IF p_field='amount' THEN
  IF current_value::numeric IS DISTINCT FROM p_expected::numeric THEN RAISE EXCEPTION 'Amount changed since opening. Reopen the cell and try again'; END IF;
 ELSE IF COALESCE(current_value,'') IS DISTINCT FROM COALESCE(p_expected,'') THEN RAISE EXCEPTION 'Transaction changed since opening. Reopen the cell and try again'; END IF; END IF;
 IF p_field='date' THEN
  d:=p_value::date;
  IF EXISTS(SELECT 1 FROM journal_entry_lines WHERE journal_entry_id=je AND public.is_period_closed(d,project_id,owner)) OR public.is_period_closed(d,job,owner) THEN RAISE EXCEPTION 'The new date is in closed books'; END IF;
  EXECUTE format('UPDATE public.%I SET %I=$1 WHERE id=$2',t,dc) USING d,p_source_id;
  UPDATE journal_entries SET entry_date=d WHERE id=je;
 ELSIF p_field='name' THEN
  IF btrim(p_value)='' THEN RAISE EXCEPTION 'Name is required'; END IF;
  IF p_source_type='bill' THEN
   IF NOT EXISTS(SELECT 1 FROM companies WHERE id=p_value::uuid AND home_builder_id=owner) THEN RAISE EXCEPTION 'Choose a vendor from your company'; END IF;
   UPDATE bills SET vendor_id=p_value::uuid WHERE id=p_source_id;
  ELSIF p_source_type='deposit' THEN UPDATE deposits SET company_name=btrim(p_value),company_id=NULL WHERE id=p_source_id;
  ELSE EXECUTE format('UPDATE public.%I SET %I=$1 WHERE id=$2',t,nc) USING btrim(p_value),p_source_id; END IF;
 ELSIF p_field IN ('description','amount') THEN
  old_account:=(s->>'account_id')::uuid;old_cost:=(s->>'cost_code_id')::uuid;
  IF old_cost IS NOT NULL AND p_source_type<>'manual' THEN SELECT wip_account_id INTO old_account FROM accounting_settings WHERE owner_id=owner; END IF;
  amount_old:=CASE WHEN p_source_type='manual' THEN abs((s->>'debit')::numeric-(s->>'credit')::numeric) ELSE (s->>'amount')::numeric END;
  IF p_source_type='manual' THEN target:=p_line_id;
  ELSE
   SELECT array_agg(id ORDER BY line_number,id) INTO matches FROM journal_entry_lines WHERE journal_entry_id=je AND account_id=old_account AND cost_code_id IS NOT DISTINCT FROM old_cost AND project_id IS NOT DISTINCT FROM (s->>'project_id')::uuid AND lot_id IS NOT DISTINCT FROM (s->>'lot_id')::uuid AND round(abs(debit-credit),2)=round(abs(amount_old),2);
   IF COALESCE(array_length(matches,1),0)>1 THEN
    EXECUTE format('SELECT count(*),count(*) FILTER(WHERE (line_number,id)<=($1,$2)) FROM public.%I WHERE %I=$3 AND cost_code_id IS NOT DISTINCT FROM $4 AND ($4 IS NOT NULL OR account_id=$5) AND project_id IS NOT DISTINCT FROM $6 AND lot_id IS NOT DISTINCT FROM $7 AND round(abs(amount),2)=$8',lt,pc) INTO cnt,rank_n USING (s->>'line_number')::integer,p_line_id,p_source_id,old_cost,old_account,(s->>'project_id')::uuid,(s->>'lot_id')::uuid,round(abs(amount_old),2);
    IF cnt=array_length(matches,1) THEN matches:=ARRAY[matches[rank_n]]; END IF;
   END IF;
   IF COALESCE(array_length(matches,1),0)<>1 THEN RAISE EXCEPTION 'Matching ledger allocation is ambiguous'; END IF;target:=matches[1];
  END IF;
  IF p_field='description' THEN
   IF btrim(p_value)='' THEN RAISE EXCEPTION 'Description is required'; END IF;
   SELECT COALESCE(NULLIF(btrim(first_name||' '||last_name),''),email,'User') INTO uname FROM users WHERE id=auth.uid();
   memo_new:=COALESCE(uname,'User')||' | '||to_char(current_date,'MM/DD/YYYY')||': '||btrim(p_value)||CASE WHEN COALESCE(s->>'memo','')<>'' THEN E'\n\n'||(s->>'memo') ELSE '' END;
   EXECUTE format('UPDATE public.%I SET memo=$1 WHERE id=$2',lt) USING memo_new,p_line_id;
   -- The register reads the bank/card memo for the row, while split detail history stays on its own line.
   UPDATE journal_entry_lines SET memo=CASE WHEN p_source_type='manual' THEN memo_new ELSE btrim(p_value) END WHERE id=target;
   IF p_source_type<>'manual' THEN UPDATE journal_entry_lines SET memo=btrim(p_value) WHERE journal_entry_id=je AND account_id=(CASE p_source_type WHEN 'credit_card' THEN (h->>'credit_card_account_id')::uuid WHEN 'check' THEN (h->>'bank_account_id')::uuid WHEN 'deposit' THEN (h->>'bank_account_id')::uuid ELSE NULL END); END IF;
  ELSE
   amount_new:=p_value::numeric;
   IF amount_new<=0 OR amount_new<>round(amount_new,2) OR amount_new>999999999 THEN RAISE EXCEPTION 'Enter a positive amount with at most two decimal places'; END IF;
   IF p_source_type='bill' AND (COALESCE((h->>'amount_paid')::numeric,0)<>0 OR EXISTS(SELECT 1 FROM bill_payment_allocations WHERE bill_id=p_source_id)) THEN RAISE EXCEPTION 'Paid bills must be adjusted through the bill editor'; END IF;
   IF (SELECT round(sum(debit-credit),2) FROM journal_entry_lines WHERE journal_entry_id=je)<>0 THEN RAISE EXCEPTION 'The entry must balance before editing'; END IF;
   SELECT * INTO g FROM journal_entry_lines WHERE id=target;
   IF p_source_type='manual' THEN
    SELECT array_agg(id) INTO matches FROM journal_entry_lines WHERE journal_entry_id=je AND id<>target AND ((g.debit>0 AND credit>0) OR (g.credit>0 AND debit>0));
   ELSE
    old_account:=CASE p_source_type WHEN 'credit_card' THEN (h->>'credit_card_account_id')::uuid WHEN 'check' THEN (h->>'bank_account_id')::uuid WHEN 'deposit' THEN (h->>'bank_account_id')::uuid ELSE (SELECT ap_account_id FROM accounting_settings WHERE owner_id=owner) END;
    SELECT array_agg(id) INTO matches FROM journal_entry_lines WHERE journal_entry_id=je AND id<>target AND account_id=old_account AND cost_code_id IS NULL AND ((g.debit>0 AND credit>0) OR (g.credit>0 AND debit>0));
   END IF;
   IF COALESCE(array_length(matches,1),0)<>1 THEN RAISE EXCEPTION 'Choose a balanced adjustment in the full editor for this multi-offset entry'; END IF;offset_id:=matches[1];
   SELECT * INTO off FROM journal_entry_lines WHERE id=offset_id;delta:=amount_new-abs(g.debit-g.credit);
   IF abs(off.debit-off.credit)+delta<=0 THEN RAISE EXCEPTION 'This amount would reverse the balancing allocation'; END IF;
   IF p_source_type='bill' THEN
    IF COALESCE((s->>'quantity')::numeric,0)=0 THEN RAISE EXCEPTION 'Use the bill editor for a zero-quantity line'; END IF;
    UPDATE bill_lines SET unit_cost=amount_new/quantity WHERE id=p_line_id;
    IF (SELECT amount FROM bill_lines WHERE id=p_line_id)<>amount_new THEN RAISE EXCEPTION 'This bill quantity needs the bill editor to preserve cent precision'; END IF;
   ELSIF p_source_type<>'manual' THEN EXECUTE format('UPDATE public.%I SET amount=$1 WHERE id=$2',lt) USING amount_new,p_line_id; END IF;
   UPDATE journal_entry_lines SET debit=CASE WHEN g.debit>0 THEN amount_new ELSE 0 END,credit=CASE WHEN g.credit>0 THEN amount_new ELSE 0 END WHERE id=target;
   UPDATE journal_entry_lines SET debit=CASE WHEN off.debit>0 THEN off.debit+delta ELSE 0 END,credit=CASE WHEN off.credit>0 THEN off.credit+delta ELSE 0 END WHERE id=offset_id;
   IF p_source_type<>'manual' THEN
    EXECUTE format('SELECT sum(amount) FROM public.%I WHERE %I=$1',lt,pc) INTO total USING p_source_id;
    EXECUTE format('UPDATE public.%I SET %I=$1 WHERE id=$2',t,CASE WHEN p_source_type='bill' THEN 'total_amount' ELSE 'amount' END) USING total,p_source_id;
   END IF;
   IF (SELECT round(sum(debit-credit),2) FROM journal_entry_lines WHERE journal_entry_id=je)<>0 THEN RAISE EXCEPTION 'The edit would unbalance the entry'; END IF;
  END IF;
 END IF;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n=0 THEN RAISE EXCEPTION 'The edit could not be saved'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.update_register_field(text,uuid,uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_register_field(text,uuid,uuid,text,text,text) TO authenticated;