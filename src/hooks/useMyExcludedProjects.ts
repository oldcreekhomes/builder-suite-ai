import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/** Job ids the signed-in person was turned off for in Edit Project → Employee Access. */
export function useMyExcludedProjects() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["project-access-exclusions-mine", user?.id],
    queryFn: async () => {
      const { data } = await (supabase as any).from("project_access_exclusions").select("project_id").eq("user_id", user!.id);
      return new Set<string>((data || []).map((r: any) => r.project_id));
    },
    enabled: !!user?.id,
  });
}
