CREATE TABLE public.bill_note_mentions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bill_id uuid NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
 tagged_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, tagged_name text NOT NULL,
 note_text text NOT NULL, note_block text NOT NULL, notification_status text NOT NULL DEFAULT 'pending',
 notification_sent_at timestamptz, notification_error text, claimed_at timestamptz,
 created_by uuid, updated_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(bill_id, tagged_user_id, note_block)
);
GRANT SELECT ON public.bill_note_mentions TO authenticated;
GRANT ALL ON public.bill_note_mentions TO service_role;
ALTER TABLE public.bill_note_mentions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Bill readers can view mention history" ON public.bill_note_mentions FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.bills b WHERE b.id=bill_id AND (b.project_id IS NULL OR EXISTS(SELECT 1 FROM public.projects p WHERE p.id=b.project_id)))
);
CREATE INDEX bill_note_mentions_bill_idx ON public.bill_note_mentions(bill_id,created_at DESC);
CREATE INDEX bill_note_mentions_user_idx ON public.bill_note_mentions(tagged_user_id);
CREATE INDEX bill_note_mentions_author_idx ON public.bill_note_mentions(created_by);
CREATE TRIGGER bill_note_mentions_audit BEFORE INSERT OR UPDATE ON public.bill_note_mentions FOR EACH ROW EXECUTE FUNCTION public.set_audit_user();
CREATE TRIGGER bill_note_mentions_updated BEFORE UPDATE ON public.bill_note_mentions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.capture_bill_note_mentions() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE block text; old_blocks text[]; candidate record; display_name text; token text; pos integer; after_char text; inserted_id uuid; ids uuid[] := '{}'; bearer text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(NEW.notes,'')='' THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.users s WHERE s.id=auth.uid() AND (s.id=NEW.owner_id OR (s.home_builder_id=NEW.owner_id AND s.confirmed)) AND NOT coalesce(s.access_revoked,false) AND s.pending_removal_at IS NULL) THEN RETURN NEW; END IF;
 old_blocks := CASE WHEN TG_OP='UPDATE' THEN regexp_split_to_array(coalesce(OLD.notes,''), E'\\n\\n+') ELSE '{}'::text[] END;
 FOR block IN SELECT unnest(regexp_split_to_array(NEW.notes,E'\\n\\n+')) LOOP
  IF block=ANY(old_blocks) THEN CONTINUE; END IF;
  FOR candidate IN SELECT u.* FROM public.users u WHERE (u.id=NEW.owner_id OR u.home_builder_id=NEW.owner_id) AND u.confirmed AND NOT coalesce(u.access_revoked,false) AND u.pending_removal_at IS NULL AND nullif(u.email,'') IS NOT NULL AND (NEW.project_id IS NULL OR u.id=NEW.owner_id OR NOT EXISTS(SELECT 1 FROM public.project_access_exclusions e WHERE e.project_id=NEW.project_id AND e.user_id=u.id)) LOOP
   display_name := coalesce(nullif(trim(concat_ws(' ',candidate.first_name,candidate.last_name)),''),candidate.email);
   FOREACH token IN ARRAY ARRAY['@'||display_name,'@'||candidate.email] LOOP
    pos := strpos(lower(block),lower(token));
    IF pos=0 THEN CONTINUE; END IF;
    after_char := substr(block,pos+length(token),1);
    IF (pos=1 OR substr(block,pos-1,1) !~ '[[:alnum:]_@]') AND (after_char='' OR after_char !~ '[[:alnum:]_@]') THEN
     INSERT INTO public.bill_note_mentions(bill_id,tagged_user_id,tagged_name,note_text,note_block) VALUES(NEW.id,candidate.id,display_name,regexp_replace(block,'^.+?\\s*\\|\\s*\\d{2}/\\d{2}/\\d{4}:\\s*',''),block) ON CONFLICT DO NOTHING RETURNING id INTO inserted_id;
     IF inserted_id IS NOT NULL THEN ids:=array_append(ids,inserted_id); END IF;
     EXIT;
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 bearer := current_setting('request.headers',true)::jsonb->>'authorization';
 IF cardinality(ids)>0 AND bearer IS NOT NULL THEN
  PERFORM net.http_post(url:='https://nlmnwlvmmkngrgatnzkj.supabase.co/functions/v1/send-bill-note-mentions',headers:=jsonb_build_object('Content-Type','application/json','Authorization',bearer),body:=jsonb_build_object('mentionIds',ids),timeout_milliseconds:=10000);
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.capture_bill_note_mentions() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_bill_note_mentions AFTER INSERT OR UPDATE OF notes ON public.bills FOR EACH ROW EXECUTE FUNCTION public.capture_bill_note_mentions();
CREATE OR REPLACE FUNCTION public.claim_bill_note_mention(_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 UPDATE public.bill_note_mentions SET notification_status='sending',claimed_at=now(),updated_at=now() WHERE id=_id AND notification_sent_at IS NULL AND (claimed_at IS NULL OR claimed_at<now()-interval '5 minutes');
 RETURN FOUND;
END $fn$;
REVOKE ALL ON FUNCTION public.claim_bill_note_mention(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_bill_note_mention(uuid) TO service_role;