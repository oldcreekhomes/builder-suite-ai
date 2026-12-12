CREATE OR REPLACE FUNCTION public.capture_bill_note_mentions() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE block text; old_blocks text[]; candidate record; display_name text; token text; pos integer; after_char text; inserted_id uuid; ids uuid[] := '{}'; bearer text; offset_idx integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(NEW.notes,'')='' THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.users s WHERE s.id=auth.uid() AND (s.id=NEW.owner_id OR (s.home_builder_id=NEW.owner_id AND s.confirmed)) AND NOT coalesce(s.access_revoked,false) AND s.pending_removal_at IS NULL) OR (NEW.project_id IS NOT NULL AND auth.uid()<>NEW.owner_id AND EXISTS(SELECT 1 FROM public.project_access_exclusions e WHERE e.project_id=NEW.project_id AND e.user_id=auth.uid())) THEN RETURN NEW; END IF;
 old_blocks := CASE WHEN TG_OP='UPDATE' THEN regexp_split_to_array(coalesce(OLD.notes,''), E'\n\n+') ELSE '{}'::text[] END;
 FOR block IN SELECT unnest(regexp_split_to_array(NEW.notes,E'\n\n+')) LOOP
  IF block=ANY(old_blocks) THEN CONTINUE; END IF;
  FOR candidate IN SELECT u.* FROM public.users u WHERE (u.id=NEW.owner_id OR u.home_builder_id=NEW.owner_id) AND u.confirmed AND NOT coalesce(u.access_revoked,false) AND u.pending_removal_at IS NULL AND nullif(u.email,'') IS NOT NULL AND (NEW.project_id IS NULL OR u.id=NEW.owner_id OR NOT EXISTS(SELECT 1 FROM public.project_access_exclusions e WHERE e.project_id=NEW.project_id AND e.user_id=u.id)) LOOP
   display_name := coalesce(nullif(trim(concat_ws(' ',candidate.first_name,candidate.last_name)),''),candidate.email);
   FOREACH token IN ARRAY ARRAY['@'||display_name,'@'||candidate.email] LOOP
    IF token='@'||display_name AND EXISTS(SELECT 1 FROM public.users other WHERE other.id<>candidate.id AND (other.id=NEW.owner_id OR other.home_builder_id=NEW.owner_id) AND other.confirmed AND NOT coalesce(other.access_revoked,false) AND other.pending_removal_at IS NULL AND lower(coalesce(nullif(trim(concat_ws(' ',other.first_name,other.last_name)),''),other.email))=lower(display_name)) THEN CONTINUE; END IF;
    pos := strpos(lower(block),lower(token));
    IF pos=0 THEN CONTINUE; END IF;
    after_char := substr(block,pos+length(token),1);
    IF (pos=1 OR substr(block,pos-1,1) !~ '[[:alnum:]_@]') AND (after_char='' OR after_char !~ '[[:alnum:]_@]') THEN
     INSERT INTO public.bill_note_mentions(bill_id,tagged_user_id,tagged_name,note_text,note_block) VALUES(NEW.id,candidate.id,display_name,regexp_replace(block,'^.*[|] *[0-9]{2}/[0-9]{2}/[0-9]{4}: *',''),block) ON CONFLICT DO NOTHING RETURNING id INTO inserted_id;
     IF inserted_id IS NOT NULL THEN ids:=array_append(ids,inserted_id); END IF;
     EXIT;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 bearer := nullif(current_setting('request.headers',true),'')::jsonb->>'authorization';
 IF cardinality(ids)>0 AND bearer IS NOT NULL THEN
  BEGIN
   FOR offset_idx IN 0..((cardinality(ids)-1)/50) LOOP
    PERFORM net.http_post(url:='https://nlmnwlvmmkngrgatnzkj.supabase.co/functions/v1/send-bill-note-mentions',headers:=jsonb_build_object('Content-Type','application/json','Authorization',bearer),body:=jsonb_build_object('mentionIds',ids[(offset_idx*50+1):(offset_idx*50+50)]),timeout_milliseconds:=10000);
   END LOOP;
  EXCEPTION WHEN OTHERS THEN
   UPDATE public.bill_note_mentions SET notification_status='failed',notification_error='Could not start email delivery; retry from the bill notes.' WHERE id=ANY(ids);
  END;
 END IF;
 RETURN NEW;
END $fn$;
DROP POLICY "Bill readers can view mention history" ON public.bill_note_mentions;
CREATE POLICY "Bill readers can view mention history" ON public.bill_note_mentions FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.users me WHERE me.id=auth.uid() AND me.confirmed AND NOT coalesce(me.access_revoked,false) AND me.pending_removal_at IS NULL)
 AND EXISTS(SELECT 1 FROM public.bills b WHERE b.id=bill_id AND (b.project_id IS NULL OR EXISTS(SELECT 1 FROM public.projects p WHERE p.id=b.project_id)))
);