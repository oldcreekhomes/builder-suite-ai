const serve = (handler: (req: Request) => Response | Promise<Response>) => Deno.serve(handler);
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { pendingUploadId, projectId } = await req.json();

    if (!pendingUploadId) {
      throw new Error('Missing pendingUploadId');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get the pending upload record
    const { data: upload, error: uploadError } = await supabase
      .from('pending_bill_uploads')
      .select('*')
      .eq('id', pendingUploadId)
      .single();

    if (uploadError || !upload) {
      throw new Error('Upload not found');
    }

    // Extract vendor name from extracted_data
    const vendorName = upload.extracted_data?.vendor_name || upload.extracted_data?.vendor;
    
    if (!vendorName) {
      return new Response(
        JSON.stringify({ success: false, error: 'No vendor name found in extracted data' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Re-matching vendor:', vendorName);

    // Determine effectiveOwnerId (use home_builder_id if uploader is employee)
    const { data: uploaderUser } = await supabase
      .from('users')
      .select('role, home_builder_id')
      .eq('id', upload.owner_id)
      .single();
    
    const effectiveOwnerId = (uploaderUser?.role === 'employee' && uploaderUser?.home_builder_id) 
      ? uploaderUser.home_builder_id 
      : upload.owner_id;

    // Run the matching pipeline
    let vendorId: string | null = null;
    let matchedCompanyName: string | null = null;

    const normalized = normalizeVendorName(vendorName);
    
    // STEP 1: Check vendor aliases
    console.log(`Checking vendor aliases for "${vendorName}" (normalized: "${normalized}")`);
    const { data: aliasMatch } = await supabase
      .from('vendor_aliases')
      .select('company_id, companies(company_name)')
      .eq('owner_id', effectiveOwnerId)
      .eq('normalized_alias', normalized)
      .limit(1)
      .single();
    
    if (aliasMatch?.company_id) {
      vendorId = aliasMatch.company_id;
      matchedCompanyName = (aliasMatch.companies as any)?.company_name || null;
      console.log(`✓ Alias match: "${vendorName}" → "${matchedCompanyName}"`);
    } else {
      // STEP 2: Check for acronym matching
      const isAcronym = (str: string) => {
        const norm = str.replace(/[\s\.]/g, '').toUpperCase();
        return norm.length >= 3 && norm.length <= 8 && /^[A-Z]+$/.test(norm);
      };
      
      const getCompanyInitials = (companyName: string): string => {
        const suffixes = /\b(Inc|LLC|Corp|Corporation|Ltd|Limited|Co|Company|LP|LLP|PLLC|PC)\b\.?$/i;
        const nameWithoutSuffix = companyName.replace(suffixes, '').trim();

        return nameWithoutSuffix
          .split(/[\s\-]+/)
          .filter(Boolean)
          .map(word => {
            const cleaned = word.replace(/[^a-zA-Z0-9]/g, '');
            if (!cleaned) return '';
            if (cleaned.length >= 2 && cleaned.length <= 4 && cleaned === cleaned.toUpperCase()) {
              return cleaned;
            }
            return cleaned[0].toUpperCase();
          })
          .filter(Boolean)
          .join('');
      };
      
      if (isAcronym(vendorName)) {
        const acronym = vendorName.replace(/[\s\.]/g, '').toUpperCase();
        console.log(`Checking acronym match for "${acronym}"`);
        
        const { data: companies } = await supabase
          .from('companies')
          .select('id, company_name')
          .eq('home_builder_id', effectiveOwnerId);
        
        for (const company of companies || []) {
          const initials = getCompanyInitials(company.company_name);
          if (initials === acronym) {
            vendorId = company.id;
            matchedCompanyName = company.company_name;
            console.log(`✓ Acronym match: "${vendorName}" → "${matchedCompanyName}" (${acronym})`);
            break;
          }
        }
      }
      
      // STEP 3: Fuzzy matching
      if (!vendorId) {
        console.log(`Trying fuzzy match for "${vendorName}"`);
        const { data: companies } = await supabase
          .from('companies')
          .select('id, company_name')
          .eq('home_builder_id', effectiveOwnerId);
        
        if (companies && companies.length > 0) {
          let bestMatch: { id: string; score: number; name: string } | null = null;
          
          for (const company of companies) {
            const similarity = calculateVendorSimilarity(vendorName, company.company_name);
            
            if (similarity > 0.8 && (!bestMatch || similarity > bestMatch.score)) {
              bestMatch = { 
                id: company.id, 
                score: similarity, 
                name: company.company_name
              };
            }
          }
          
          if (bestMatch) {
            vendorId = bestMatch.id;
            matchedCompanyName = bestMatch.name;
            console.log(`✓ Fuzzy match: "${vendorName}" → "${matchedCompanyName}" (${(bestMatch.score * 100).toFixed(1)}% confidence)`);
          } else {
            console.log(`✗ No vendor match found for "${vendorName}"`);
          }
        }
      }
    }

    // Resolve effective vendorId — newly matched OR already saved on the upload.
    const existingVendorId = (upload.extracted_data?.vendor_id || upload.extracted_data?.vendorId) as string | undefined;
    const effectiveVendorId = vendorId || existingVendorId || null;

    // Update the pending upload if we found a new vendor match
    if (vendorId && matchedCompanyName) {
      let updatedData = {
        ...upload.extracted_data,
        vendor_id: vendorId,
        vendor: matchedCompanyName
      };

      // If vendor has exactly one cost code, force-assign it across extracted_data and pending_bill_lines
      try {
        const { data: ccLinks, error: ccErr } = await supabase
          .from('company_cost_codes')
          .select(`
            cost_code_id,
            cost_codes (
              id,
              code,
              name
            )
          `)
          .eq('company_id', vendorId);

        if (ccErr) {
          console.error('Error loading vendor cost codes:', ccErr);
        } else if (ccLinks && ccLinks.length === 1 && ccLinks[0].cost_codes) {
          const ccId = ccLinks[0].cost_code_id;
          const cc = ccLinks[0].cost_codes as any;
          const ccDisplay = `${cc.code}: ${cc.name}`;
          console.log(`Forcing single vendor cost code after rematch: ${ccDisplay}`);

          // Update extracted_data line_items
          if (Array.isArray(updatedData.line_items)) {
            updatedData = {
              ...updatedData,
              line_items: updatedData.line_items.map((li: any) => ({
                ...li,
                cost_code_name: ccDisplay,
              })),
            };
          }

          // Update pending_bill_lines rows in DB for this pending upload
          const { error: lineUpdateErr } = await supabase
            .from('pending_bill_lines')
            .update({ cost_code_id: ccId, cost_code_name: ccDisplay })
            .eq('pending_upload_id', pendingUploadId)
            .eq('line_type', 'job_cost');

          if (lineUpdateErr) {
            console.error('Failed to update pending_bill_lines with single cost code:', lineUpdateErr);
          } else {
            console.log('✅ Updated pending_bill_lines with single vendor cost code');
          }
        }
      } catch (e) {
        console.error('Error enforcing single cost code after rematch:', e);
      }

      const { error: updateError } = await supabase
        .from('pending_bill_uploads')
        .update({
          extracted_data: updatedData,
        })
        .eq('id', pendingUploadId);

      if (updateError) {
        throw updateError;
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // PO LINE SYNC: any pending bill line already linked to a PO line MUST
    // mirror that PO line's cost code. The PO line is authoritative — if the
    // AI guessed "2000 SOFT COSTS" but the line is bound to a PO line with
    // "2030 Entitlement Engineering", overwrite to 2030 so the table, the
    // edit dialog, and the PO Status dialog all agree.
    // ─────────────────────────────────────────────────────────────────────
    let lineSyncApplied = 0;
    try {
      const { data: linkedLines } = await supabase
        .from('pending_bill_lines')
        .select('id, cost_code_id, purchase_order_line_id')
        .eq('pending_upload_id', pendingUploadId)
        .not('purchase_order_line_id', 'is', null);

      const polIds = (linkedLines || [])
        .map((l: any) => l.purchase_order_line_id)
        .filter(Boolean);
      if (polIds.length > 0) {
        const { data: polRows } = await supabase
          .from('purchase_order_lines')
          .select('id, cost_code_id')
          .in('id', polIds);
        const polCcMap = new Map<string, string>();
        (polRows || []).forEach((r: any) => {
          if (r.cost_code_id) polCcMap.set(r.id, r.cost_code_id);
        });
        const ccIdsNeeded = Array.from(new Set(polCcMap.values()));
        const ccDisplayMap = new Map<string, string>();
        if (ccIdsNeeded.length > 0) {
          const { data: ccRows } = await supabase
            .from('cost_codes')
            .select('id, code, name')
            .in('id', ccIdsNeeded);
          (ccRows || []).forEach((cc: any) => {
            ccDisplayMap.set(cc.id, `${cc.code}: ${cc.name}`);
          });
        }
        for (const line of linkedLines || []) {
          const targetCcId = polCcMap.get(line.purchase_order_line_id);
          if (!targetCcId) continue;
          if (line.cost_code_id === targetCcId) continue;
          const display = ccDisplayMap.get(targetCcId);
          const { error: syncErr } = await supabase
            .from('pending_bill_lines')
            .update({ cost_code_id: targetCcId, cost_code_name: display })
            .eq('id', line.id);
          if (!syncErr) lineSyncApplied++;
        }
        if (lineSyncApplied > 0) {
          console.log(`✅ PO line cost-code sync applied to ${lineSyncApplied} line(s)`);
        }
      }
    } catch (e) {
      console.error('Error during PO line cost code sync:', e);
    }

    // ─────────────────────────────────────────────────────────────────────
    // PO-AWARE SNAP: when both vendor and project are known, snap each
    // pending bill line's cost code to the vendor's PO cost codes on this project.
    // - If line cost_code is a subcategory (e.g. 2030.1) but its parent (2030)
    //   exists on a PO for this vendor+project → swap to parent.
    // - If vendor has exactly ONE PO with exactly ONE cost code on this
    //   project → force every line to that cost code.
    // ─────────────────────────────────────────────────────────────────────
    let snapApplied = 0;
    if (effectiveVendorId && projectId) {
      try {
        // Fetch POs for this vendor+project (header + lines).
        const { data: pos, error: poErr } = await supabase
          .from('project_purchase_orders')
          .select(`
            id,
            cost_code_id,
            purchase_order_lines ( id, cost_code_id )
          `)
          .eq('project_id', projectId)
          .eq('company_id', effectiveVendorId);

        if (poErr) {
          console.error('Error loading vendor POs for snap:', poErr);
        } else if (pos && pos.length > 0) {
          // Collect every cost code id touched by these POs.
          const ccIds = new Set<string>();
          pos.forEach((po: any) => {
            if (po.cost_code_id) ccIds.add(po.cost_code_id);
            (po.purchase_order_lines || []).forEach((l: any) => {
              if (l.cost_code_id) ccIds.add(l.cost_code_id);
            });
          });

          // Resolve cost code details (code, name) in one query.
          const { data: ccRows } = await supabase
            .from('cost_codes')
            .select('id, code, name')
            .in('id', Array.from(ccIds));

          // Map: code(string) → { id, display "CODE: NAME" }
          const poCostCodes = new Map<string, { id: string; display: string }>();
          (ccRows || []).forEach((cc: any) => {
            poCostCodes.set(String(cc.code), { id: cc.id, display: `${cc.code}: ${cc.name}` });
          });

          if (poCostCodes.size > 0) {
            // Single-PO + single-code shortcut.
            const isSingle = poCostCodes.size === 1;
            const singleEntry = isSingle ? Array.from(poCostCodes.values())[0] : null;

            // Pull current pending lines.
            const { data: pendingLines } = await supabase
              .from('pending_bill_lines')
              .select('id, cost_code_id, cost_code_name, line_type')
              .eq('pending_upload_id', pendingUploadId)
              .eq('line_type', 'job_cost');

            for (const line of pendingLines || []) {
              let newId: string | null = null;
              let newDisplay: string | null = null;

              if (singleEntry) {
                // Force every job-cost line to the single PO cost code.
                if (line.cost_code_id !== singleEntry.id) {
                  newId = singleEntry.id;
                  newDisplay = singleEntry.display;
                }
              } else {
                // Multi-PO/multi-code: try to roll subcategory → parent if parent is on a PO.
                const m = String(line.cost_code_name || '').match(/^([0-9]+(?:\.[0-9]+)?)\s*[:\-]/);
                if (m) {
                  const code = m[1];
                  if (poCostCodes.has(code)) continue; // already on a PO code
                  // Try parent (strip ".x")
                  const parentCode = code.includes('.') ? code.split('.')[0] : null;
                  if (parentCode && poCostCodes.has(parentCode)) {
                    const parent = poCostCodes.get(parentCode)!;
                    newId = parent.id;
                    newDisplay = parent.display;
                  }
                }
              }

              if (newId && newDisplay) {
                const { error: upErr } = await supabase
                  .from('pending_bill_lines')
                  .update({ cost_code_id: newId, cost_code_name: newDisplay })
                  .eq('id', line.id);
                if (!upErr) snapApplied++;
              }
            }

            // Mirror snap into extracted_data.line_items so the UI reflects it on next read.
            if (snapApplied > 0) {
              const ext = upload.extracted_data || {};
              if (Array.isArray(ext.line_items)) {
                const newItems = ext.line_items.map((li: any) => {
                  const m = String(li.cost_code_name || '').match(/^([0-9]+(?:\.[0-9]+)?)\s*[:\-]/);
                  if (singleEntry) return { ...li, cost_code_name: singleEntry.display };
                  if (m) {
                    const code = m[1];
                    if (poCostCodes.has(code)) return li;
                    const parentCode = code.includes('.') ? code.split('.')[0] : null;
                    if (parentCode && poCostCodes.has(parentCode)) {
                      return { ...li, cost_code_name: poCostCodes.get(parentCode)!.display };
                    }
                  }
                  return li;
                });
                await supabase
                  .from('pending_bill_uploads')
                  .update({ extracted_data: { ...ext, line_items: newItems } })
                  .eq('id', pendingUploadId);
              }
              console.log(`✅ PO snap applied to ${snapApplied} line(s)`);
            }
          }
        }
      } catch (e) {
        console.error('Error during PO-aware cost code snap:', e);
      }
    }

    if (vendorId && matchedCompanyName) {
      return new Response(
        JSON.stringify({
          success: true,
          vendor_id: vendorId,
          company_name: matchedCompanyName,
          snap_applied: snapApplied,
          line_sync_applied: lineSyncApplied,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // No new vendor match, but snap / line sync may still have run.
    const anyChange = snapApplied > 0 || lineSyncApplied > 0;
    return new Response(
      JSON.stringify({
        success: anyChange,
        snap_applied: snapApplied,
        line_sync_applied: lineSyncApplied,
        error: anyChange ? null : 'No matching vendor found',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in rematch-pending-bill:', error);
    
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});

// Helper functions
function normalizeVendorName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?/, '') // Drop URL prefix (www.amazon.com -> amazon.com)
    .replace(/\.(com|net|org|us|biz|co|io|shop|store)\b/g, ' ') // Drop web domains (Amazon.com -> Amazon)
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\b(llc|inc|incorporated|corp|corporation|ltd|limited|co|company)\b/gi, '')
    .trim();
}

function calculateVendorSimilarity(str1: string, str2: string): number {
  const s1 = normalizeVendorName(str1);
  const s2 = normalizeVendorName(str2);
  
  if (s1 === s2) return 1.0;
  if (s1.length === 0 || s2.length === 0) return 0.0;
  
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;
  
  if (longer.includes(shorter)) {
    return shorter.length / longer.length;
  }
  
  const distance = levenshteinDistance(s1, s2);
  return 1.0 - distance / Math.max(s1.length, s2.length);
}

function levenshteinDistance(str1: string, str2: string): number {
  const matrix: number[][] = [];
  
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  
  return matrix[str2.length][str1.length];
}
