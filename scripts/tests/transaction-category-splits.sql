-- Rollback-only checks for equal-value refunds, closed periods, and manual entries.
DO $$ DECLARE
 owner uuid:='2653aba8-d154-4301-99bf-77d559492e19'; job uuid:='dfad3ec5-8955-4377-9c73-6c465f9941f8';
 old_account uuid:='99915adc-3941-4add-ac63-3b056876a356'; gas uuid:='35af3c1f-3958-4e4c-8d17-30f875432a96';
 card uuid:=gen_random_uuid(); entry uuid:=gen_random_uuid(); l1 uuid:=gen_random_uuid(); l2 uuid:=gen_random_uuid(); g1 uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); blocked boolean;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',owner::text,true);
 BEGIN
 INSERT INTO credit_cards(id,owner_id,transaction_date,transaction_type,credit_card_account_id,vendor,project_id,amount) VALUES(card,owner,'2099-01-01','refund','6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd','Category equal-split fixture',job,150);
 INSERT INTO credit_card_lines(id,credit_card_id,owner_id,line_number,line_type,account_id,project_id,amount,memo) VALUES(l1,card,owner,1,'expense',old_account,job,75,'First'),(l2,card,owner,2,'expense',old_account,job,75,'Second');
 INSERT INTO journal_entries(id,owner_id,source_type,source_id,entry_date,description) VALUES(entry,owner,'credit_card',card,'2099-01-01','Category equal-split fixture');
 INSERT INTO journal_entry_lines(id,journal_entry_id,owner_id,line_number,account_id,project_id,debit,credit,memo) VALUES(g1,entry,owner,2,old_account,job,0,75,'First'),(g2,entry,owner,3,old_account,job,0,75,'Second');
 INSERT INTO journal_entry_lines(journal_entry_id,owner_id,line_number,account_id,project_id,debit,credit) VALUES(entry,owner,1,'6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd',job,150,0);
 PERFORM update_transaction_category('credit_card',card,l2,gas,NULL);
 IF NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=g2 AND account_id=gas AND credit=75) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=g1 AND account_id=old_account AND credit=75) THEN RAISE EXCEPTION 'Equal-value refund split matched the wrong allocation'; END IF;
 IF (SELECT sum(debit)-sum(credit) FROM journal_entry_lines WHERE journal_entry_id=entry)<>0 THEN RAISE EXCEPTION 'Refund became unbalanced'; END IF;
 INSERT INTO accounting_periods(owner_id,project_id,period_end_date,status,closed_by) VALUES(owner,job,'2099-01-31','closed',owner);
 blocked:=false;
 BEGIN PERFORM update_transaction_category('credit_card',card,l1,gas,NULL); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked OR NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=l1 AND account_id=old_account) THEN RAISE EXCEPTION 'Closed-period change was not rejected'; END IF;
 UPDATE journal_entries SET source_type='manual',entry_date='2099-02-01' WHERE id=entry;
 PERFORM update_transaction_category('manual',entry,g1,gas,NULL);
 IF NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=g1 AND account_id=gas AND credit=75) THEN RAISE EXCEPTION 'Manual category was not updated'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Equal-split, refund, closed-period, and manual checks passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Equal-split, refund, closed-period, and manual checks passed; all fixtures rolled back'; END;
END $$;
