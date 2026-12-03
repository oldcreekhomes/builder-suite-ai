CREATE TABLE public.project_access_exclusions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  UNIQUE(project_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.project_access_exclusions TO authenticated;
GRANT ALL ON public.project_access_exclusions TO service_role;
ALTER TABLE public.project_access_exclusions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view job access exclusions"
ON public.project_access_exclusions FOR SELECT TO authenticated
USING (project_id IN (SELECT id FROM public.projects WHERE owner_id = auth.uid()
  OR owner_id IN (SELECT home_builder_id FROM public.users WHERE id = auth.uid() AND confirmed = true)));

CREATE POLICY "Company members can add job access exclusions"
ON public.project_access_exclusions FOR INSERT TO authenticated
WITH CHECK (project_id IN (SELECT id FROM public.projects WHERE owner_id = auth.uid()
  OR owner_id IN (SELECT home_builder_id FROM public.users WHERE id = auth.uid() AND confirmed = true)));

CREATE POLICY "Company members can remove job access exclusions"
ON public.project_access_exclusions FOR DELETE TO authenticated
USING (project_id IN (SELECT id FROM public.projects WHERE owner_id = auth.uid()
  OR owner_id IN (SELECT home_builder_id FROM public.users WHERE id = auth.uid() AND confirmed = true)));