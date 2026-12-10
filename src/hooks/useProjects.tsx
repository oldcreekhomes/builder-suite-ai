
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface Project {
  id: string;
  address: string;
  status: string;
  construction_manager: string;
  accounting_manager?: string;
  accounting_software?: string;
  total_lots?: number;
  display_order?: number;
  apartments_enabled?: boolean;
  last_schedule_published_at?: string;
  created_at: string;
  updated_at: string;
  accounting_manager_user?: {
    first_name: string;
    last_name: string;
  } | null;
  construction_manager_user?: {
    first_name: string;
    last_name: string;
  } | null;
}

export const useProjects = () => {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['projects', user?.id],
    queryFn: async () => {
      if (!user) {
        console.log("useProjects: No user found");
        return [];
      }

      console.log("useProjects: Fetching projects for user", user.id);
      const [{ data: rawProjects, error: projectsError }, { data: exclusions, error: exclusionsError }] = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        (supabase as any).from('project_access_exclusions').select('project_id').eq('user_id', user.id),
      ]);
      // Fail closed: never show an unfiltered list when access can't be checked
      if (exclusionsError) throw exclusionsError;
      // Hide jobs this person was turned off for in Edit Project → Employee Access
      const excludedIds = new Set<string>((exclusions || []).map((r: any) => r.project_id));
      const projectsData = (rawProjects || []).filter(p => !excludedIds.has(p.id));

      if (projectsError) {
        console.error('Error fetching projects:', projectsError);
        throw projectsError;
      }

      // Get unique manager IDs (accounting + construction)
      const managerIds = [...new Set(
        (projectsData || [])
          .flatMap(p => [p.accounting_manager, p.construction_manager])
          .filter((id): id is string => !!id)
      )];

      // Fetch user names for managers
      let managersMap: Record<string, { first_name: string; last_name: string }> = {};
      if (managerIds.length > 0) {
        const { data: usersData } = await supabase
          .from('users')
          .select('id, first_name, last_name')
          .in('id', managerIds);

        if (usersData) {
          managersMap = usersData.reduce((acc, u) => {
            acc[u.id] = { first_name: u.first_name || '', last_name: u.last_name || '' };
            return acc;
          }, {} as Record<string, { first_name: string; last_name: string }>);
        }
      }

      // Combine projects with manager user data
      const projects: Project[] = (projectsData || []).map(p => ({
        ...p,
        accounting_manager_user: p.accounting_manager 
          ? managersMap[p.accounting_manager] || null 
          : null,
        construction_manager_user: p.construction_manager
          ? managersMap[p.construction_manager] || null
          : null,
      }));

      console.log("useProjects: Found projects:", projects.length);
      return projects;
    },
    enabled: !!user,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
};
