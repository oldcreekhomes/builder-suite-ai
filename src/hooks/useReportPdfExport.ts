import { ReactElement, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { pdf, DocumentProps } from "@react-pdf/renderer";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

/** Downloads a report PDF and provides the job address printed in its heading. */
export function useReportPdfExport(projectId?: string) {
  const { toast } = useToast();
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const { data: project, isLoading: isAddressLoading } = useQuery({
    queryKey: ["project-address", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("address")
        .eq("id", projectId!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!projectId,
  });

  const exportPdf = async (document_: ReactElement, fileName: string, reportName: string) => {
    setIsExportingPdf(true);
    try {
      const blob = await pdf(document_ as ReactElement<DocumentProps>).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast({
        title: "PDF exported successfully",
        description: `Your ${reportName} has been downloaded`,
      });
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast({
        title: "PDF export failed",
        description: error instanceof Error ? error.message : "An error occurred while generating the PDF",
        variant: "destructive",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return { exportPdf, isExportingPdf, isAddressLoading, projectAddress: project?.address };
}
