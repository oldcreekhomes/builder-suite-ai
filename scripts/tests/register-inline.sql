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
  PERFORM update_register_field('credit_card',card,first_line,'date','2099-01-02','2099-01-01');
  IF NOT EXISTS(SELECT 1 FROM credit_cards WHERE id=card AND transaction_date='2099-01-02') OR NOT EXISTS(SELECT 1 FROM journal_entries WHERE id=entry AND entry_date='2099-01-02') THEN RAISE EXCEPTION 'Dates did not sync'; END IF;
  PERFORM update_register_field('credit_card',card,first_line,'name','Fuel Vendor','Category regression fixture');
  IF NOT EXISTS(SELECT 1 FROM credit_cards WHERE id=card AND vendor='Fuel Vendor') THEN RAISE EXCEPTION 'Name did not save'; END IF;
  PERFORM update_register_field('credit_card',card,first_line,'description','Gas updated','Gas');
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND memo LIKE '%: Gas updated%Gas%') OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=ledger_first AND memo='Gas updated') THEN RAISE EXCEPTION 'Description or history did not save'; END IF;
  PERFORM update_register_field('credit_card',card,first_line,'amount','80.12','75');
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=first_line AND amount=80.12) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=ledger_first AND debit=80.12) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=bank_line AND credit=105.12) OR NOT EXISTS(SELECT 1 FROM credit_cards WHERE id=card AND amount=105.12) THEN RAISE EXCEPTION 'Amounts did not sync'; END IF;
  IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=second_line AND amount=25) OR (SELECT sum(debit-credit) FROM journal_entry_lines WHERE journal_entry_id=entry)<>0 THEN RAISE EXCEPTION 'Other split or balance changed'; END IF;
  blocked:=false;
  BEGIN PERFORM update_register_field('credit_card',card,first_line,'amount','90','75'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Stale amount accepted'; END IF;
  blocked:=false;
  BEGIN PERFORM update_register_field('credit_card',card,first_line,'amount','80.123','80.12'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Fractional cents accepted'; END IF;
  UPDATE journal_entry_lines SET reconciled=true WHERE id=bank_line;
  blocked:=false;
  BEGIN PERFORM update_register_field('credit_card',card,first_line,'name','Not allowed','Fuel Vendor'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Reconciled edit accepted'; END IF;
  UPDATE journal_entry_lines SET reconciled=false WHERE id=bank_line;
  PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  blocked:=false;
  BEGIN PERFORM update_register_field('credit_card',card,first_line,'name','Not allowed','Fuel Vendor'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Tenant edit accepted'; END IF;
  PERFORM set_config('request.jwt.claim.sub',owner::text,true);
  INSERT INTO accounting_periods(owner_id,project_id,period_end_date,status,closed_by) VALUES(owner,job,'2098-12-31','closed',owner);
  blocked:=false;
  BEGIN PERFORM update_register_field('credit_card',card,first_line,'date','2098-12-30','2099-01-02'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Move into closed books accepted'; END IF;
  INSERT INTO accounting_periods(owner_id,project_id,period_end_date,status,closed_by) VALUES(owner,job,'2099-01-31','closed',owner);
  blocked:=false;
  BEGIN PERFORM update_register_field('credit_card',card,first_line,'amount','90','80.12'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked OR NOT EXISTS(SELECT 1 FROM credit_cards WHERE id=card AND amount=105.12) THEN RAISE EXCEPTION 'Closed edit accepted'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Register field regression checks passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Register field regression checks passed; all fixture writes rolled back'; END;
END $$;
