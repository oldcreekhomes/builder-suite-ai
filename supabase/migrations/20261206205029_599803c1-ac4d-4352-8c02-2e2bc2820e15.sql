DROP POLICY IF EXISTS "All authenticated users can view marketplace representatives" ON public.marketplace_company_representatives;
DROP POLICY IF EXISTS "Authenticated users can delete marketplace representatives" ON public.marketplace_company_representatives;
DROP POLICY IF EXISTS "Authenticated users can update marketplace representatives" ON public.marketplace_company_representatives;
DROP POLICY IF EXISTS "Authenticated users can insert marketplace representatives" ON public.marketplace_company_representatives;

CREATE POLICY "Builders, listing owners and admins can view marketplace representatives"
ON public.marketplace_company_representatives FOR SELECT TO authenticated
USING (
  public.get_current_user_home_builder_id() IS NOT NULL
  OR EXISTS (SELECT 1 FROM public.marketplace_companies mc WHERE mc.id = marketplace_company_id AND mc.user_id = auth.uid())
  OR public.has_role(auth.uid(), 'platform_admin')
);

CREATE POLICY "Listing owners and admins can add marketplace representatives"
ON public.marketplace_company_representatives FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.marketplace_companies mc WHERE mc.id = marketplace_company_id AND mc.user_id = auth.uid())
  OR public.has_role(auth.uid(), 'platform_admin')
);

CREATE POLICY "Listing owners and admins can update marketplace representatives"
ON public.marketplace_company_representatives FOR UPDATE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.marketplace_companies mc WHERE mc.id = marketplace_company_id AND mc.user_id = auth.uid())
  OR public.has_role(auth.uid(), 'platform_admin')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.marketplace_companies mc WHERE mc.id = marketplace_company_id AND mc.user_id = auth.uid())
  OR public.has_role(auth.uid(), 'platform_admin')
);

CREATE POLICY "Listing owners and admins can delete marketplace representatives"
ON public.marketplace_company_representatives FOR DELETE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.marketplace_companies mc WHERE mc.id = marketplace_company_id AND mc.user_id = auth.uid())
  OR public.has_role(auth.uid(), 'platform_admin')
);