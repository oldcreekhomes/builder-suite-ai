ALTER POLICY "Bill readers can view mention history" ON public.bill_note_mentions USING (
 EXISTS(SELECT 1 FROM public.users me WHERE me.id=(SELECT auth.uid()) AND me.confirmed AND NOT coalesce(me.access_revoked,false) AND me.pending_removal_at IS NULL)
 AND EXISTS(SELECT 1 FROM public.bills b WHERE b.id=bill_id AND (b.project_id IS NULL OR EXISTS(SELECT 1 FROM public.projects p WHERE p.id=b.project_id)))
);