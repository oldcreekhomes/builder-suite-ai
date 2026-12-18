DO $$ DECLARE d text; BEGIN
SELECT pg_get_functiondef('public.update_transaction_category(text,uuid,uuid,uuid,uuid)'::regprocedure) INTO d;
d:=replace(d, 'new_lot uuid; n integer;', 'new_lot uuid; n integer; source_count integer; source_rank integer;');
d:=replace(d, 'IF COALESCE(array_length(matched,1),0)<>1 THEN RAISE EXCEPTION ''The matching ledger allocation is ambiguous; review this transaction before editing''; END IF;', $replacement$
IF COALESCE(array_length(matched,1),0)>1 THEN
 EXECUTE format('SELECT count(*),count(*) FILTER (WHERE (line_number,id) <= ($1,$2)) FROM public.%I WHERE %I=$3 AND cost_code_id IS NOT DISTINCT FROM $4 AND ($4 IS NOT NULL OR account_id=$5) AND project_id IS NOT DISTINCT FROM $6 AND lot_id IS NOT DISTINCT FROM $7 AND ROUND(ABS(amount),2)=$8',t,parent_col)
 INTO source_count,source_rank USING (source_json->>'line_number')::integer,p_line_id,p_source_id,old_cost,old_account,job,(source_json->>'lot_id')::uuid,ROUND(ABS((source_json->>'amount')::numeric),2);
 IF source_count=array_length(matched,1) AND source_rank BETWEEN 1 AND source_count THEN matched:=ARRAY[matched[source_rank]]; END IF;
END IF;
IF COALESCE(array_length(matched,1),0)<>1 THEN RAISE EXCEPTION 'The matching ledger allocation is ambiguous; review this transaction before editing'; END IF;
$replacement$);
d:=replace(d,'array_agg(id ORDER BY line_number)', 'array_agg(id ORDER BY line_number,id)');
d:=replace(d, 'END IF;' || chr(10) || ' UPDATE public.journal_entry_lines SET account_id=new_account', 'GET DIAGNOSTICS n=ROW_COUNT;' || chr(10) || '  IF n<>1 THEN RAISE EXCEPTION ''Original allocation could not be updated''; END IF;' || chr(10) || ' END IF;' || chr(10) || ' UPDATE public.journal_entry_lines SET account_id=new_account');
EXECUTE d;
END $$;