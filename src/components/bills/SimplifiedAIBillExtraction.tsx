import { useState, useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import { createRoot } from "react-dom/client";
import { Document as PdfDocument, Page as PdfPage } from 'react-pdf';
import { ensurePdfWorker } from '@/lib/pdfConfig';
ensurePdfWorker();
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Loader2, Upload } from "lucide-react";
import { getDocument } from 'pdfjs-dist';
import { BILL_UPLOAD_INPUT_ACCEPT, billUploadContentType } from '@/lib/billUploadTypes';

// PDF.js worker is configured globally in src/lib/pdfConfig.ts

interface PendingUpload {
  id: string;
  file_name: string;
  file_size: number;
  file_path: string;
  content_type?: string;
  status: 'pending' | 'processing' | 'completed' | 'extracted' | 'error';
  extracted_data: any;
  error_message?: string;
}

interface ExtractionProgress {
  uploadId: string;
  fileName: string;
  progress: number;
  status: 'processing' | 'complete' | 'error';
}

interface SimplifiedAIBillExtractionProps {
  onDataExtracted: (data: any) => void;
  onSwitchToManual: () => void;
  suppressIndividualToasts?: boolean;
  onExtractionStart?: (total: number) => void;
  onExtractionProgress?: (remaining: number) => void;
  onExtractionComplete?: () => void;
  projectId?: string;
  /** Credit card account the receipts were paid with; null = unpaid bill (A/P). */
  paidWithAccountId?: string | null;
}

export interface SimplifiedAIBillExtractionHandle {
  dropFiles: (files: File[]) => void;
}

const SimplifiedAIBillExtraction = forwardRef<SimplifiedAIBillExtractionHandle, SimplifiedAIBillExtractionProps>(({ 
  onDataExtracted, 
  onSwitchToManual, 
  suppressIndividualToasts = false,
  onExtractionStart,
  onExtractionProgress,
  onExtractionComplete,
  projectId,
  paidWithAccountId,
}, ref) => {
  const [uploading, setUploading] = useState(false);
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [isExtractingLocal, setIsExtractingLocal] = useState(false);
  const [remainingLocal, setRemainingLocal] = useState(0);
  const trackedIdsRef = useRef<Set<string>>(new Set());
  const pollIntervalRef = useRef<number | null>(null);
  const hardTimeoutRef = useRef<number | null>(null);
  const toastRef = useRef<{ id: string; dismiss: () => void; update: (props: any) => void } | null>(null);

  const loadPendingUploads = async () => {
    const { data, error } = await supabase
      .from('pending_bill_uploads')
      .select('*')
      .in('status', ['pending', 'processing'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading pending uploads:', error);
      return;
    }

    const uploads = (data || []) as PendingUpload[];
    setPendingUploads(uploads);
  };


  useEffect(() => {
    loadPendingUploads();

    // Set up realtime subscription to detect when bills complete
    const channel = supabase
      .channel('pending_bill_uploads_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pending_bill_uploads'
        },
        (payload) => {
          const newRecord = payload.new as any;
          const newStatus = newRecord?.status;
          const uploadId = newRecord?.id;

          if (!newStatus || !uploadId) return;

          console.log('[Realtime] Bill status update:', uploadId, 'status:', newStatus);

          // Track extraction progress - DO NOT complete here, let watchdog verify lines
          // Realtime just updates pendingUploads state

          if (newStatus === 'extracted' || newStatus === 'completed' || newStatus === 'reviewing') {
            console.log('[Realtime] Extraction complete for', uploadId);
            
            if (!suppressIndividualToasts) {
              toast({
                title: "Extraction complete",
                description: "Bill data has been extracted successfully.",
              });
            }
            
            setPendingUploads(prev => prev.filter(u => u.id !== uploadId));
          } else if (newStatus === 'error') {
            console.error('[Realtime] Extraction error for', uploadId);
            
            if (!suppressIndividualToasts) {
              toast({
                title: "Extraction failed",
                description: newRecord.error_message || "Failed to extract bill data.",
                variant: "destructive",
              });
            }
            
            setPendingUploads(prev => prev.filter(u => u.id !== uploadId));
          } else if (newStatus === 'pending' || newStatus === 'processing') {
            setPendingUploads(prev => {
              const exists = prev.find(u => u.id === uploadId);
              return exists
                ? prev.map(u => u.id === uploadId ? (newRecord as PendingUpload) : u)
                : [...prev, newRecord as PendingUpload];
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      // Clean up watchdog timers
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (hardTimeoutRef.current) clearTimeout(hardTimeoutRef.current);
    };
  }, []);

  const processFiles = async (files: File[], inputEl?: HTMLInputElement) => {
    if (!files || files.length === 0) {
      if (inputEl) inputEl.value = "";
      return;
    }

    const totalFiles = files.length;
    
    // IMMEDIATE feedback - before any async work
    onExtractionStart?.(totalFiles);
    setIsExtractingLocal(true);
    setRemainingLocal(totalFiles);
    
    // Show persistent toast
    toastRef.current = toast({
      title: "Extracting...",
      description: `Extracting ${totalFiles} file${totalFiles !== 1 ? 's' : ''}...`,
      duration: Infinity,
    });

    setUploading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('Not authenticated');
      }

      // Determine effective owner_id for employees/accountants
      // Non-owners should use their company's home_builder_id
      const { data: userData } = await supabase
        .from('users')
        .select('role, home_builder_id')
        .eq('id', user.id)
        .single();

      const effectiveOwnerId = (userData?.role !== 'owner' && userData?.home_builder_id)
        ? userData.home_builder_id
        : user.id;

      console.log('[Upload] Starting upload for', files.length, 'file(s), user:', user.id, 'effectiveOwner:', effectiveOwnerId);
      const uploadedIds: string[] = [];

      for (const file of Array.from(files)) {
        const contentType = billUploadContentType(file);
        // Sanitize filename for Supabase Storage (remove special chars like [ ])
        const sanitizedName = file.name
          .replace(/\s+/g, '_')
          .replace(/[^\w.-]/g, '_')
          .replace(/_+/g, '_');
        // Generate path with user ID to match RLS policies
        const filePath = `pending/${user.id}/${crypto.randomUUID()}-${sanitizedName}`;
        console.log('[Upload] Uploading file to path:', filePath);

        // Add optimistic UI entry
        const optimisticId = crypto.randomUUID();
        setPendingUploads(prev => [...prev, {
          id: optimisticId,
          file_name: file.name,
          file_size: file.size,
          file_path: filePath,
          status: 'pending',
          extracted_data: null
        }]);

        const { error: uploadError } = await supabase.storage
          .from('bill-attachments')
          .upload(filePath, file, {
            upsert: true,
            contentType
          });

        if (uploadError) {
          console.error('[Upload] Storage upload failed:', uploadError);
          setPendingUploads(prev => prev.filter(u => u.id !== optimisticId));
          toast({
            title: "Storage upload failed",
            description: `${uploadError.message} (Code: ${uploadError.name || 'unknown'})`,
            variant: "destructive"
          });
          throw uploadError;
        }

        console.log('[Upload] File uploaded to storage, inserting DB record...');
        const { data: uploadData, error: insertError } = await supabase
          .from('pending_bill_uploads')
          .insert({
            owner_id: effectiveOwnerId,
            uploaded_by: user.id,
            file_path: filePath,
            file_name: file.name,
            file_size: file.size,
            content_type: contentType,
            status: 'pending',
            project_id: projectId ?? null,
            paid_with_account_id: paidWithAccountId || null,
          })
          .select()
          .single();

        if (insertError) {
          console.error('[Upload] DB insert failed:', insertError);
          // Remove optimistic entry
          setPendingUploads(prev => prev.filter(u => u.id !== optimisticId));
          // Clean up storage
          await supabase.storage.from('bill-attachments').remove([filePath]);
          toast({
            title: "Database insert failed",
            description: insertError.message || 'RLS policy may be blocking this insert',
            variant: "destructive"
          });
          throw insertError;
        }

        // Replace optimistic entry with real one
        setPendingUploads(prev => prev.map(u => u.id === optimisticId ? (uploadData as PendingUpload) : u));
        
        console.log('[Upload] DB record created:', uploadData.id);
        
        if (uploadData) {
          trackedIdsRef.current.add(uploadData.id);
          uploadedIds.push(uploadData.id);
        }
      }

      await loadPendingUploads();

      // Start watchdog: poll for status updates every 1.5s
      if (uploadedIds.length > 0) {
        pollIntervalRef.current = window.setInterval(async () => {
          const currentIds = Array.from(trackedIdsRef.current);
          console.log('[Watchdog] Tracking IDs:', currentIds);
          
          if (currentIds.length === 0) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            if (hardTimeoutRef.current) clearTimeout(hardTimeoutRef.current);
            return;
          }
          
          const { data } = await supabase
            .from('pending_bill_uploads')
            .select('id, status, extracted_data')
            .in('id', currentIds);
          
          console.log('[Watchdog] Statuses:', data?.map(d => ({ id: d.id, status: d.status })));
          
          if (data) {
            const terminalStatuses = ['extracted', 'completed', 'reviewing', 'error'];
            const errorIds = data.filter(row => row.status === 'error').map(row => row.id);
            const otherTerminalIds = data.filter(row => 
              terminalStatuses.includes(row.status) && row.status !== 'error'
            ).map(row => row.id);
            
            // Mark errors as complete immediately
            errorIds.forEach((id) => {
              if (trackedIdsRef.current.has(id)) {
                console.log('[Watchdog] Marking error complete:', id);
                trackedIdsRef.current.delete(id);
              }
            });
            
            // For other terminal statuses, check if lines exist
            if (otherTerminalIds.length > 0) {
              const { data: linesData } = await supabase
                .from('pending_bill_lines')
                .select('id, pending_upload_id')
                .in('pending_upload_id', otherTerminalIds);
              
              // Build count map
              const counts: Record<string, number> = {};
              (linesData || []).forEach((line: any) => {
                counts[line.pending_upload_id] = (counts[line.pending_upload_id] || 0) + 1;
              });
              
              console.log('[Watchdog] Lines counts:', counts);
              
              // Mark terminal IDs complete only if lines exist
              otherTerminalIds.forEach((id) => {
                if (trackedIdsRef.current.has(id) && counts[id] > 0) {
                  console.log('[Watchdog] Marking complete with lines:', id, 'count:', counts[id]);
                  trackedIdsRef.current.delete(id);
                }
              });
            }
            
            const remaining = trackedIdsRef.current.size;
            setRemainingLocal(remaining);
            onExtractionProgress?.(remaining);
            
            // Update toast with appropriate message
            if (toastRef.current && remaining > 0) {
              const stillWaitingForLines = otherTerminalIds.some(id => trackedIdsRef.current.has(id));
              toastRef.current.update({
                title: "Extracting...",
                description: stillWaitingForLines 
                  ? `Finalizing ${remaining} file${remaining !== 1 ? 's' : ''}...`
                  : `Extracting ${remaining} file${remaining !== 1 ? 's' : ''}...`,
                duration: Infinity,
              });
            }
            
            if (trackedIdsRef.current.size === 0) {
              console.log('[Watchdog] All files processed and lines ready');
              if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
              if (hardTimeoutRef.current) clearTimeout(hardTimeoutRef.current);
              setIsExtractingLocal(false);
              setRemainingLocal(0);
              if (toastRef.current) {
                toastRef.current.dismiss();
                toastRef.current = null;
              }
              toast({
                title: "Extraction complete",
                description: "Bills are ready for review",
              });
              onExtractionComplete?.();
            }
          }
        }, 1500);
        
        // Hard timeout after 120 seconds - just warn, don't clear
        hardTimeoutRef.current = window.setTimeout(() => {
          console.warn('[Watchdog] Hard timeout reached after 120s - continuing to poll');
          if (toastRef.current) {
            toastRef.current.update({
              title: "Still processing...",
              description: "Taking longer than expected, still finalizing...",
              duration: Infinity,
            });
          }
        }, 120000);
      }

      // Auto-trigger extraction for each uploaded file
      for (const uploadId of uploadedIds) {
        const upload = await supabase
          .from('pending_bill_uploads')
          .select('*')
          .eq('id', uploadId)
          .single();
        
        if (upload.data) {
          handleExtract(upload.data as PendingUpload);
        }
      }

    } catch (error) {
      console.error('Upload error:', error);
      setIsExtractingLocal(false);
      setRemainingLocal(0);
      if (toastRef.current) {
        toastRef.current.dismiss();
        toastRef.current = null;
      }
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive"
      });
    } finally {
      setUploading(false);
      if (inputEl) inputEl.value = "";
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const files = Array.from(inputEl.files || []);
    await processFiles(files, inputEl);
  };

  useImperativeHandle(ref, () => ({
    dropFiles: (files: File[]) => {
      processFiles(files);
    },
  }), []);

  // Extract text from PDF client-side
  const extractPdfText = async (filePath: string): Promise<string> => {
    try {
      const { data: fileData, error } = await supabase.storage
        .from('bill-attachments')
        .download(filePath);
      
      if (error || !fileData) {
        console.error('Failed to download PDF for text extraction:', error);
        return '';
      }

      const arrayBuffer = await fileData.arrayBuffer();
      const pdf = await getDocument({ data: arrayBuffer }).promise;
      const pageLimit = Math.min(pdf.numPages, 5);
      let fullText = '';
      
      for (let i = 1; i <= pageLimit; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items.map((item: any) => item.str).join(' ');
        fullText += pageText + '\n';
      }
      
      return fullText.trim();
    } catch (error) {
      console.error('PDF text extraction failed:', error);
      return '';
    }
  };

  // Render PDF pages to images as fallback for scanned PDFs
  const renderPdfPagesToImages = async (filePath: string, maxPages = 2): Promise<string[]> => {
    try {
      const { data: fileData, error } = await supabase.storage
        .from('bill-attachments')
        .download(filePath);

      if (error || !fileData) {
        console.error('Failed to download PDF for image rendering:', error);
        return [];
      }

      const arrayBuffer = await fileData.arrayBuffer();
      const pdf = await getDocument({ data: arrayBuffer }).promise;
      const pageCount = Math.min(pdf.numPages, maxPages);
      const images: string[] = [];

      for (let i = 1; i <= pageCount; i++) {
        try {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 2.0 });
          
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (!context) {
            console.error(`Failed to get canvas context for page ${i}`);
            continue;
          }

          canvas.width = viewport.width;
          canvas.height = viewport.height;

          await page.render({
            canvasContext: context,
            viewport: viewport,
            canvas: canvas
          }).promise;

          images.push(canvas.toDataURL('image/png'));
        } catch (pageError) {
          console.error(`Failed to render page ${i}:`, pageError);
          console.error('Page error details:', {
            message: pageError instanceof Error ? pageError.message : String(pageError),
            stack: pageError instanceof Error ? pageError.stack : undefined
          });
          // Continue to next page instead of failing completely
        }
      }

      return images;
  } catch (error) {
    console.error('Error rendering PDF to images:', error);
    console.error('Error details:', {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });
    return [];
  }
  };

  // Offscreen react-pdf fallback to render first N pages into PNGs
  type OffscreenProps = {
    blobUrl: string;
    maxPages: number;
    onDone: (images: string[]) => void;
    onError: (error: any) => void;
  };

  function OffscreenPdfRenderer({ blobUrl, maxPages, onDone, onError }: OffscreenProps) {
    const [numPages, setNumPages] = useState<number>(0);
    const imagesRef = useRef<string[]>([]);
    const expectedRef = useRef<number>(0);
    const containerRefs = useRef<Array<HTMLDivElement | null>>([]);

    const handleLoadSuccess = ({ numPages }: { numPages: number }) => {
      expectedRef.current = Math.min(numPages, maxPages);
      setNumPages(numPages);
    };

    const handlePageRendered = (index: number) => {
      const wrapper = containerRefs.current[index];
      const canvas = wrapper?.querySelector('canvas') as HTMLCanvasElement | null;
      if (canvas) {
        try {
          imagesRef.current[index] = canvas.toDataURL('image/png');
        } catch (e) {
          console.error('toDataURL failed for page', index + 1, e);
        }
      } else {
        console.warn('No canvas found for page', index + 1);
      }
      const ready = imagesRef.current.filter(Boolean).length;
      if (expectedRef.current > 0 && ready >= expectedRef.current) {
        onDone(imagesRef.current.filter(Boolean));
      }
    };

    return (
      <div style={{ position: 'fixed', left: -10000, top: -10000, opacity: 0, pointerEvents: 'none' }}>
        <PdfDocument file={blobUrl} onLoadSuccess={handleLoadSuccess} onLoadError={onError}>
          {Array.from({ length: Math.min(numPages, maxPages) }, (_, i) => (
            <div key={i} ref={(el) => (containerRefs.current[i] = el)}>
              <PdfPage pageNumber={i + 1} scale={1.5} renderMode="canvas" onRenderSuccess={() => handlePageRendered(i)} />
            </div>
          ))}
        </PdfDocument>
      </div>
    );
  }

  const renderPdfPagesToImagesReact = async (filePath: string, maxPages = 2): Promise<string[]> => {
    try {
      const { data: fileData, error } = await supabase.storage
        .from('bill-attachments')
        .download(filePath);

      if (error || !fileData) {
        console.error('[react-pdf] Failed to download PDF for offscreen rendering:', error);
        return [];
      }

      const blobUrl = URL.createObjectURL(fileData);

      return await new Promise<string[]>((resolve) => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);

        let done = false;
        const cleanup = (images: string[]) => {
          if (done) return;
          done = true;
          try { root.unmount(); } catch {}
          try { document.body.removeChild(container); } catch {}
          try { URL.revokeObjectURL(blobUrl); } catch {}
          resolve(images);
        };

        const onDone = (images: string[]) => {
          console.log(`[react-pdf] Rendered ${images.length} page image(s)`);
          cleanup(images);
        };
        const onError = (e: any) => {
          console.error('[react-pdf] Offscreen renderer error:', e);
          cleanup([]);
        };

        root.render(
          <OffscreenPdfRenderer
            blobUrl={blobUrl}
            maxPages={maxPages}
            onDone={onDone}
            onError={onError}
          />
        );

        // Safety timeout in case rendering stalls
        setTimeout(() => {
          if (!done) {
            console.warn('[react-pdf] Offscreen rendering timed out');
            cleanup([]);
          }
        }, 15000);
      });
    } catch (e) {
      console.error('[react-pdf] Unexpected error while rendering pages:', e);
      return [];
    }
  };

  const handleExtract = async (upload: PendingUpload) => {
    if (upload.status === 'processing') {
      if (!suppressIndividualToasts) {
        toast({
          title: "Already processing",
          description: "This bill is currently being extracted.",
        });
      }
      return;
    }

    try {
      const updatedUploads = pendingUploads.map(u => 
        u.id === upload.id ? { ...u, status: 'processing' as const } : u
      );
      setPendingUploads(updatedUploads);

      console.log('Starting extraction with Gemini AI...');
      
      // Extract PDF text/images for Gemini
      const isPdf = upload.content_type?.includes('pdf') || upload.file_path.endsWith('.pdf');
      let pdfText = '';
      let pageImages: string[] = [];
      
      if (isPdf) {
        console.log('Extracting PDF text...');
        pdfText = await extractPdfText(upload.file_path);
        
        // If text extraction returns empty, render to images
        if (!pdfText || pdfText.trim().length === 0) {
          console.log('PDF text empty, rendering to images...');
          pageImages = await renderPdfPagesToImagesReact(upload.file_path, 2);

          if (pageImages.length === 0) {
            pageImages = await renderPdfPagesToImages(upload.file_path, 2);
          }
          
          if (pageImages.length === 0) {
            const errorMessage = 'Could not extract text or render images from PDF';
            
            await supabase
              .from('pending_bill_uploads')
              .update({ 
                status: 'error',
                error_message: errorMessage
              })
              .eq('id', upload.id);

            setPendingUploads(prev => 
              prev.map(u => u.id === upload.id ? { 
                ...u, 
                status: 'error' as const,
                error_message: errorMessage 
              } : u)
            );
            
            toast({
              title: 'Extraction failed',
              description: errorMessage,
              variant: 'destructive'
            });
            return;
          }
        }
      }

      // Call Gemini directly
      const { error: aiError } = await supabase.functions.invoke('extract-bill-data', {
        body: { 
          pendingUploadId: upload.id,
          projectId: projectId ?? undefined,
          pdfText: pdfText || undefined,
          pageImages: pageImages.length > 0 ? pageImages : undefined
        }
      });

      if (aiError) {
        throw aiError;
      }

      // Extraction started - let usePendingBills hook handle polling and status updates
      console.log('Extraction process initiated for upload:', upload.id);

    } catch (error) {
      console.error('Extract error:', error);
      
      // Extract more detailed error message
      let errorMessage = "Unknown error";
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      
      // Check for specific error types
      if (errorMessage.includes('quota') || errorMessage.includes('insufficient_quota') || errorMessage.includes('429')) {
        errorMessage = "OpenAI API quota exceeded. Add credits at platform.openai.com/settings/organization/billing";
      } else if (errorMessage.includes('API key') || errorMessage.includes('OPENAI_API_KEY')) {
        errorMessage = "OpenAI API key is not configured or invalid";
      }
      
      // Update the database with the error
      await supabase
        .from('pending_bill_uploads')
        .update({ 
          status: 'error',
          error_message: errorMessage
        })
        .eq('id', upload.id);
      
      setPendingUploads(prev => 
        prev.map(u => u.id === upload.id ? { ...u, status: 'error' as const, error_message: errorMessage } : u)
      );
      
      if (!suppressIndividualToasts) {
        toast({
          title: "Extraction failed",
          description: errorMessage,
          variant: "destructive"
        });
      }
    }
  };

  const saveExtractedLinesToDatabase = async (pendingUploadId: string, extractedData: any) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const jobCostLines = extractedData.jobCostRows || [];
      const expenseLines = extractedData.expenseRows || [];
      
      const lines = [
        ...jobCostLines.map((row: any, index: number) => ({
          pending_upload_id: pendingUploadId,
          line_number: index + 1,
          line_type: 'job_cost',
          description: row.memo || '',
          cost_code_name: row.costCode || '',
          project_name: row.project || '',
          quantity: parseFloat(row.quantity) || 1,
          unit_cost: parseFloat(row.unitCost) || 0,
          amount: parseFloat(row.amount) || 0,
          memo: row.memo || '',
          owner_id: user.id,
        })),
        ...expenseLines.map((row: any, index: number) => ({
          pending_upload_id: pendingUploadId,
          line_number: jobCostLines.length + index + 1,
          line_type: 'expense',
          description: row.memo || '',
          account_name: row.account || '',
          project_name: row.project || '',
          quantity: parseFloat(row.quantity) || 1,
          unit_cost: 0,
          amount: parseFloat(row.amount) || 0,
          memo: row.memo || '',
          owner_id: user.id,
        }))
      ];

      if (lines.length > 0) {
        const { error } = await supabase
          .from('pending_bill_lines')
          .insert(lines);

        if (error) {
          console.error('Error saving bill lines:', error);
        }
      }
    } catch (error) {
      console.error('Error in saveExtractedLinesToDatabase:', error);
    }
  };

  const handleUseData = (upload: PendingUpload) => {
    if (upload.extracted_data) {
      onDataExtracted(upload.extracted_data);
      onSwitchToManual();
      if (!suppressIndividualToasts) {
        toast({
          title: "Data loaded",
          description: "Bill data has been populated. Review and edit as needed."
        });
      }
    }
  };


  return (
    <div className="space-y-2">
      <input
        type="file"
        id="pdf-upload"
        className="hidden"
        accept={BILL_UPLOAD_INPUT_ACCEPT}
        multiple
        onChange={handleFileUpload}
        disabled={uploading}
      />

      <label htmlFor="pdf-upload">
        <Button variant="outline" size="sm" disabled={uploading} asChild>
          <span>
            {uploading ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Upload className="h-4 w-4 mr-2" />
            )}
            Upload Bills
          </span>
        </Button>
      </label>
      
      {isExtractingLocal && remainingLocal > 0 && (
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" />
          Extracting {remainingLocal} file{remainingLocal !== 1 ? 's' : ''}...
        </p>
      )}
    </div>
  );
});

SimplifiedAIBillExtraction.displayName = "SimplifiedAIBillExtraction";

export default SimplifiedAIBillExtraction;
