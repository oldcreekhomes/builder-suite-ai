CREATE TABLE public.project_account_reconcile_settings (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  reconcile boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, account_id)
);

CREATE INDEX project_account_reconcile_settings_account_id_idx
  ON public.project_account_reconcile_settings (account_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_account_reconcile_settings TO authenticated;
GRANT ALL ON public.project_account_reconcile_settings TO service_role;

ALTER TABLE public.project_account_reconcile_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members can view reconcile settings for their projects"
ON public.project_account_reconcile_settings FOR SELECT TO authenticated
USING (public.can_access_project(project_id));

CREATE POLICY "Company members can add reconcile settings for their projects"
ON public.project_account_reconcile_settings FOR INSERT TO authenticated
WITH CHECK (
  public.can_access_project(project_id)
  AND EXISTS (
    SELECT 1 FROM public.accounts a
    JOIN public.projects p ON p.id = project_account_reconcile_settings.project_id
    WHERE a.id = project_account_reconcile_settings.account_id
      AND a.owner_id = p.owner_id
      AND (a.project_id IS NULL OR a.project_id = p.id)
  )
);

CREATE POLICY "Company members can update reconcile settings for their projects"
ON public.project_account_reconcile_settings FOR UPDATE TO authenticated
USING (public.can_access_project(project_id))
WITH CHECK (
  public.can_access_project(project_id)
  AND EXISTS (
    SELECT 1 FROM public.accounts a
    JOIN public.projects p ON p.id = project_account_reconcile_settings.project_id
    WHERE a.id = project_account_reconcile_settings.account_id
      AND a.owner_id = p.owner_id
      AND (a.project_id IS NULL OR a.project_id = p.id)
  )
);

CREATE POLICY "Company members can delete reconcile settings for their projects"
ON public.project_account_reconcile_settings FOR DELETE TO authenticated
USING (public.can_access_project(project_id));

CREATE TRIGGER update_project_account_reconcile_settings_updated_at
BEFORE UPDATE ON public.project_account_reconcile_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();