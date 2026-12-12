REVOKE ALL ON public.bill_note_mentions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.bill_note_mentions TO authenticated;
GRANT ALL ON public.bill_note_mentions TO service_role;