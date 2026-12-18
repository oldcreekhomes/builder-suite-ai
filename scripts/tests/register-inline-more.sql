-- All writes below roll back; refund splits and manual amounts.
DO $$ DECLARE
 owner uuid:='2653aba8-d154-4301-99bf-77d559492e19'; job uuid:='dfad3ec5-8955-4377-9c73-6c465f9941f8';
 old_account uuid:='99915adc-3941-4add-ac63-3b056876a356'; card uuid:=gen_random_uuid(); entry uuid:=gen_random_uuid();
 l1 uuid:=gen_random_uuid();l2 uuid:=gen_random_uuid();g1 uuid:=gen_random_uuid();g2 uuid:=gen_random_uuid();bank uuid:=gen_random_uuid(); blocked boolean;
BEGIN PERFORM set_config('request.jwt.claim.sub',owner::text,true); BEGIN
 INSERT INTO credit_cards(id,owner_id,transaction_date,transaction_type,credit_card_account_id,vendor,project_id,amount) VALUES(card,owner,'2099-02-01','refund','6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd','Refund fixture',job,150);
 INSERT INTO credit_card_lines(id,credit_card_id,owner_id,line_number,line_type,account_id,project_id,amount,memo) VALUES(l1,card,owner,1,'expense',old_account,job,75,'First'),(l2,card,owner,2,'expense',old_account,job,75,'Second');
 INSERT INTO journal_entries(id,owner_id,source_type,source_id,entry_date,description) VALUES(entry,owner,'credit_card',card,'2099-02-01','Refund fixture');
 INSERT INTO journal_entry_lines(id,journal_entry_id,owner_id,line_number,account_id,project_id,debit,credit) VALUES(g1,entry,owner,2,old_account,job,0,75),(g2,entry,owner,3,old_account,job,0,75),(bank,entry,owner,1,'6e9a3a24-ab0c-4e70-8739-bb5bb2ff63fd',job,150,0);
 PERFORM update_register_field('credit_card',card,l2,'amount','90.01','75');
 IF NOT EXISTS(SELECT 1 FROM credit_card_lines WHERE id=l2 AND amount=90.01) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=g2 AND credit=90.01) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=g1 AND credit=75) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=bank AND debit=165.01) OR (SELECT sum(debit-credit) FROM journal_entry_lines WHERE journal_entry_id=entry)<>0 THEN RAISE EXCEPTION 'Equal refund split update incorrect'; END IF;
 UPDATE journal_entries SET source_type='manual',source_id=entry WHERE id=entry;
 PERFORM update_register_field('manual',entry,g1,'amount','80','75');
 IF NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=g1 AND credit=80) OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=bank AND debit=170.01) OR (SELECT sum(debit-credit) FROM journal_entry_lines WHERE journal_entry_id=entry)<>0 THEN RAISE EXCEPTION 'Manual balancing failed'; END IF;
 PERFORM update_register_field('manual',entry,g1,'name','Manual renamed','Refund fixture');
 IF NOT EXISTS(SELECT 1 FROM journal_entries WHERE id=entry AND description='Manual renamed') THEN RAISE EXCEPTION 'Manual name failed'; END IF;
 blocked:=false; BEGIN PERFORM update_register_field('manual',entry,bank,'amount','200','170.01'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked OR NOT EXISTS(SELECT 1 FROM journal_entry_lines WHERE id=bank AND debit=170.01) THEN RAISE EXCEPTION 'Ambiguous multi-offset edit accepted'; END IF;
 blocked:=false; BEGIN PERFORM update_register_field('consolidated_bill_payment',card,l1,'amount','90','75'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Payment allocations bypassed'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Refund, equal-split and manual checks passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Refund, equal-split and manual checks passed; all writes rolled back'; END;
END $$;
