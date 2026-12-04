import "https://deno.land/x/xhr@0.1.0/mod.ts";
const serve = (handler: (req: Request) => Response | Promise<Response>) => Deno.serve(handler);
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Helper function to convert ArrayBuffer to base64 in chunks
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const CHUNK_SIZE = 8192; // 8KB chunks to avoid stack overflow
  let binary = '';
  
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  
  return btoa(binary);
}

// Helper function to extract keywords from description for similarity matching
function extractKeywords(description: string): string[] {
  if (!description) return [];
  
  // Convert to lowercase and split into words
  const words = description.toLowerCase()
    .replace(/[^\w\s]/g, ' ') // Remove punctuation
    .split(/\s+/)
    .filter(word => word.length > 3); // Only words longer than 3 chars
  
  // Remove common construction stop words
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'from', 'this', 'that', 'have', 'been',
    'work', 'invoice', 'bill', 'payment', 'total', 'amount'
  ]);
  
  return words.filter(word => !stopWords.has(word));
}

// Helper function to calculate similarity between descriptions
function descriptionSimilarity(desc1: string, desc2: string): number {
  const keywords1 = new Set(extractKeywords(desc1));
  const keywords2 = new Set(extractKeywords(desc2));
  
  if (keywords1.size === 0 || keywords2.size === 0) return 0;
  
  // Calculate Jaccard similarity (intersection / union)
  const intersection = new Set([...keywords1].filter(k => keywords2.has(k)));
  const union = new Set([...keywords1, ...keywords2]);
  
  return intersection.size / union.size;
}

// Normalize vendor name for comparison
function normalizeVendorName(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?/, '') // Drop URL prefix (www.amazon.com -> amazon.com)
    .replace(/\.(com|net|org|us|biz|co|io|shop|store)\b/g, ' ') // Drop web domains (Amazon.com -> Amazon)
    .replace(/[^a-z0-9\s]/g, '') // Remove all non-alphanumeric except spaces (including +)
    .replace(/\s+/g, ' ') // Normalize whitespace
    .replace(/\b(llc|inc|incorporated|corp|corporation|ltd|limited|co|company)\b/gi, '') // Remove common suffixes
    .trim();
}

// Calculate similarity between two strings (Levenshtein distance-based)
function calculateSimilarity(str1: string, str2: string): number {
  const norm1 = normalizeVendorName(str1);
  const norm2 = normalizeVendorName(str2);
  
  if (norm1 === norm2) return 1.0; // Perfect match
  if (norm1.length === 0 || norm2.length === 0) return 0.0;
  
  // Calculate Levenshtein distance
  const matrix: number[][] = [];
  const len1 = norm1.length;
  const len2 = norm2.length;
  
  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = norm1[i - 1] === norm2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,     // deletion
        matrix[i][j - 1] + 1,     // insertion
        matrix[i - 1][j - 1] + cost  // substitution
      );
    }
  }
  
  const distance = matrix[len1][len2];
  const maxLen = Math.max(len1, len2);
  
  return maxLen === 0 ? 1.0 : 1.0 - (distance / maxLen);
}

// Helper function to normalize payment terms to standard values
function normalizePaymentTerms(terms: string | null | undefined): string | null {
  if (!terms) return null;
  
  const normalized = terms.toLowerCase().trim();
  
  // Net 15 variations
  if (normalized.match(/\b(net\s*15|n\s*15|15\s*days?|within\s*15\s*days?)\b/i)) {
    return 'net-15';
  }
  
  // Net 30 variations
  if (normalized.match(/\b(net\s*30|n\s*30|30\s*days?|within\s*30\s*days?|pay\s*within\s*30\s*days?|please\s*pay\s*within\s*30\s*days?)\b/i)) {
    return 'net-30';
  }
  
  // Net 60 variations
  if (normalized.match(/\b(net\s*60|n\s*60|60\s*days?|within\s*60\s*days?)\b/i)) {
    return 'net-60';
  }
  
  // Due on receipt variations
  if (normalized.match(/\b(due\s*on\s*receipt|upon\s*receipt|receipt|cod|cash\s*on\s*delivery|immediate|net\s*0)\b/i)) {
    return 'due-on-receipt';
  }
  
  // Default to net-30 if we can't parse it
  console.log(`Warning: Could not normalize payment terms "${terms}", defaulting to net-30`);
  return 'net-30';
}

// Infer payment terms from date difference (smart date-based inference)
function inferTermsFromDates(billDate: string | null, dueDate: string | null): string | null {
  if (!billDate || !dueDate) return null;
  
  try {
    const bill = new Date(billDate);
    const due = new Date(dueDate);
    
    // Calculate difference in days
    const diffTime = Math.abs(due.getTime() - bill.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    console.log(`📅 Date difference: ${diffDays} days (${billDate} to ${dueDate})`);
    
    // Map to standard terms with ranges (allowing for month length variations)
    if (diffDays <= 2) {
      console.log('  → Inferred: due-on-receipt');
      return 'due-on-receipt';
    }
    if (diffDays >= 13 && diffDays <= 17) {
      console.log('  → Inferred: net-15');
      return 'net-15';
    }
    if (diffDays >= 28 && diffDays <= 32) {
      console.log('  → Inferred: net-30');
      return 'net-30';
    }
    if (diffDays >= 58 && diffDays <= 62) {
      console.log('  → Inferred: net-60');
      return 'net-60';
    }
    
    // Wider ranges for edge cases (allow ±3 days)
    if (diffDays >= 25 && diffDays <= 35) {
      console.log('  → Inferred: net-30 (wider range)');
      return 'net-30';
    }
    if (diffDays >= 55 && diffDays <= 65) {
      console.log('  → Inferred: net-60 (wider range)');
      return 'net-60';
    }
    if (diffDays >= 10 && diffDays <= 20) {
      console.log('  → Inferred: net-15 (wider range)');
      return 'net-15';
    }
    
    console.log(`  ℹ️ Could not map ${diffDays} days to a standard term`);
    return null;
  } catch (e) {
    console.error('Error calculating date difference:', e);
    return null;
  }
}

// Extract company initials/acronym (e.g., "JZ Structural Engineering" -> "JZSE")
// Handles multi-letter acronyms like "JZ" correctly and ignores legal suffixes
function getCompanyInitials(companyName: string): string {
  // Common legal suffixes to ignore
  const suffixes = /\b(Inc|LLC|Corp|Corporation|Ltd|Limited|Co|Company|LP|LLP|PLLC|PC)\b\.?$/i;
  
  // Remove suffixes first
  const nameWithoutSuffix = companyName.replace(suffixes, '').trim();
  
  return nameWithoutSuffix
    .split(/[\s\-]+/)
    .filter(word => word.length > 0)
    .map(word => {
      // Remove punctuation from word
      const cleaned = word.replace(/[^a-zA-Z0-9]/g, '');
      if (cleaned.length === 0) return '';
      
      // If word is already a 2-4 letter acronym (all uppercase), use all letters
      if (cleaned.length >= 2 && cleaned.length <= 4 && cleaned === cleaned.toUpperCase()) {
        return cleaned;
      }
      
      // Otherwise, take just the first letter
      return cleaned[0].toUpperCase();
    })
    .filter(part => part.length > 0)
    .join('');
}

// Check if string looks like an acronym (3-8 uppercase letters, maybe with spaces/periods)
function isAcronymLike(str: string): boolean {
  const normalized = str.replace(/[\s\.]/g, '').toUpperCase();
  return normalized.length >= 3 && normalized.length <= 8 && /^[A-Z]+$/.test(normalized);
}

// Find matching vendor in database - now with alias and acronym support
async function findMatchingVendor(vendorName: string, supabase: any, ownerId: string): Promise<string | null> {
  if (!vendorName) return null;
  
  const normalized = normalizeVendorName(vendorName);
  
  // STEP 1: Check vendor aliases first (fastest, most accurate)
  console.log(`Checking vendor aliases for "${vendorName}" (normalized: "${normalized}")`);
  const { data: aliasMatch } = await supabase
    .from('vendor_aliases')
    .select('company_id, companies(company_name)')
    .eq('owner_id', ownerId)
    .eq('normalized_alias', normalized)
    .limit(1)
    .single();
  
  if (aliasMatch?.company_id) {
    const companyName = aliasMatch.companies?.company_name || 'matched company';
    console.log(`✓ Alias match: "${vendorName}" → "${companyName}" (via learned alias)`);
    return aliasMatch.company_id;
  }
  
  // STEP 2: Check for acronym matching (e.g., "JZSC" → "JZ Structural Consulting")
  if (isAcronymLike(vendorName)) {
    const acronym = vendorName.replace(/[\s\.]/g, '').toUpperCase();
    console.log(`Checking acronym match for "${acronym}"`);
    
    const { data: companies } = await supabase
      .from('companies')
      .select('id, company_name')
      .eq('home_builder_id', ownerId);
    
    for (const company of companies || []) {
      const initials = getCompanyInitials(company.company_name);
      if (initials === acronym) {
        console.log(`✓ Acronym match: "${vendorName}" → "${company.company_name}" (${acronym})`);
        return company.id;
      }
    }
  }
  
  // STEP 3: Fuzzy matching (existing fallback)
  console.log(`Trying fuzzy match for "${vendorName}"`);
  const { data: companies } = await supabase
    .from('companies')
    .select('id, company_name')
    .eq('home_builder_id', ownerId);
  
  if (!companies || companies.length === 0) return null;
  
  let bestMatch: { id: string; score: number; name: string } | null = null;
  
  for (const company of companies) {
    const similarity = calculateSimilarity(vendorName, company.company_name);
    
    if (similarity > 0.8 && (!bestMatch || similarity > bestMatch.score)) {
      bestMatch = { id: company.id, score: similarity, name: company.company_name };
    }
  }
  
  if (bestMatch) {
    console.log(`✓ Fuzzy match: "${vendorName}" → "${bestMatch.name}" (${(bestMatch.score * 100).toFixed(1)}% confidence)`);
    return bestMatch.id;
  }
  
  console.log(`✗ No match found for "${vendorName}"`);
  return null;
}

/**
 * Auto-assign cost code using intelligent inference:
 * 1. If vendor has exactly one cost code → force-assign it
 * 2. If vendor has multiple codes but one is used 70%+ historically → auto-assign it
 * 3. Otherwise, let AI decide
 */
async function autoAssignCostCode(
  vendorId: string,
  vendorName: string,
  lineItems: any[],
  supabase: any,
  ownerId: string
): Promise<any[]> {
  try {
    // Step 1: Check if vendor has cost codes assigned
    const { data: vendorCostCodes, error } = await supabase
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
    
    if (error) {
      console.error('Error fetching vendor cost codes:', error);
      return lineItems;
    }
    
    // Case 1: Vendor has exactly one cost code → force-assign it
    if (vendorCostCodes?.length === 1) {
      const costCode = vendorCostCodes[0].cost_codes;
      if (!costCode) {
        console.log('  Cost code data missing');
        return lineItems;
      }
      
      console.log(`✅ Vendor has exactly 1 cost code: ${costCode.code}: ${costCode.name}`);
      
      const updatedItems = lineItems.map((item: any) => {
        console.log(`  → Forcing single vendor cost code on line ${item.line_number}: "${item.description || item.memo}"`);
        return {
          ...item,
          cost_code_name: `${costCode.code}: ${costCode.name}`
        };
      });
      
      console.log(`✅ Forced single cost code on ${updatedItems.length} line item(s)`);
      return updatedItems;
    }
    
    // Case 2: Vendor has multiple cost codes → check historical usage patterns
    if (vendorCostCodes && vendorCostCodes.length > 1) {
      console.log(`  Vendor has ${vendorCostCodes.length} cost codes - checking historical patterns...`);
      
      // Query historical usage from bill_categorization_examples
      const { data: examples } = await supabase
        .from('bill_categorization_examples')
        .select('cost_code_name')
        .eq('owner_id', ownerId)
        .ilike('vendor_name', vendorName);
      
      if (examples && examples.length >= 3) {
        // Count occurrences of each cost code
        const counts: Record<string, number> = {};
        examples.forEach((ex: any) => {
          if (ex.cost_code_name) {
            counts[ex.cost_code_name] = (counts[ex.cost_code_name] || 0) + 1;
          }
        });
        
        // Find dominant code (70%+ usage)
        const total = examples.length;
        for (const [code, count] of Object.entries(counts)) {
          const percentage = (count / total) * 100;
          if (percentage >= 70) {
            console.log(`✅ Historical dominance: "${code}" used ${percentage.toFixed(0)}% of time (${count}/${total} invoices)`);
            
            const updatedItems = lineItems.map((item: any) => {
              console.log(`  → Auto-assigning dominant cost code to line ${item.line_number}: "${item.description || item.memo}"`);
              return {
                ...item,
                cost_code_name: code
              };
            });
            
            console.log(`✅ Auto-assigned dominant cost code to ${updatedItems.length} line item(s)`);
            return updatedItems;
          }
        }
        
        // Log what was found for debugging
        const sortedCodes = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([code, count]) => `${code}: ${((count / total) * 100).toFixed(0)}%`);
        console.log(`  No dominant cost code (need 70%+). Distribution: ${sortedCodes.join(', ')}`);
      } else {
        console.log(`  Only ${examples?.length || 0} historical examples (need 3+ for pattern analysis)`);
      }
    }
    
    // Case 3: No auto-assignment possible
    return lineItems;
  } catch (e) {
    console.error('Error in autoAssignCostCode:', e);
    return lineItems;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let requestBody: any;
  try {
    requestBody = await req.json();
    const { pendingUploadId, pdfText, pageImages, enrichContactOnly, projectId: projectIdFromBody } = requestBody;

    if (!pendingUploadId) {
      throw new Error('pendingUploadId is required');
    }

    console.log('Processing bill extraction for upload:', pendingUploadId, enrichContactOnly ? '(contact enrichment mode)' : '');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');

    if (!lovableApiKey) {
      throw new Error('LOVABLE_API_KEY is not configured');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get the pending upload record
    const { data: pendingUpload, error: fetchError } = await supabase
      .from('pending_bill_uploads')
      .select('*')
      .eq('id', pendingUploadId)
      .single();

    if (fetchError || !pendingUpload) {
      throw new Error('Pending upload not found');
    }

    // Determine effectiveOwnerId (use home_builder_id if uploader is NOT owner)
    // This covers ALL non-owner roles: employee, accountant, construction_manager, project_manager, etc.
    const { data: uploaderUser } = await supabase
      .from('users')
      .select('role, home_builder_id')
      .eq('id', pendingUpload.owner_id)
      .single();
    
    const effectiveOwnerId = (uploaderUser?.role !== 'owner' && uploaderUser?.home_builder_id) 
      ? uploaderUser.home_builder_id 
      : pendingUpload.owner_id;
    
    console.log('Effective owner for data queries:', effectiveOwnerId, '(uploader role:', uploaderUser?.role, ')');

    // Fetch user's accounts and cost codes for categorization (using effectiveOwnerId)
    const { data: accounts } = await supabase
      .from('accounts')
      .select('id, code, name, type')
      .eq('owner_id', effectiveOwnerId)
      .eq('is_active', true)
      .order('code');

    const { data: costCodesRaw } = await supabase
      .from('cost_codes')
      .select('id, code, name, category, parent_group')
      .eq('owner_id', effectiveOwnerId)
      .order('code');

    // PARENT-ONLY: never expose subcategory cost codes (codes like "2030.1") to the AI.
    // POs are written against parent codes only, so bill lines must roll up to parents.
    const costCodes = (costCodesRaw || []).filter(
      (c: any) => !c.parent_group && !String(c.code || '').includes('.')
    );


    // Map of any code → parent display "CODE: NAME" for rolling subcategories up to parent.
    const parentByCode = new Map<string, string>();
    const parentCodeByCode = new Map<string, string>();
    (costCodesRaw || []).forEach((c: any) => {
      const codeStr = String(c.code || '');
      const isParent = !c.parent_group && !codeStr.includes('.');
      if (isParent) {
        parentByCode.set(codeStr, `${codeStr}: ${c.name}`);
        parentCodeByCode.set(codeStr, codeStr);
      }
    });
    // Second pass: for subcategories, point them to the parent display when known.
    (costCodesRaw || []).forEach((c: any) => {
      const codeStr = String(c.code || '');
      const parentCode = c.parent_group || (codeStr.includes('.') ? codeStr.split('.')[0] : null);
      if (parentCode && parentByCode.has(parentCode)) {
        parentByCode.set(codeStr, parentByCode.get(parentCode)!);
        parentCodeByCode.set(codeStr, parentCode);
      }
    });

    // Roll any "CODE: NAME" string up to its parent display when it's a subcategory.
    const rollCostCodeNameToParent = (display: string | null | undefined): string | null => {
      if (!display) return null;
      const m = String(display).match(/^([0-9]+(?:\.[0-9]+)?)\s*:/);
      if (!m) return display;
      const code = m[1];
      return parentByCode.get(code) || display;
    };

    const { data: companiesWithCostCodes } = await supabase
      .from('companies')
      .select(`
        id,
        company_name,
        company_cost_codes (
          cost_code_id,
          cost_codes (
            id,
            code,
            name,
            category
          )
        )
      `)
      .eq('home_builder_id', effectiveOwnerId);

    // Fetch categorization examples for AI learning with smart prioritization
    // Strategy: Get more examples and let the AI see vendor-specific patterns
    const { data: allLearningExamplesRaw } = await supabase
      .from('bill_categorization_examples')
      .select('vendor_name, description, account_name, cost_code_name, created_at')
      .eq('owner_id', effectiveOwnerId)
      .order('created_at', { ascending: false })
      .limit(100); // Fetch more to allow smart filtering

    // Sanitize learning examples: roll any subcategory cost codes up to their parent
    // so historical mis-picks don't re-train the AI on child codes.
    const allLearningExamples = (allLearningExamplesRaw || []).map((ex: any) => ({
      ...ex,
      cost_code_name: rollCostCodeNameToParent(ex.cost_code_name),
    }));

    // Smart prioritization: Group by vendor and description similarity
    const learningExamples = allLearningExamples.slice(0, 50); // Will use top 50 in prompt
    
    // Create vendor-specific learning summary for the AI
    const vendorPatterns = new Map<string, Array<any>>();
    allLearningExamples?.forEach(example => {
      const vendor = example.vendor_name?.toLowerCase() || 'unknown';
      if (!vendorPatterns.has(vendor)) {
        vendorPatterns.set(vendor, []);
      }
      vendorPatterns.get(vendor)!.push(example);
    });

    // Build vendor learning summary with statistical confidence
    let vendorLearningSummary = '';
    if (vendorPatterns.size > 0) {
      vendorLearningSummary = '\n\n🎯 VENDOR-SPECIFIC PATTERNS (learned from past approvals):\n';
      for (const [vendor, examples] of vendorPatterns.entries()) {
        if (examples.length >= 2) { // Only show patterns with 2+ examples
          const totalInvoices = examples.length;
          vendorLearningSummary += `\n${vendor.toUpperCase()} (${totalInvoices} past invoices):\n`;
          
          // Calculate cost code statistics
          const costCodeCounts = new Map<string, number>();
          examples.forEach(ex => {
            if (ex.cost_code_name) {
              costCodeCounts.set(ex.cost_code_name, (costCodeCounts.get(ex.cost_code_name) || 0) + 1);
            }
          });
          const sortedCodes = Array.from(costCodeCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4);
          
          if (sortedCodes.length > 0) {
            vendorLearningSummary += `  Cost Codes:\n`;
            sortedCodes.forEach(([code, count], idx) => {
              const percentage = ((count / totalInvoices) * 100).toFixed(0);
              const indicator = idx === 0 ? ' ← most common' : '';
              vendorLearningSummary += `    • ${code} - ${percentage}% (${count}/${totalInvoices} invoices)${indicator}\n`;
            });
            
            // Add decision guidance
            const topPercentage = (sortedCodes[0][1] / totalInvoices) * 100;
            if (topPercentage >= 70) {
              vendorLearningSummary += `  ✅ DECISION: Strong pattern (${topPercentage.toFixed(0)}%+). Use "${sortedCodes[0][0]}" unless description clearly indicates otherwise.\n`;
            } else {
              vendorLearningSummary += `  ⚖️ DECISION: No dominant pattern (need 70%+). Analyze line item descriptions to choose.\n`;
            }
          }
          
          // Show common description keywords
          const allKeywords = new Set<string>();
          examples.forEach(ex => {
            if (ex.description) {
              extractKeywords(ex.description).forEach(kw => allKeywords.add(kw));
            }
          });
          
          if (allKeywords.size > 0) {
            const topKeywords = Array.from(allKeywords).slice(0, 5);
            vendorLearningSummary += `  Common terms: ${topKeywords.join(', ')}\n`;
          }
        }
      }
      
      vendorLearningSummary += '\n💡 When you see these vendors, strongly prefer their historical cost codes!\n';
    }

    console.log(`Found ${accounts?.length || 0} accounts, ${costCodes?.length || 0} cost codes, and ${learningExamples?.length || 0} past categorizations for AI learning`);

    // ============================================================
    // PROJECT-SCOPED PO CONTEXT
    // The user uploaded this bill from a specific project page. Load every PO on
    // that project (with lines, vendor names, and cost codes) so the AI can match
    // invoice line items directly to PO lines for THIS project's vendors only.
    // No cross-project search — POs are strictly filtered by project_id.
    // ============================================================
    const effectiveProjectId: string | null = projectIdFromBody || pendingUpload.project_id || null;
    type POLineCtx = { id: string; cost_code_id: string | null; cost_code_display: string | null; description: string | null; quantity: number | null; unit_cost: number | null; amount: number | null };
    type POCtx = { id: string; po_number: string | null; vendor_id: string; vendor_name: string; lines: POLineCtx[] };
    let projectPOs: POCtx[] = [];
    let projectPOContext = '';

    if (effectiveProjectId) {
      const { data: poRows, error: poErr } = await supabase
        .from('project_purchase_orders')
        .select(`
          id, po_number, company_id, cost_code_id, status,
          companies:company_id ( id, company_name ),
          purchase_order_lines ( id, cost_code_id, description, quantity, unit_cost, amount, line_number )
        `)
        .eq('project_id', effectiveProjectId);

      if (poErr) {
        console.warn('Could not load project POs for context:', poErr.message);
      } else if (poRows && poRows.length > 0) {
        // Build cost-code id → display lookup using the already-loaded costCodesRaw set
        const ccById = new Map<string, string>();
        (costCodesRaw || []).forEach((c: any) => {
          // Roll up subcategories to parent display so PO context shows parents only
          const codeStr = String(c.code || '');
          const isParent = !c.parent_group && !codeStr.includes('.');
          const display = isParent ? `${codeStr}: ${c.name}` : (parentByCode.get(codeStr) || `${codeStr}: ${c.name}`);
          ccById.set(c.id, display);
        });

        projectPOs = poRows.map((po: any) => {
          const headerCC = po.cost_code_id;
          const lines: POLineCtx[] = (po.purchase_order_lines && po.purchase_order_lines.length > 0)
            ? po.purchase_order_lines.map((l: any) => ({
                id: l.id,
                cost_code_id: l.cost_code_id || headerCC || null,
                cost_code_display: ccById.get(l.cost_code_id || headerCC || '') || null,
                description: l.description || null,
                quantity: l.quantity ?? null,
                unit_cost: l.unit_cost ?? null,
                amount: l.amount ?? null,
              }))
            : (headerCC ? [{
                id: po.id, // synthetic line id == po id when no lines exist
                cost_code_id: headerCC,
                cost_code_display: ccById.get(headerCC) || null,
                description: null,
                quantity: null,
                unit_cost: null,
                amount: po.total_amount ?? null,
              }] : []);

          return {
            id: po.id,
            po_number: po.po_number || null,
            vendor_id: po.company_id,
            vendor_name: po.companies?.company_name || 'Unknown vendor',
            lines,
          };
        });

        if (projectPOs.length > 0) {
          const poBlocks = projectPOs.map((po) => {
            const linesTxt = po.lines.map((l) => {
              const parts = [
                l.cost_code_display ? `cost_code="${l.cost_code_display}"` : null,
                l.description ? `desc="${l.description}"` : null,
                l.amount != null ? `amount=${l.amount}` : null,
              ].filter(Boolean).join(', ');
              return `    - ${parts}`;
            }).join('\n');
            return `  PO ${po.po_number || po.id} — Vendor: ${po.vendor_name}\n${linesTxt}`;
          }).join('\n');

          projectPOContext = `\n\n📌 PURCHASE ORDERS ON THIS PROJECT (the bill was uploaded inside this project; match line items to these PO lines whenever the vendor matches):\n${poBlocks}\n\nRULES FOR PO MATCHING:\n- If the bill's vendor matches a vendor above, every bill line MUST use a cost code that appears on that vendor's PO line(s).\n- Match each bill line to the PO line whose description most closely matches (e.g. invoice line "Stormwater and Environmental Management" → PO line with the same/similar description).\n- If a vendor has only ONE PO with ONE cost code on this project, use that cost code for every bill line from that vendor — no exceptions.\n- Never invent a cost code that is not on this vendor's PO when a PO exists on this project for them.\n`;
          console.log(`✓ Loaded ${projectPOs.length} project PO(s) for AI context (project ${effectiveProjectId})`);
        }
      }
    } else {
      console.log('No project_id available — skipping project-scoped PO context');
    }

    // Update status to processing
    await supabase
      .from('pending_bill_uploads')
      .update({ status: 'processing' })
      .eq('id', pendingUploadId);

    // Only download file if we need to process it as an image (no text/pageImages provided)
    let base64 = '';
    if (!pdfText && !pageImages) {
      const downloadStartTime = Date.now();
      const { data: fileData, error: downloadError } = await supabase
        .storage
        .from('bill-attachments')
        .download(pendingUpload.file_path);

      if (downloadError || !fileData) {
        console.error('Download error:', downloadError);
        throw new Error(`Couldn't download file from storage: ${downloadError?.message || 'Unknown error'}`);
      }

      const arrayBuffer = await fileData.arrayBuffer();
      const fileSizeKB = (arrayBuffer.byteLength / 1024).toFixed(2);
      console.log(`Downloaded file: ${fileSizeKB}KB, took ${Date.now() - downloadStartTime}ms`);
      
      const conversionStartTime = Date.now();
      base64 = arrayBufferToBase64(arrayBuffer);
      console.log(`Base64 conversion took ${Date.now() - conversionStartTime}ms`);
    }

    // Prepare AI extraction request with retry logic
    const extractionStartTime = Date.now();
    let response;
    let retryCount = 0;
    const maxRetries = 2;

    // Build categorization context
    const accountsContext = accounts && accounts.length > 0
      ? `\n\nAvailable Accounts:\n${accounts.map(a => `- ${a.code}: ${a.name} (${a.type})`).join('\n')}`
      : '';
    
    const costCodesContext = costCodes && costCodes.length > 0
      ? `\n\nAvailable Cost Codes:\n${costCodes.map(c => `- ${c.code}: ${c.name}${c.category ? ` (${c.category})` : ''}`).join('\n')}`
      : '';

    // Build company-cost code context for smart assignment.
    // Roll any subcategory cost code attached to a company up to its parent so the
    // AI never sees (or returns) a child code.
    const companyContext = companiesWithCostCodes && companiesWithCostCodes.length > 0
      ? `\n\nCOMPANY-SPECIFIC COST CODES:\n${companiesWithCostCodes.map(company => {
          const seen = new Set<string>();
          const costCodes = company.company_cost_codes
            .map((cc: any) => cc.cost_codes)
            .filter(Boolean)
            .map((cc: any) => {
              const codeStr = String(cc.code || '');
              const isParent = !codeStr.includes('.');
              if (isParent) return cc;
              const parentCode = codeStr.split('.')[0];
              const parentDisplay = parentByCode.get(codeStr);
              if (!parentDisplay) return cc; // unknown parent — leave as-is
              return { ...cc, code: parentCode, name: parentDisplay.replace(/^[^:]+:\s*/, '') };
            })
            .filter((cc: any) => {
              const key = String(cc.code);
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });

          if (costCodes.length === 0) return null;

          return `- ${company.company_name}:\n${costCodes.map((cc: any) =>
            `  * ${cc.code}: ${cc.name}${cc.category ? ` (${cc.category})` : ''}`
          ).join('\n')}`;
        }).filter(Boolean).join('\n')}`
      : '';

    // Build learning examples context (few-shot learning)
    const learningContext = learningExamples && learningExamples.length > 0
      ? `\n\nPAST CATEGORIZATION EXAMPLES (learn from these patterns):\n${learningExamples.map((ex, idx) => 
          `${idx + 1}. Vendor: ${ex.vendor_name}\n   Description: "${ex.description}"\n   → Account: ${ex.account_name || 'none'}, Cost Code: ${ex.cost_code_name || 'none'}`
        ).join('\n')}\n\nUse these examples to learn categorization patterns. When you see similar descriptions, apply the same categorization logic.`
      : '';

    // Use different prompt based on enrichContactOnly flag
    const systemPrompt = enrichContactOnly 
      ? `You are an AI that extracts ONLY vendor contact information from bills/invoices.

⚠️ CRITICAL: FIELD NAMING REQUIREMENT ⚠️
ALL field names MUST use snake_case (e.g., vendor_name, vendor_address).
DO NOT use camelCase (e.g., vendorName, vendorAddress) - the system will REJECT camelCase.

Extract ONLY the following vendor contact information and return as valid JSON:
{
  "vendor_name": "string - company name from invoice",
  "vendor_address": "string - COMPLETE address from letterhead/header/footer, or null",
  "vendor_phone": "string - phone number from letterhead/header/footer, or null",
  "vendor_website": "string - website from letterhead/header/footer, or null"
}

VENDOR CONTACT EXTRACTION RULES:
- Look in letterhead (top), header, footer, contact section, return address area
- vendor_address: Extract COMPLETE address with street, suite, city, state, ZIP
  * Example: "123 Business Park Dr, Suite 200, Austin, TX 78701"
  * Combine multi-line addresses into single string with commas
- vendor_phone: Extract exactly as shown (any format)
- vendor_website: Extract exactly as shown (www.example.com, example.com, https://...)
- If contact info NOT visible, set to null
- DO NOT fabricate or guess

Return ONLY the JSON object with these 4 fields, no additional text.`
      : `You are an AI that extracts and categorizes structured data from construction company bills/invoices.${accountsContext}${costCodesContext}${companyContext}${projectPOContext}${learningContext}${vendorLearningSummary}

⚠️ CRITICAL: FIELD NAMING REQUIREMENT ⚠️
ALL field names MUST use snake_case (e.g., vendor_name, bill_date).
DO NOT use camelCase (e.g., vendorName, billDate) - the system will REJECT camelCase.

EXAMPLE OUTPUT (note the exact field names):
{
  "vendor_name": "ELG CONSULTING",
  "vendor_address": "123 Business Park Dr, Suite 200, Austin, TX 78701",
  "vendor_phone": "(512) 555-1234",
  "vendor_website": "www.elgconsulting.com",
  "bill_date": "2025-07-01",
  "due_date": "2025-07-16",
  "reference_number": "223",
  "terms": "Net 15",
  "line_items": [
    {
      "description": "Project Management - June",
      "quantity": 1,
      "unit_cost": 225,
      "amount": 225,
      "memo": null,
      "account_name": "Job Costs",
      "cost_code_name": "4020: Project Manager"
    }
  ],
  "total_amount": 225
}

Extract the following information and return as valid JSON:
{
  "vendor_name": "string - REQUIRED, company name from invoice",
  "vendor_address": "string - EXTRACT when visible on invoice (letterhead/header/footer), or null",
  "vendor_phone": "string - EXTRACT when visible on invoice (letterhead/header/footer), or null",
  "vendor_website": "string - EXTRACT when visible on invoice (letterhead/header/footer), or null",
  "bill_date": "YYYY-MM-DD - REQUIRED",
  "due_date": "YYYY-MM-DD or null",
  "reference_number": "string or null",
  "terms": "string - Payment terms EXACTLY as shown (e.g., 'Net 15', 'Net 30'), or null",
  "line_items": [
    {
      "description": "string",
      "quantity": number,
      "unit_cost": number,
      "amount": number,
      "memo": "string or null",
      "account_name": "string - exact match from available accounts, or null",
      "cost_code_name": "string - MUST be in format 'CODE: NAME' (e.g., '4020: Project Manager'), or null",
      "po_reference": "string - PO number printed ON THIS LINE if visible (e.g. 'PO2025-923T-0036', '2025-923T-0027'), or null"
    }
  ],
  "total_amount": number
}

PO REFERENCE EXTRACTION (CRITICAL):
- Many invoices print a Purchase Order number next to each line item, in a "Customer PO", "PO #", "P.O.", "Job #", or memo column.
- For EACH line item, capture that PO number into "po_reference" EXACTLY as printed.
- Recognize patterns like: "PO2025-923T-0036", "PO# 2025-923T-0027", "P.O. 1234", "Customer PO: 2025-923T-0035", "Job #2025-923T-0036", or a bare token like "2025-923T-0036" appearing in the description column.
- If different lines reference different POs, each line gets its OWN po_reference. Do NOT copy one line's PO to another line.
- If no PO is printed for a line, set po_reference to null.

WORKED EXAMPLE (multi-PO invoice):
An invoice from "AN EXTERIOR INC." total $27,180 with three rows:
  Row 1: "Siding - PO2025-923T-0035"   $20,350
  Row 2: "Exterior Trim - PO2025-923T-0036"   $2,800
  Row 3: "Cornice - PO#2025-923T-0027"   $4,030
Must produce THREE separate line_items, each with its own amount, description, cost_code_name, AND po_reference (e.g. "2025-923T-0035", "2025-923T-0036", "2025-923T-0027").

VENDOR CONTACT INFORMATION - CRITICAL EXTRACTION RULES:
⚠️ ALWAYS extract vendor contact information when visible on the invoice
- Look in MULTIPLE locations: letterhead (top), header section, footer, contact section, return address area
- vendor_address: Extract COMPLETE address including street, suite/unit, city, state, ZIP code
  * Example: "123 Business Park Dr, Suite 200, Austin, TX 78701"
  * May span multiple lines - combine into single string with commas
- vendor_phone: Extract phone number in any format
  * Common formats: (123) 456-7890, 123-456-7890, 123.456.7890, +1-123-456-7890
  * Return exactly as shown, including formatting
- vendor_website: Extract website/URL
  * May include: www.example.com, example.com, https://example.com
  * Return exactly as shown
- If contact information is NOT visible on the invoice, set to null
- DO NOT fabricate or guess contact information

CRITICAL DATE EXTRACTION RULES:
- Extract dates EXACTLY as they appear on the document
- Look for fields labeled: "Invoice Date:", "Date:", "Bill Date:", "Dated:", etc.
- Look for due date fields labeled: "Due Date:", "Payment Due:", "Due:", etc.
- DO NOT perform any timezone conversions or date calculations
- DO NOT adjust dates by adding or subtracting days
- Common date formats: MM/DD/YYYY, DD/MM/YYYY, YYYY-MM-DD
- If the invoice shows "07/01/2025", return "2025-07-01" (NOT "2025-06-30")
- If ambiguous (e.g., "01/07/2025" could be Jan 7 or Jul 1), use US format (MM/DD/YYYY) unless clearly indicated otherwise

IMPORTANT PAYMENT TERMS:
- Look carefully for payment terms on the document (often labeled as "Terms:", "Payment Terms:", "Net:", etc.)
- Extract the EXACT text shown (e.g., if it says "Net 15", return "Net 15", NOT "Net 30")
- Common formats include: Net 15, Net 30, Net 45, Net 60, Due on receipt, COD, 2/10 Net 30
- If no payment terms are visible, return null

IMPORTANT CATEGORIZATION: For each line item, analyze the description and match it to the most appropriate account and cost code from the lists above. 
- For "account_name", return the exact account name from the available accounts list
- For "cost_code_name", return the cost code in format "CODE: NAME" exactly as shown in the available cost codes list (e.g., "4020: Project Manager")
- If you cannot confidently match a line item, leave account_name and/or cost_code_name as null
- Common patterns: "Job Costs" account is typically for project-related expenses like materials, labor, subcontractors, project management, etc.

⚠️ PARENT CODES ONLY (CRITICAL):
- NEVER return a subcategory cost code. Subcategory codes contain a "." (e.g. "2030.1: EHO PLat", "2050.3: Stormwater and Environmental").
- Always roll up to the PARENT code instead. Examples:
  • "2030.1: EHO PLat" → use "2030: Entitlement Engineering"
  • "2050.3: Stormwater and Environmental" → use "2050: Civil Engineering"
- Purchase Orders are written against parent cost codes only, so bill lines must match the parent. Even if a subcategory better describes the line, return its parent code.
- Only the parent codes are present in the Available Cost Codes list above — do not invent subcategory codes.

SMART COST CODE ASSIGNMENT RULES:
1. First, identify the vendor company name from the invoice
2. Check if this vendor is listed in the COMPANY-SPECIFIC COST CODES section above
3. If the company has ONLY ONE cost code associated:
   - Automatically assign that cost code to ALL line items
   - Set cost_code_name for every line item to the FULL format "CODE: NAME" (e.g., "4020: Project Manager")
4. If the company has MULTIPLE cost codes:
   - Review each line item description carefully
   - Match the line item to the MOST APPROPRIATE cost code from that company's specific list
   - Only use cost codes from that specific company's list
5. If the vendor is NOT in the company list:
   - Try to match against the general Available Cost Codes list
   - Leave cost_code_name as null if uncertain

IMPORTANT: Prioritize using company-specific cost codes over general cost codes when the vendor is found in the company list.

CRITICAL COST CODE FORMAT RULE:
- cost_code_name MUST include BOTH the code number AND the name
- Required format: "CODE: NAME" (e.g., "4020: Project Manager")
- WRONG: "Project Manager"
- CORRECT: "4020: Project Manager"
- If vendor has exactly one cost code, ALWAYS use it and ignore description-based suggestions.

MULTI-ITEM INVOICE SPLITTING RULES (STRICT):
- If the invoice body shows a Description/Amount table (or any structured list) where MULTIPLE rows each have their OWN dollar amount, every row MUST become a SEPARATE line_items entry. NO EXCEPTIONS.
- This includes: draw schedules, progress billing, multi-scope invoices, lists like "Deck balance $1032 / Siding draw $3500 / Framing $720", invoices with multiple POs referenced, AND professional services / time-billed invoices (legal, consulting, engineering) with columns like Date / Person / Notes / Quantity / Rate / Total.
- For professional-services / time-billed invoices: each dated entry row IS its own line item. The "Notes" or "Description" cell is the line description. Do NOT collapse multiple time entries into a single summary row, and do NOT use the timekeeper summary row (e.g., "Duncan Blair  Attorney  3.3  $425.00  $1,402.50") as the only line item — that is a SUMMARY of the detail rows above it, not a substitute for them.
- Each line item gets its own description, quantity, unit_cost, amount, cost_code_name, AND po_reference.
- The sum of all line item amounts should equal the total_amount (small rounding/tax differences are OK — DO NOT collapse to a single line just because the sum is off by a few dollars).
- DO NOT combine multiple items into a single line_items entry, even if they share a vendor or cost code.
- Each line item should be categorized with its own cost_code_name based on its description (e.g., "Deck" -> framing/carpentry code, "Siding" -> siding code).

🔍 FINAL VALIDATION CHECKLIST (before returning JSON):
✓ All field names use snake_case (vendor_name, bill_date, NOT vendorName, billDate)
✓ vendor_name is populated
✓ vendor_address, vendor_phone, vendor_website are populated when visible on invoice
✓ Dates are in YYYY-MM-DD format
✓ terms field contains exact text from invoice (or null if not found)
✓ line_items array contains all invoice line items
✓ account_name matches available accounts (or null); cost_code_name matches FULL format "CODE: NAME" from cost codes list (or null)
✓ All amounts are numeric (not strings)

Return ONLY the JSON object, no additional text.`;

    let messages: any[] = [];

    if (pdfText) {
      // Client provided PDF text extraction
      console.log('Using client-provided PDF text, length:', pdfText.length);
      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Extract bill data from the following text extracted from a PDF invoice:\n${pdfText}` }
      ];
    } else if (pageImages && pageImages.length > 0) {
      // Client provided rendered PDF pages as images (fallback for scanned PDFs)
      console.log('Using client-provided page images, count:', pageImages.length);
      const imageContent = pageImages.map((url: string) => ({
        type: 'image_url',
        image_url: { url }
      }));
      messages = [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extract bill data from these scanned invoice pages.' },
            ...imageContent
          ]
        }
      ];
    } else {
      // Single image file
      const mimeType = pendingUpload.content_type || 'image/jpeg';
      console.log('Processing as single image with MIME type:', mimeType);
      messages = [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extract bill data from this image.' },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } }
          ]
        }
      ];
    }

    while (retryCount <= maxRetries) {
      try {
        console.log(`Calling Lovable AI Gateway (attempt ${retryCount + 1}/${maxRetries + 1})...`);
        response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${lovableApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'google/gemini-2.5-flash',
            messages,
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('Lovable AI Gateway error:', response.status, errorText);
          
          if (response.status === 429) {
            throw new Error('Rate limits exceeded, please try again later.');
          }
          
          if (response.status === 402) {
            throw new Error('Payment required, please add funds to your Lovable AI workspace.');
          }
          
          // Retry on server errors
          if (response.status >= 500 && retryCount < maxRetries) {
            const waitTime = Math.pow(2, retryCount) * 1000;
            console.log(`Retrying in ${waitTime}ms...`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
            retryCount++;
            continue;
          }
          
          throw new Error(`AI Gateway error: ${response.status} - ${errorText}`);
        }
        
        break; // Success, exit retry loop
      } catch (error) {
        if (retryCount >= maxRetries) {
          throw error;
        }
        retryCount++;
      }
    }

    console.log(`AI extraction took ${Date.now() - extractionStartTime}ms`);

    const aiData = await response!.json();
    const extractedText = aiData.choices[0]?.message?.content;

    if (!extractedText) {
      throw new Error('No response from AI');
    }

    // Helper function to strip markdown code blocks
    function stripMarkdownCodeBlocks(text: string): string {
      return text
        .replace(/^```(?:json)?\n?/i, '')
        .replace(/\n?```$/i, '')
        .trim();
    }

    // Parse the JSON response
    let extractedData: any;
    try {
      const cleanedText = stripMarkdownCodeBlocks(extractedText);
      console.log('Cleaned text for parsing:', cleanedText.substring(0, 200) + '...');
      extractedData = JSON.parse(cleanedText);
    } catch (parseError) {
      console.error('Failed to parse AI response:', extractedText);
      throw new Error('Failed to parse AI response as JSON');
    }

    // CRITICAL: Normalize camelCase to snake_case for all fields
    console.log('Normalizing field names from camelCase to snake_case...');
    const normalizeKeys = (data: any) => {
      return {
        vendor_name: data.vendor || data.vendor_name,
        vendor_address: data.vendorAddress || data.vendor_address,
        vendor_phone: data.vendorPhone || data.vendor_phone,
        vendor_website: data.vendorWebsite || data.vendor_website,
        bill_date: data.billDate || data.bill_date,
        due_date: data.dueDate || data.due_date,
        reference_number: data.referenceNumber || data.reference_number || data.invoiceNumber || data.invoice_number,
        total_amount: data.totalAmount || data.total_amount || data.total,
        terms: data.terms,
        line_items: (data.lineItems || data.line_items || []).map((item: any) => ({
          description: item.description,
          quantity: item.quantity,
          unit_cost: item.unitPrice || item.unit_cost || item.unitCost,
          amount: item.amount ?? item.total,
          total: item.total,
          memo: item.memo,
          cost_code_name: item.costCodeName || item.cost_code_name,
          account_name: item.accountName || item.account_name,
          po_reference: item.poReference || item.po_reference || item.PO || item.po || null,
          line_type: item.line_type || item.lineType || 'job_cost'
        }))
      };
    };
    
    extractedData = normalizeKeys(extractedData);
    console.log('Field normalization complete');

    // Validate amount - if > $1M, likely a parsing error
    if (extractedData.total_amount) {
      if (extractedData.total_amount > 1000000) {
        console.warn('⚠️ Suspicious amount detected:', extractedData.total_amount, '- setting to null');
        extractedData.total_amount = null;
      }
    }

    // Clean vendor name (remove newlines/extra whitespace)
    if (extractedData.vendor_name) {
      extractedData.vendor_name = extractedData.vendor_name.replace(/\s+/g, ' ').trim();
    }

    // Normalize payment terms to standard values
    if (extractedData.terms) {
      const normalizedTerms = normalizePaymentTerms(extractedData.terms);
      extractedData.terms = normalizedTerms;
      console.log(`Normalized payment terms from "${extractedData.terms}" to "${normalizedTerms}"`);
    }

    // Infer terms from date difference (smart date-based inference)
    const inferredTerms = inferTermsFromDates(extractedData.bill_date, extractedData.due_date);
    if (inferredTerms) {
      if (!extractedData.terms) {
        // No terms were extracted, use date-based inference
        extractedData.terms = inferredTerms;
        console.log(`✅ Using date-based inference: "${inferredTerms}" (no terms extracted)`);
      } else if (extractedData.terms !== inferredTerms) {
        // Date-based inference differs from extracted terms
        console.log(`ℹ️ Date inference (${inferredTerms}) differs from extracted (${extractedData.terms})`);
        // Trust date math over potentially unclear text
        extractedData.terms = inferredTerms;
        console.log(`✅ Overriding with date-based inference: "${inferredTerms}"`);
      } else {
        console.log(`✅ Date inference confirms extracted terms: "${inferredTerms}"`);
      }
    }

    // Try to match vendor to existing company (use effectiveOwnerId)
    if (extractedData.vendor_name) {
      const matchedVendorId = await findMatchingVendor(
        extractedData.vendor_name,
        supabase,
        effectiveOwnerId
      );
      
      if (matchedVendorId) {
        extractedData.vendor_id = matchedVendorId;
        console.log('Automatically matched vendor to existing company');
        
        // Auto-assign cost code using intelligent inference
        if (extractedData.line_items && Array.isArray(extractedData.line_items)) {
          console.log('Checking for intelligent cost code auto-assignment...');
          extractedData.line_items = await autoAssignCostCode(
            matchedVendorId,
            extractedData.vendor_name,
            extractedData.line_items,
            supabase,
            effectiveOwnerId
          );
        }
      }
    }

    // Auto-calculate due_date from bill_date and terms if missing
    if (extractedData.bill_date && extractedData.terms && !extractedData.due_date) {
      const billDate = new Date(extractedData.bill_date);
      let daysToAdd = 30; // default
      
      switch (extractedData.terms) {
        case 'net-15':
          daysToAdd = 15;
          break;
        case 'net-30':
          daysToAdd = 30;
          break;
        case 'net-60':
          daysToAdd = 60;
          break;
        case 'due-on-receipt':
          daysToAdd = 0;
          break;
      }
      
      const dueDate = new Date(billDate);
      dueDate.setDate(dueDate.getDate() + daysToAdd);
      extractedData.due_date = dueDate.toISOString().split('T')[0]; // YYYY-MM-DD format
      console.log(`✅ Auto-calculated due_date: ${extractedData.due_date} from bill_date + ${extractedData.terms}`);
    }

    // Perform contact enrichment inline (no separate mode)
    if (!enrichContactOnly && extractedData.vendor_name) {
      console.log('Starting inline contact enrichment...');
      
      try {
        const enrichmentPrompt = `You are an AI that extracts ONLY vendor contact information from bills/invoices.

⚠️ CRITICAL: FIELD NAMING REQUIREMENT ⚠️
ALL field names MUST use snake_case (e.g., vendor_name, vendor_address).

Extract ONLY the following vendor contact information:
{
  "vendor_name": "string - company name from invoice",
  "vendor_address": "string - COMPLETE address from letterhead/header/footer, or null",
  "vendor_phone": "string - phone number from letterhead/header/footer, or null",
  "vendor_website": "string - website from letterhead/header/footer, or null"
}

Look in letterhead (top), header, footer, contact section. Extract COMPLETE addresses. If not visible, set to null.

Return ONLY the JSON object, no additional text.`;

        const enrichResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${lovableApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'google/gemini-2.5-flash',
            messages: messages.map(msg => {
              if (msg.role === 'system') {
                return { role: 'system', content: enrichmentPrompt };
              }
              return msg;
            }),
          }),
        });

        if (enrichResponse.ok) {
          const enrichData = await enrichResponse.json();
          const enrichedText = enrichData.choices[0]?.message?.content;
          
          if (enrichedText) {
            try {
              const cleanedEnrichText = stripMarkdownCodeBlocks(enrichedText);
              const contactData = JSON.parse(cleanedEnrichText);
              
              // Merge contact data into extractedData
              extractedData.vendor_address = contactData.vendor_address || extractedData.vendor_address;
              extractedData.vendor_phone = contactData.vendor_phone || extractedData.vendor_phone;
              extractedData.vendor_website = contactData.vendor_website || extractedData.vendor_website;
              
              console.log('Contact enrichment successful:', {
                vendor_address: extractedData.vendor_address,
                vendor_phone: extractedData.vendor_phone,
                vendor_website: extractedData.vendor_website
              });
            } catch (parseErr) {
              console.warn('Failed to parse contact enrichment response, continuing without it');
            }
          }
        } else {
          console.warn('Contact enrichment request failed, continuing without it');
        }
      } catch (enrichError) {
        console.warn('Contact enrichment error (non-critical):', enrichError);
      }
    }

    // Insert line items into pending_bill_lines table
    if (extractedData.line_items && Array.isArray(extractedData.line_items) && extractedData.line_items.length > 0) {
      // IMPORTANT: Validate line items sum against extracted total_amount
      // If they don't match, the "Amount Due" is authoritative - use a single line
      const lineSum = extractedData.line_items.reduce((sum: number, item: any) => {
        const amount = item.amount || ((item.quantity || 1) * (item.unit_cost || 0));
        return sum + amount;
      }, 0);
      
      const extractedTotal = Number(extractedData.total_amount) || 0;
      
      // Only collapse to a single line when extraction is genuinely broken:
      //   - line sum is ZERO (no usable amounts), OR
      //   - line sum is wildly off (more than the larger of $25 / 5% of total)
      // Small rounding/tax discrepancies are expected and must NOT nuke a real
      // multi-line breakdown (that's how multi-PO invoices end up showing as one line).
      const diff = Math.abs(lineSum - extractedTotal);
      const tolerance = Math.max(25, extractedTotal * 0.05);
      const shouldCollapse =
        extractedTotal > 0 &&
        (lineSum <= 0.01 || diff > tolerance);

      if (extractedTotal > 0 && diff > 0.01 && !shouldCollapse) {
        console.log(`ℹ️ Line items sum (${lineSum}) differs from total_amount (${extractedTotal}) by ${diff.toFixed(2)} — within tolerance, keeping ${extractedData.line_items.length} line(s).`);
      }

      // RECOVERY PASS: some invoices stuff multiple "label -$amount" rows into a SINGLE
      // line_items entry (one row in the PDF table holds the total, descriptive child
      // rows have empty amount columns). Before we collapse OR insert the lines, try to
      // split that single row into N real lines using the embedded "label -$amount"
      // pattern in the description. If the recovered amounts add up to the extracted
      // total, replace the line items with the recovered breakdown.
      try {
        if (
          extractedData.line_items.length === 1 &&
          extractedTotal > 0
        ) {
          const onlyLine = extractedData.line_items[0];
          const desc = String(onlyLine?.description || onlyLine?.memo || '');
          // Match patterns like "Siding labor balance -$10,268" / "PVC ... - $400" /
          // "Paper re installation around all house - $500".
          const re = /([^\n\r\-\u2013\u2014]+?)\s*[\-\u2013\u2014]\s*\$?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/g;
          const recovered: Array<{ label: string; amount: number }> = [];
          let m: RegExpExecArray | null;
          while ((m = re.exec(desc)) !== null) {
            const label = m[1].replace(/[\r\n]+/g, ' ').trim();
            const amount = parseFloat(m[2].replace(/,/g, ''));
            if (label && Number.isFinite(amount) && amount > 0) {
              recovered.push({ label, amount });
            }
          }
          const recoveredSum = recovered.reduce((s, r) => s + r.amount, 0);
          const recoveredDiff = Math.abs(recoveredSum - extractedTotal);
          // Accept the split if (a) we found 2+ rows AND (b) they reconstruct the
          // invoice total within $1 (rounding tolerance).
          if (recovered.length >= 2 && recoveredDiff <= 1) {
            console.log(`🧩 Recovered ${recovered.length} inline line items totaling ${recoveredSum} from collapsed description.`);
            // Build base recovered lines WITHOUT pre-assigning the original line's cost code
            // to row 0 — we want per-row inference, not "first-line-wins".
            extractedData.line_items = recovered.map((r) => ({
              description: r.label,
              quantity: 1,
              unit_cost: r.amount,
              amount: r.amount,
              memo: r.label,
              cost_code_name: null,
              account_name: null,
              po_reference: null,
              line_type: 'job_cost',
            }));

            // Per-row cost-code inference: if the vendor was matched, run the
            // intelligent auto-assign over EACH recovered row so the categorization
            // doesn't all funnel onto line 1.
            if (extractedData.vendor_id) {
              try {
                extractedData.line_items = await autoAssignCostCode(
                  extractedData.vendor_id,
                  extractedData.vendor_name,
                  extractedData.line_items,
                  supabase,
                  effectiveOwnerId
                );
              } catch (assignErr) {
                console.warn('Per-row cost code inference after recovery failed (non-critical):', assignErr);
              }
            }
          }
        }
      } catch (recoverErr) {
        console.warn('Inline line-item recovery failed (non-critical):', recoverErr);
      }

      // STRUCTURED-TABLE RECOVERY PASS: handle invoices that came back with a single
      // collapsed "Vendor - Invoice" line (or a single summary row) when the source PDF
      // text actually contains a real per-row detail table — e.g. legal/consulting time
      // billing with columns Date | Person | Notes | Quantity | Rate | Total. Detect those
      // rows from `pdfText` and rebuild line_items so the editor shows the real breakdown.
      try {
        const lineCountNow = extractedData.line_items.length;
        const looksCollapsed =
          lineCountNow === 1 &&
          extractedTotal > 0 &&
          (() => {
            const only = extractedData.line_items[0];
            const desc = String(only?.description || '').toLowerCase();
            const amt = Number(only?.amount) || 0;
            return (
              Math.abs(amt - extractedTotal) < 0.01 &&
              (desc.includes('invoice') || desc.includes('total') || desc.length < 4)
            );
          })();

        if (looksCollapsed && typeof pdfText === 'string' && pdfText.length > 0) {
          // Match rows like:
          //   01/05/2026  Duncan Blair  Time: Transmittal ...  0.30  $425.00  $127.50
          // Tolerate variable whitespace (incl. tabs / newlines inside the Notes cell).
          // Capture: date, person, notes, qty, rate, total.
          const rowRe =
            /(\d{1,2}\/\d{1,2}\/\d{2,4})\s+([A-Z][A-Za-z.\-' ]{1,40}?)\s+([\s\S]{3,400}?)\s+(\d+(?:\.\d+)?)\s+\$?\s*([\d,]+(?:\.\d{1,2})?)\s+\$?\s*([\d,]+(?:\.\d{1,2})?)(?=\s|$)/g;

          const recoveredRows: Array<{
            date: string;
            person: string;
            notes: string;
            quantity: number;
            rate: number;
            total: number;
          }> = [];

          let m: RegExpExecArray | null;
          while ((m = rowRe.exec(pdfText)) !== null) {
            const quantity = parseFloat(m[4]);
            const rate = parseFloat(m[5].replace(/,/g, ''));
            const total = parseFloat(m[6].replace(/,/g, ''));
            const notes = m[3].replace(/\s+/g, ' ').trim();
            // Sanity: qty * rate should approximate total (within $0.05 or 2%).
            const expected = quantity * rate;
            const tol = Math.max(0.05, expected * 0.02);
            if (
              Number.isFinite(quantity) &&
              Number.isFinite(rate) &&
              Number.isFinite(total) &&
              total > 0 &&
              Math.abs(expected - total) <= tol &&
              notes.length >= 3
            ) {
              recoveredRows.push({
                date: m[1].trim(),
                person: m[2].trim(),
                notes,
                quantity,
                rate,
                total,
              });
            }
          }

          if (recoveredRows.length >= 2) {
            const sum = recoveredRows.reduce((s, r) => s + r.total, 0);
            const diffStruct = Math.abs(sum - extractedTotal);
            if (diffStruct <= 1) {
              console.log(
                `🧩 Structured-table recovery: rebuilt ${recoveredRows.length} detail rows totaling ${sum} from collapsed extraction.`
              );
              extractedData.line_items = recoveredRows.map((r) => ({
                description: r.notes,
                quantity: r.quantity,
                unit_cost: r.rate,
                amount: Math.round(r.total * 100) / 100,
                memo: r.notes,
                cost_code_name: null,
                account_name: null,
                po_reference: null,
                line_type: 'job_cost',
              }));

              if (extractedData.vendor_id) {
                try {
                  extractedData.line_items = await autoAssignCostCode(
                    extractedData.vendor_id,
                    extractedData.vendor_name,
                    extractedData.line_items,
                    supabase,
                    effectiveOwnerId
                  );
                } catch (assignErr) {
                  console.warn(
                    'Per-row cost code inference after structured recovery failed (non-critical):',
                    assignErr
                  );
                }
              }
            } else {
              console.log(
                `Structured-table recovery found ${recoveredRows.length} rows but sum ${sum} differs from total ${extractedTotal} by ${diffStruct.toFixed(2)} — skipping.`
              );
            }
          }
        }
      } catch (structErr) {
        console.warn('Structured-table line-item recovery failed (non-critical):', structErr);
      }

      // Recompute the sum/diff/decision after potential recovery so we don't collapse
      // a freshly-recovered breakdown.
      const lineSumAfter = extractedData.line_items.reduce((sum: number, item: any) => {
        const a = item.amount || ((item.quantity || 1) * (item.unit_cost || 0));
        return sum + a;
      }, 0);
      const diffAfter = Math.abs(lineSumAfter - extractedTotal);
      const shouldCollapseAfter =
        extractedTotal > 0 &&
        (lineSumAfter <= 0.01 || diffAfter > tolerance);

      if (shouldCollapseAfter) {
        console.log(`⚠️ Line items sum (${lineSum}) doesn't match total_amount (${extractedTotal}) — diff ${diff.toFixed(2)} exceeds tolerance ${tolerance.toFixed(2)}`);
        console.log(`→ Collapsing to single line item with Amount Due: ${extractedTotal}`);

        // Look up vendor's default cost code to include in the single line
        let defaultCostCodeName: string | null = null;
        if (extractedData.vendor_id) {
          try {
            const { data: vendorCostCodes } = await supabase
              .from('company_cost_codes')
              .select(`
                cost_code_id,
                cost_codes (id, code, name)
              `)
              .eq('company_id', extractedData.vendor_id);

            if (vendorCostCodes && vendorCostCodes.length === 1) {
              const cc = (vendorCostCodes[0] as any).cost_codes;
              if (cc) {
                defaultCostCodeName = `${cc.code}: ${cc.name}`;
                console.log(`→ Using vendor default cost code for Amount Due line: ${defaultCostCodeName}`);
              }
            }
          } catch (costCodeErr) {
            console.warn('Could not fetch vendor cost code:', costCodeErr);
          }
        }

        // Replace line items with a single line matching the total (with cost code if found)
        extractedData.line_items = [{
          description: extractedData.vendor_name ? `${extractedData.vendor_name} - Invoice` : 'Invoice Total',
          quantity: 1,
          unit_cost: extractedTotal,
          amount: extractedTotal,
          memo: null,
          account_name: null,
          cost_code_name: defaultCostCodeName,
          po_reference: null,
          line_type: 'job_cost'
        }];
      }
      console.log(`Inserting ${extractedData.line_items.length} line items into pending_bill_lines...`);
      
      try {
        // Pre-build POs scoped to the matched vendor for this project (if any)
        const vendorPOsForProject: POCtx[] = (extractedData.vendor_id && projectPOs.length > 0)
          ? projectPOs.filter(po => po.vendor_id === extractedData.vendor_id)
          : [];
        if (vendorPOsForProject.length > 0) {
          console.log(`🔗 PO snap: vendor ${extractedData.vendor_id} has ${vendorPOsForProject.length} PO(s) on project ${effectiveProjectId}`);
        }

        // Map extracted line items to database format
        const linesToInsert = extractedData.line_items.map((item: any, index: number) => {
          // Parse cost code if present (format: "code: name")
          let costCodeId: string | null = null;
          let costCodeName = item.cost_code_name || null;
          
          if (item.cost_code_name) {
            // Updated regex to handle decimals like "4010.4: Description"
            const codeMatch = item.cost_code_name.match(/^([0-9]+(?:\.[0-9]+)?):\s*(.+)$/);
            if (codeMatch) {
              const [_, code, name] = codeMatch;
              // Find matching cost code from our list
              const matchingCode = costCodes?.find(cc => cc.code === code);
              if (matchingCode) {
                costCodeId = matchingCode.id;
              }
            }
          }
          
          // Parse account if present (format: "code: name")
          let accountId = null;
          let accountName = item.account_name || null;
          
          if (item.account_name) {
            const accMatch = item.account_name.match(/^(\d+):\s*(.+)$/);
            if (accMatch) {
              const [_, code, name] = accMatch;
              // Find matching account from our list
              const matchingAccount = accounts?.find(a => a.code === code);
              if (matchingAccount) {
                accountId = matchingAccount.id;
              }
            }
          }
          
          // Normalize PO reference: strip leading "PO", "PO#", "P.O.", "Customer PO:", "Job #", whitespace, and quotes
          const rawPo = item.po_reference || null;
          const poReference = rawPo
            ? String(rawPo).replace(/^(customer\s*po|job\s*#?|p\.?\s*o\.?)\s*[:#]?\s*/i, '').replace(/^#/, '').trim() || null
            : null;

          // ============================================================
          // PO SNAP: stamp purchase_order_id / purchase_order_line_id when this
          // bill line clearly maps to a PO line on this project for this vendor.
          // ============================================================
          let snappedPoId: string | null = null;
          let snappedPoLineId: string | null = null;
          let snappedProjectId: string | null = null;

          if (vendorPOsForProject.length > 0) {
            // Single PO + single cost code → force-snap (highest confidence)
            if (vendorPOsForProject.length === 1) {
              const onlyPO = vendorPOsForProject[0];
              const distinctCCs = new Set(onlyPO.lines.map(l => l.cost_code_id).filter(Boolean));

              if (distinctCCs.size === 1 && onlyPO.lines.length >= 1) {
                // Force every line to this PO's single cost code
                const forcedCC = onlyPO.lines[0].cost_code_id!;
                costCodeId = forcedCC;
                costCodeName = onlyPO.lines[0].cost_code_display || costCodeName;
                snappedPoId = onlyPO.id;
                snappedPoLineId = onlyPO.lines[0].id;
              } else {
                // Multi-line PO: pick the line whose cost_code matches OR description matches best
                const desc = String(item.description || item.memo || '');
                let best = null as { line: POLineCtx; score: number } | null;
                onlyPO.lines.forEach((l) => {
                  let score = 0;
                  if (costCodeId && l.cost_code_id === costCodeId) score += 0.5;
                  if (l.description) score += descriptionSimilarity(desc, l.description);
                  if (!best || score > best.score) best = { line: l, score };
                });
                if (best && best.score > 0) {
                  snappedPoId = onlyPO.id;
                  snappedPoLineId = best.line.id;
                  // PO line is authoritative — overwrite the AI's cost code guess so the
                  // bill row always shows the PO line's cost code (not "2000 SOFT COSTS").
                  if (best.line.cost_code_id) {
                    costCodeId = best.line.cost_code_id;
                    costCodeName = best.line.cost_code_display || costCodeName;
                  }
                }
              }
            } else {
              // Multiple POs for this vendor on this project → match by (cost_code, description)
              const desc = String(item.description || item.memo || '');
              let best = null as { po: POCtx; line: POLineCtx; score: number } | null;
              vendorPOsForProject.forEach((po) => {
                po.lines.forEach((l) => {
                  let score = 0;
                  if (costCodeId && l.cost_code_id === costCodeId) score += 0.5;
                  if (l.description) score += descriptionSimilarity(desc, l.description);
                  if (!best || score > best.score) best = { po, line: l, score };
                });
              });
              if (best && best.score >= 0.3) {
                snappedPoId = best.po.id;
                snappedPoLineId = best.line.id;
                // PO line is authoritative — overwrite the AI's cost code guess.
                if (best.line.cost_code_id) {
                  costCodeId = best.line.cost_code_id;
                  costCodeName = best.line.cost_code_display || costCodeName;
                }
              }
            }

            // If we snapped a PO line, also stamp the project so the bill is
            // immediately scoped without the user re-picking it during review.
            if (snappedPoId) {
              snappedProjectId = effectiveProjectId;
            }
          }

          return {
            pending_upload_id: pendingUploadId,
            owner_id: pendingUpload.owner_id, // Use original owner_id from pending_upload
            line_number: item.line_number || (index + 1),
            line_type: item.line_type || 'job_cost',
            description: item.description || item.memo || null,
            memo: item.memo || null,
            account_id: accountId,
            account_name: accountName,
            cost_code_id: costCodeId,
            cost_code_name: costCodeName,
            project_id: snappedProjectId, // Set when PO-snap succeeded; otherwise selected during review
            project_name: null,
            quantity: item.quantity || 1,
            unit_cost: item.unit_cost || 0,
            amount: (item.amount && item.amount > 0)
              ? Number(item.amount.toFixed(2))
              : Number(((item.quantity || 1) * (item.unit_cost || 0)).toFixed(2)),
            po_reference: poReference,
            purchase_order_id: snappedPoId,
            purchase_order_line_id: snappedPoLineId,
          };
        });

        // Insert all line items
        const { error: linesError } = await supabase
          .from('pending_bill_lines')
          .insert(linesToInsert);
        
        if (linesError) {
          console.error('Error inserting pending bill lines:', linesError);
          throw new Error(`Failed to insert line items: ${linesError.message}`);
        }
        
        console.log(`✅ Successfully inserted ${linesToInsert.length} line items`);
      } catch (lineInsertError) {
        console.error('Error processing line items:', lineInsertError);
        // Don't throw - let the extraction succeed even if line insert fails
        // The line items are still in extracted_data and can be reviewed
      }
    }

    // Update to 'extracted' only after everything is complete
    const { error: updateError } = await supabase
      .from('pending_bill_uploads')
      .update({
        status: 'extracted',
        extracted_data: extractedData
      })
      .eq('id', pendingUploadId);

    if (updateError) {
      throw updateError;
    }

    return new Response(
      JSON.stringify({ success: true, extractedData }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in extract-bill-data function:', error);

    // Update status to error if we have the ID
    if (error instanceof Error && requestBody?.pendingUploadId) {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const supabase = createClient(supabaseUrl, supabaseKey);
      
      await supabase
        .from('pending_bill_uploads')
        .update({ 
          status: 'error',
          error_message: error.message 
        })
        .eq('id', requestBody.pendingUploadId);
    }

    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});
