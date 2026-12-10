CREATE OR REPLACE FUNCTION public.is_project_excluded_for_me(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.project_access_exclusions e
    WHERE e.project_id = _project_id AND e.user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.is_project_excluded_for_me(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_project_excluded_for_me(uuid) TO authenticated, service_role;
CREATE INDEX IF NOT EXISTS idx_project_access_exclusions_user ON public.project_access_exclusions (user_id, project_id);
CREATE POLICY "Excluded employees cannot see the job"
  ON public.projects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT public.is_project_excluded_for_me(id));