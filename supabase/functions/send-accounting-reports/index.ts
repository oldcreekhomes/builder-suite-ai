const serve = (handler: (req: Request) => Response | Promise<Response>) => Deno.serve(handler);
import { createClient } from "npm:@supabase/supabase-js@2";
import { Resend } from "../_shared/resend.ts";
import JSZip from "npm:jszip@3.10.1";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ReportRequest {
  recipientEmail: string;
  projectId: string;
  delivery: "combined" | "individual";
  reports: {
    balanceSheet: boolean;
    incomeStatement: boolean;
    jobCosts: boolean;
    accountsPayable: boolean;
    bankStatementIds: string[];
  };
  asOfDate: string;
  generatedPdfs?: {
    balanceSheet?: string;
    incomeStatement?: string;
    jobCosts?: Array<{ lotName: string | null; pdfBase64: string }>;
    accountsPayable?: string;
  };
  customMessage?: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const {
      recipientEmail,
      projectId,
      delivery,
      reports,
      asOfDate,
      generatedPdfs,
      customMessage,
    }: ReportRequest = await req.json();

    console.log("Sending reports for project:", projectId);
    console.log("Selected reports:", reports);
    console.log("As of date:", asOfDate);

    // Format date from YYYY-MM-DD to MM-DD-YYYY
    const formattedDate = asOfDate.split('-').reverse().join('-').replace(/^(\d+)-(\d+)-(\d+)$/, '$2-$1-$3');

    // Get project details
    const { data: project } = await supabase
      .from("projects")
      .select("address, owner_id")
      .eq("id", projectId)
      .single();

    const projectName = project?.address || "Project";
    const ownerId = project?.owner_id;

    // Use pre-generated PDFs from frontend
    const pdfFiles: Array<{ name: string; data: Uint8Array }> = [];

    // Balance Sheet
    if (reports.balanceSheet && generatedPdfs?.balanceSheet) {
      console.log("Using pre-generated Balance Sheet PDF...");
      const balanceSheetPdf = Uint8Array.from(atob(generatedPdfs.balanceSheet), c => c.charCodeAt(0));
      pdfFiles.push({
        name: `Balance_Sheet_as_of_${asOfDate}.pdf`,
        data: balanceSheetPdf,
      });
    }

    // Income Statement
    if (reports.incomeStatement && generatedPdfs?.incomeStatement) {
      console.log("Using pre-generated Income Statement PDF...");
      const incomeStatementPdf = Uint8Array.from(atob(generatedPdfs.incomeStatement), c => c.charCodeAt(0));
      pdfFiles.push({
        name: `Income_Statement_as_of_${asOfDate}.pdf`,
        data: incomeStatementPdf,
      });
    }

    // Job Costs - handle array of lot-specific PDFs
    if (reports.jobCosts && generatedPdfs?.jobCosts && Array.isArray(generatedPdfs.jobCosts)) {
      console.log(`Using ${generatedPdfs.jobCosts.length} pre-generated Job Costs PDFs...`);
      
      for (const lotPdf of generatedPdfs.jobCosts) {
        const pdfData = Uint8Array.from(atob(lotPdf.pdfBase64), c => c.charCodeAt(0));
        const filename = lotPdf.lotName 
          ? `Job_Costs_${lotPdf.lotName.replace(/\s+/g, '_')}_as_of_${asOfDate}.pdf`
          : `Job_Costs_as_of_${asOfDate}.pdf`;
        
        pdfFiles.push({
          name: filename,
          data: pdfData,
        });
      }
    }

    // Accounts Payable
    if (reports.accountsPayable && generatedPdfs?.accountsPayable) {
      console.log("Using pre-generated Accounts Payable PDF...");
      const accountsPayablePdf = Uint8Array.from(atob(generatedPdfs.accountsPayable), c => c.charCodeAt(0));
      pdfFiles.push({
        name: `AP_Aging_Detail_as_of_${asOfDate}.pdf`,
        data: accountsPayablePdf,
      });
    }

    // Bank Statements
    if (reports.bankStatementIds && reports.bankStatementIds.length > 0) {
      console.log("Fetching Bank Statements...");
      const bankStatements = await fetchBankStatements(supabase, projectId, reports.bankStatementIds);
      for (const statement of bankStatements) {
        pdfFiles.push(statement);
      }
    }

    // Helper function to convert Uint8Array to base64 without stack overflow
    function uint8ArrayToBase64(bytes: Uint8Array): string {
      let binary = '';
      const len = bytes.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    }

    // Prepare attachments
    let attachments: Array<{ filename: string; content: string }> = [];

    if (delivery === "combined") {
      // Create ZIP file
      console.log("Creating ZIP file...");
      const zip = new JSZip();
      for (const file of pdfFiles) {
        zip.file(file.name, file.data);
      }
      const zipData = await zip.generateAsync({ type: "uint8array" });
      const zipBase64 = uint8ArrayToBase64(zipData);
      
      attachments = [{
        filename: `Accounting_Reports_${projectName}_as_of_${asOfDate}.zip`,
        content: zipBase64,
      }];
    } else {
      // Individual PDFs
      attachments = pdfFiles.map(file => ({
        filename: file.name,
        content: uint8ArrayToBase64(file.data),
      }));
    }

    // Send email
    console.log("Sending email to:", recipientEmail);
    const emailResponse = await resend.emails.send({
      from: "BuilderSuite ML <noreply@transactional.buildersuiteml.com>",
      to: [recipientEmail],
      subject: `Accounting Reports - ${projectName} (As of ${formattedDate})`,
      html: generateEmailTemplate(projectName, formattedDate, reports, pdfFiles.length, customMessage),
      attachments,
    });

    console.log("Email sent successfully:", emailResponse);

    // Log the send for Employee Activity
    try {
      const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
      const { data: { user } } = await supabase.auth.getUser(token);
      if (user) {
        const { data: u } = await supabase.from("users").select("home_builder_id").eq("id", user.id).maybeSingle();
        await supabase.from("report_email_log").insert({
          sent_by: user.id,
          home_builder_id: u?.home_builder_id || user.id,
          project_id: projectId,
          recipients: recipientEmail,
        });
      }
    } catch (e) {
      console.error("Failed to log report email:", e);
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Error in send-accounting-reports function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
};

async function fetchBankStatements(supabase: any, projectId: string, fileIds: string[]): Promise<Array<{ name: string; data: Uint8Array }>> {
  const { data: files } = await supabase
    .from("project_files")
    .select("*")
    .eq("project_id", projectId)
    .eq("is_deleted", false)
    .in("id", fileIds)
    .like("original_filename", "Bank Statements/%");

  const statements: Array<{ name: string; data: Uint8Array }> = [];

  for (const file of files || []) {
    try {
      const { data: fileData } = await supabase.storage
        .from("project-files")
        .download(file.storage_path);

      if (fileData) {
        const arrayBuffer = await fileData.arrayBuffer();
        const fileName = file.original_filename.replace("Bank Statements/", "");
        statements.push({
          name: fileName,
          data: new Uint8Array(arrayBuffer),
        });
      }
    } catch (error) {
      console.error(`Error fetching bank statement ${file.original_filename}:`, error);
    }
  }

  return statements;
}

function generateEmailTemplate(projectName: string, asOfDate: string, reports: any, fileCount: number, customMessage?: string): string {
  const selectedReports = [];
  if (reports.balanceSheet) selectedReports.push("Balance Sheet");
  if (reports.incomeStatement) selectedReports.push("Income Statement");
  if (reports.jobCosts) selectedReports.push("Job Costs Report");
  if (reports.accountsPayable) selectedReports.push("Accounts Payable Aging");
  if (reports.bankStatementIds && reports.bankStatementIds.length > 0) {
    selectedReports.push(`Bank Statements (${reports.bankStatementIds.length})`);
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>Accounting Reports - ${projectName}</title>
</head>

<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0; padding: 0; width: 100%; height: 100%; background-color: #f5f5f5;">
        <tr>
            <td align="center" valign="top" style="margin: 0; padding: 40px 20px;">
                
                <!-- Main Container -->
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="width: 600px; max-width: 600px; background-color: #ffffff; margin: 0 auto; border-collapse: collapse;">
                    
                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding: 40px 30px; background-color: #000000; margin: 0;">
                            <h1 style="color: #ffffff; font-size: 28px; font-weight: 700; margin: 0 0 10px 0; line-height: 1.2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">Accounting Reports</h1>
                            <p style="color: #ffffff; font-size: 16px; margin: 0; line-height: 1.4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;"><a href="https://maps.google.com/?q=${encodeURIComponent(String(projectName))}" target="_blank" style="color:#ffffff !important;text-decoration:none !important;"><span style="color:#ffffff !important;text-decoration:none !important;">${String(projectName).replace(/ /g, " &#8203;")}</span></a></p>
                        </td>
                    </tr>
                    
                    <!-- Custom Message Section (only shown if message exists) -->
                    ${customMessage ? `
                    <tr>
                        <td style="padding: 30px 30px 0 30px; margin: 0;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="width: 100%; border-collapse: collapse; background-color: #f8f9ff; border: 1px solid #e0e7ff; border-radius: 6px;">
                                <tr>
                                    <td style="padding: 20px; margin: 0;">
                                        <p style="color: #1e293b; font-size: 14px; line-height: 1.6; margin: 0; white-space: pre-wrap; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">${customMessage}</p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    ` : ''}
                    
                    <!-- Main Content -->
                    <tr>
                        <td style="padding: 30px; margin: 0;">
                            
                            <!-- Report Details Section -->
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="width: 100%; border-collapse: collapse; background-color: #ffffff; border: 1px solid #e5e5e5;">
                                <tr>
                                    <td style="padding: 25px; margin: 0;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="width: 100%; border-collapse: collapse;">
                                            <tr>
                                                <td style="margin: 0; padding: 0 0 12px 0;">
                                                    <p style="color: #000000; font-size: 14px; line-height: 1.6; margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
                                                        <strong>Project:</strong> ${projectName}
                                                    </p>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style="margin: 0; padding: 0 0 16px 0;">
                                                    <p style="color: #000000; font-size: 14px; line-height: 1.6; margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
                                                        <strong>As of Date:</strong> ${asOfDate}
                                                    </p>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style="margin: 0; padding: 0 0 8px 0;">
                                                    <p style="color: #000000; font-size: 14px; font-weight: 600; line-height: 1.6; margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
                                                        Reports Included:
                                                    </p>
                                                </td>
                                            </tr>
                                            ${selectedReports.map(report => `
                                            <tr>
                                                <td style="margin: 0; padding: 4px 0 4px 20px;">
                                                    <p style="color: #000000; font-size: 14px; line-height: 1.6; margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
                                                        ✓ ${report}
                                                    </p>
                                                </td>
                                            </tr>
                                            `).join('')}
                                            <tr>
                                                <td style="margin: 0; padding: 16px 0 0 0;">
                                                    <p style="color: #000000; font-size: 14px; line-height: 1.6; margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
                                                        Please find ${fileCount} file${fileCount > 1 ? 's' : ''} attached to this email.
                                                    </p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                            
                        </td>
                    </tr>
                    
                    <!-- Footer -->
                    <tr>
                        <td align="center" style="padding: 30px; background-color: #f8f8f8; margin: 0;">
                            <p style="color: #666666; font-size: 14px; margin: 0; line-height: 1.4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
                                <a href="https://www.buildersuiteml.com" style="color: #666666; text-decoration: underline;" target="_blank">www.buildersuiteml.com</a>
                            </p>
                        </td>
                    </tr>
                    
                </table>
                
            </td>
        </tr>
    </table>
</body>
</html>`;
}

serve(handler);
