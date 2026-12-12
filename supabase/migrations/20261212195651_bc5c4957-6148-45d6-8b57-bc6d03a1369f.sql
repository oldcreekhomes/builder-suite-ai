ALTER TABLE public.company_issues DROP CONSTRAINT IF EXISTS company_issues_category_check;

ALTER TABLE public.company_issues ADD CONSTRAINT company_issues_category_check
CHECK (category = ANY (ARRAY['Accounting', 'Authentication', 'Bidding', 'Budget', 'Companies', 'Drawings', 'Files', 'Messages', 'Purchase Orders', 'Photos', 'Schedule', 'Settings']::text[]));