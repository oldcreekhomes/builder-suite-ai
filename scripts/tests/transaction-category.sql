-- Rollback-only regression checks: no business transactions are changed.
DO $$
DECLARE
 owner uuid := '2653aba8-d154-4301-99bf-77d559492e19';
 job uuid := 'dfad3ec5-8955-4377-9c73-6c465f9941f8';
 old_account uuid := '99915adc-3941-4add-ac63-3b056876a356';
 gas uuid := '35af3c1f-3958-4e4c-8d17-30f875432a96';
 card uuid := gen_random_uuid(); entry uuid := gen_random_uuid();
 first_line uuid := gen_random_uuid(); second_line uuid := gen_random_uuid();
 ledger_first uuid := gen_random_uuid(); ledger_second uuid := gen_random_uuid(); bank_line uuid := gen_random_uuid();
 code uuid; wip uuid; blocked boolean;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',owner::text,true);
 BEGIN
  INSERT INTO public.credit_cards(id,owner_id,transaction_date,transaction_type,credit_card_account_id,vendor,project_id,amount)
  VALUES(card,owner,'2099-01-01','purchase','6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd','Category regression fixture',job,100);
  INSERT INTO public.credit_card_lines(id,credit_card_id,owner_id,line_number,line_type,account_id,project_id,amount,memo)
  VALUES(first_line,card,owner,1,'expense',old_account,job,75,'Gas'),(second_line,card,owner,2,'expense',old_account,job,25,'Other');
  INSERT INTO public.journal_entries(id,owner_id,source_type,source_id,entry_date,description)
  VALUES(entry,owner,'credit_card',card,'2099-01-01','Category regression fixture');
  INSERT INTO public.journal_entry_lines(id,journal_entry_id,owner_id,line_number,account_id,project_id,debit,credit,memo)
  VALUES(ledger_first,entry,owner,1,old_account,job,75,0,'Gas'),(ledger_second,entry,owner,2,old_account,job,25,0,'Other'),(bank_line,entry,owner,3,'6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd',job,0,100,'Card');
  PERFORM public.update_transaction_category('credit_card',card,first_line,gas,NULL);
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND account_id=gas AND amount=75 AND memo='Gas') OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=ledger_first AND account_id=gas AND debit=75 AND credit=0) THEN RAISE EXCEPTION 'Source and ledger category did not change together'; END IF;
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=second_line AND account_id=old_account AND amount=25) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=ledger_second AND account_id=old_account AND debit=25) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=bank_line AND credit=100 AND account_id='6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd') THEN RAISE EXCEPTION 'Other allocations or card amount changed'; END IF;
  IF (SELECT SUM(debit)-SUM(credit) FROM journal_entry_lines WHERE journal_entry_id=entry)<>0 THEN RAISE EXCEPTION 'Entry no longer balances'; END IF;
  blocked:=false;
  BEGIN PERFORM public.update_transaction_category('credit_card',card,first_line,gas,gen_random_uuid()); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Two categories were accepted'; END IF;
  blocked:=false;
  BEGIN PERFORM public.update_transaction_category('credit_card',card,first_line,gen_random_uuid(),NULL); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked OR NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND account_id=gas) THEN RAISE EXCEPTION 'Invalid category was not rejected atomically'; END IF;
  UPDATE journal_entry_lines SET reconciled=true WHERE id=bank_line;
  blocked:=false;
  BEGIN PERFORM public.update_transaction_category('credit_card',card,first_line,old_account,NULL); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked OR NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND account_id=gas) THEN RAISE EXCEPTION 'Reconciled entry was editable'; END IF;
  UPDATE journal_entry_lines SET reconciled=false WHERE id=bank_line;
  PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  blocked:=false;
  BEGIN PERFORM public.update_transaction_category('credit_card',card,first_line,old_account,NULL); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Another tenant was allowed'; END IF;
  PERFORM set_config('request.jwt.claim.sub',owner::text,true);
  SELECT id INTO code FROM cost_codes WHERE owner_id=owner LIMIT 1;
  SELECT wip_account_id INTO wip FROM accounting_settings WHERE owner_id=owner;
  IF code IS NULL OR wip IS NULL THEN RAISE EXCEPTION 'Cost-code fixture needs WIP and a cost code'; END IF;
  PERFORM public.update_transaction_category('credit_card',card,first_line,NULL,code);
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND line_type='job_cost' AND account_id IS NULL AND cost_code_id=code) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=ledger_first AND account_id=wip AND cost_code_id=code AND debit=75) THEN RAISE EXCEPTION 'Cost code did not use WIP'; END IF;
  PERFORM public.update_transaction_category('credit_card',card,first_line,gas,NULL);
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND line_type='expense' AND account_id=gas AND cost_code_id IS NULL AND lot_id IS NULL) THEN RAISE EXCEPTION 'Account conversion retained job-cost allocation'; END IF;
  -- Force rollback of every fixture row and every category change above.
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Category regression checks passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Category regression checks passed; all fixture writes rolled back';
 END;
END $$;
