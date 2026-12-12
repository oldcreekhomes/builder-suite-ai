import { useParams, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";
import { ensurePdfWorker } from "@/lib/pdfConfig";
import { AppSidebar } from "@/components/AppSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MlProcessingMessage } from "@/components/ui/ml-processing-message";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import { Upload, X, Loader2, Trash2, ExternalLink, FileText, FolderOpen, ChevronLeft, ChevronRight, ChevronDown, Copy } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { cleanSheetNumber, sheetKey, nextVersionFor, DRAWING_DISCIPLINES, orderDrawingDisciplines, resolveDrawingDiscipline } from "@/lib/drawingSheets";

const db = supabase as any;
const BUCKET = "project-files";
const publicUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

type Sheet = { id: string; sheet_number: string; sheet_key: string; title: string | null; discipline: string | null; current_version: number };
type Version = { id: string; sheet_id: string; version_number: number; file_path: string; image_path: string | null; set_name: string | null; uploaded_at: string; uploaded_by: string | null };
type Pending = { pageIndex: number; pdfBytes: Uint8Array; imagePath: string; sheetNumber: string; title: string; discipline: string | null; reading: boolean };

const MAX_PREVIEW_PX = 1600;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`Timed out: ${label}`)), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}

async function renderPage(pdf: any, n: number): Promise<Blob> {
  const page = await pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(2, MAX_PREVIEW_PX / Math.max(base.width, base.height));
  const vp = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
  try {
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp, canvas } as any).promise;
    return await new Promise((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error("Could not make preview"))), "image/jpeg", 0.8));
  } finally {
    canvas.width = 0; canvas.height = 0;
    page.cleanup();
  }
}

export default function ProjectDrawings() {
  const { projectId = "" } = useParams();
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [setName, setSetName] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openSheet, setOpenSheet] = useState<Sheet | null>(null);
  const [viewVersion, setViewVersion] = useState<Version | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const requestedDiscipline = searchParams.get("discipline");

  const updateSearchParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  };

  const { data, isLoading } = useQuery({
    queryKey: ["drawings", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const [s, v] = await Promise.all([
        db.from("drawing_sheets").select("*").eq("project_id", projectId),
        db.from("drawing_sheet_versions").select("*").eq("project_id", projectId).order("version_number", { ascending: false }),
      ]);
      if (s.error) throw s.error; if (v.error) throw v.error;
      return { sheets: s.data as Sheet[], versions: v.data as Version[] };
    },
  });
  const sheets = data?.sheets ?? [];
  const versions = data?.versions ?? [];
  const currentByKey = useMemo(() => new Map(sheets.map((s) => [s.sheet_key, s.current_version])), [sheets]);
  const disciplineByKey = useMemo(() => new Map(sheets.map((s) => [s.sheet_key, s.discipline])), [sheets]);
  const versionsOf = (id: string) => versions.filter((v) => v.sheet_id === id);
  const currentOf = (s: Sheet) => versionsOf(s.id)[0];

  const disciplineGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byDiscipline = new Map<string, { total: number; sheets: Sheet[] }>();
    [...sheets]
      .sort((a, b) => a.sheet_number.localeCompare(b.sheet_number, undefined, { numeric: true }))
      .forEach((sheet) => {
        const discipline = resolveDrawingDiscipline(sheet.sheet_number, sheet.discipline);
        const group = byDiscipline.get(discipline) ?? { total: 0, sheets: [] };
        group.total += 1;
        if (!q || sheet.sheet_number.toLowerCase().includes(q) || (sheet.title || "").toLowerCase().includes(q)) {
          group.sheets.push(sheet);
        }
        byDiscipline.set(discipline, group);
      });
    return orderDrawingDisciplines(byDiscipline.keys()).map((discipline) => ({
      discipline,
      ...byDiscipline.get(discipline)!,
    }));
  }, [sheets, search]);
  const activeDiscipline = disciplineGroups.some((group) => group.discipline === requestedDiscipline)
    ? requestedDiscipline!
    : disciplineGroups[0]?.discipline ?? "";

  const [progress, setProgress] = useState("");
  const readingCount = pending.filter((p) => p.reading).length;
  const mlBusy = preparing || readingCount > 0;
  const mlText = `Reading ${pending.length || ""} sheet${pending.length === 1 ? "" : "s"} from machine learning`.replace("  ", " ");
  const mlDetail = `Finding sheet numbers and titles · ${pending.length - readingCount} of ${pending.length}${preparing && progress ? ` · ${progress}` : ""}`;

  const readTitleBlocks = async (items: Pending[]) => {
    const queue = [...items];
    const worker = async () => {
      while (queue.length) {
        const it = queue.shift()!;
        try {
          const { data } = await supabase.functions.invoke("detect-sheet-info", { body: { file_path: it.imagePath } });
          setPending((p) => p.map((x) => x.imagePath === it.imagePath
            ? { ...x, reading: false, sheetNumber: x.sheetNumber || cleanSheetNumber(data?.sheet_number), title: x.title || data?.sheet_title || "" } : x));
        } catch {
          setPending((p) => p.map((x) => x.imagePath === it.imagePath ? { ...x, reading: false } : x));
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  };

  const cancelRef = useRef(false);

  const handleFiles = async (input: File[]) => {
    const files = input
      .filter((f) => /\.(pdf|png|jpe?g)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!files.length) { toast({ title: "No drawings found", description: "Drop PDF, PNG or JPG files.", variant: "destructive" }); return; }
    setPreparing(true);
    cancelRef.current = false;
    ensurePdfWorker();
    const batch = crypto.randomUUID();
    const failed: string[] = [];
    setSetName(`${files.length === 1 ? files[0].name.replace(/\.\w+$/, "") : "Drawing set"} ${format(new Date(), "MM/dd/yyyy")}`);
    setPending([]);
    setReviewOpen(true);

    // Count pages first
    const pageCounts: number[] = [];
    for (const f of files) {
      if (/\.pdf$/i.test(f.name)) {
        try { pageCounts.push((await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true })).getPageCount()); }
        catch { pageCounts.push(0); }
      } else pageCounts.push(1);
    }
    const total = pageCounts.reduce((a, b) => a + b, 0);
    toast({ title: `Found ${files.length} file${files.length === 1 ? "" : "s"}, ${total} page${total === 1 ? "" : "s"}` });

    let n = 0;
    const add = (it: Pending) => { setPending((p) => [...p, it]); readTitleBlocks([it]); };
    for (const file of files) {
      if (cancelRef.current) break;
      let pdf: any = null;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (/\.pdf$/i.test(file.name)) {
          const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
          pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
          for (let i = 0; i < src.getPageCount(); i++) {
            if (cancelRef.current) break;
            n++; setProgress(`Preparing ${n} of ${total}...`);
            const idx = n;
            try {
              await withTimeout((async () => {
                const one = await PDFDocument.create();
                const [pg] = await one.copyPages(src, [i]);
                one.addPage(pg);
                const pdfBytes = await one.save();
                const img = await renderPage(pdf, i + 1);
                const imagePath = `drawings/${projectId}/${batch}/${idx}.jpg`;
                const up = await supabase.storage.from(BUCKET).upload(imagePath, img, { contentType: "image/jpeg" });
                if (up.error) throw up.error;
                add({ pageIndex: idx - 1, pdfBytes, imagePath, sheetNumber: "", title: "", discipline: null, reading: true });
              })(), 60000, `${file.name} page ${i + 1}`);
            } catch (e) {
              console.error("Drawing page failed", file.name, "page", i + 1, e);
              failed.push(`${file.name}, page ${i + 1}`);
            }
          }
        } else {
          n++; setProgress(`Preparing ${n} of ${total}...`);
          const idx = n;
          await withTimeout((async () => {
            const isPng = /\.png$/i.test(file.name);
            const one = await PDFDocument.create();
            const im = isPng ? await one.embedPng(bytes) : await one.embedJpg(bytes);
            one.addPage([im.width, im.height]).drawImage(im, { x: 0, y: 0, width: im.width, height: im.height });
            const pdfBytes = await one.save();
            const imagePath = `drawings/${projectId}/${batch}/${idx}.${isPng ? "png" : "jpg"}`;
            const up = await supabase.storage.from(BUCKET).upload(imagePath, file, { contentType: file.type || (isPng ? "image/png" : "image/jpeg") });
            if (up.error) throw up.error;
            add({ pageIndex: idx - 1, pdfBytes, imagePath, sheetNumber: "", title: "", discipline: null, reading: true });
          })(), 60000, file.name);
        }
      } catch (e) {
        console.error("Drawing file failed", file.name, e);
        failed.push(file.name);
      } finally {
        try { await pdf?.destroy(); } catch { /* ignore */ }
      }
    }
    setPreparing(false); setProgress("");
    if (failed.length) toast({ title: `Couldn't read ${failed.length} page${failed.length === 1 ? "" : "s"}`, description: failed.join("; "), variant: "destructive" });
  };

  useEffect(() => {
    if (!preparing) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [preparing]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: true,
    disabled: preparing,
    accept: { "application/pdf": [".pdf"], "image/png": [".png"], "image/jpeg": [".jpg", ".jpeg"] },
    onDrop: (files) => { if (files.length) handleFiles(files); },
  });
  const folderRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    const missing = pending.filter((p) => !sheetKey(p.sheetNumber));
    if (missing.length) { toast({ title: "Every page needs a sheet number", description: `Page ${missing.map((m) => m.pageIndex + 1).join(", ")}`, variant: "destructive" }); return; }
    setSaving(true);
    try {
      for (const p of pending) {
        const filePath = p.imagePath.replace(/\.(png|jpg)$/, ".pdf");
        const up = await supabase.storage.from(BUCKET).upload(filePath, new Blob([p.pdfBytes as BlobPart], { type: "application/pdf" }), { contentType: "application/pdf" });
        if (up.error) throw up.error;
        const { error } = await db.rpc("add_drawing_version", {
          _project_id: projectId, _sheet_number: cleanSheetNumber(p.sheetNumber), _title: p.title,
          _discipline: resolveDrawingDiscipline(p.sheetNumber, p.discipline, disciplineByKey.get(sheetKey(p.sheetNumber))), _file_path: filePath, _image_path: p.imagePath,
          _set_name: setName, _page_index: p.pageIndex,
        });
        if (error) throw error;
      }
      toast({ title: `Saved ${pending.length} sheet${pending.length === 1 ? "" : "s"}` });
      setPending([]); setReviewOpen(false);
      qc.invalidateQueries({ queryKey: ["drawings", projectId] });
    } catch (e: any) {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const cancelReview = async () => {
    cancelRef.current = true;
    const paths = pending.map((p) => p.imagePath);
    setPending([]); setReviewOpen(false);
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  };

  const [pendingDelete, setPendingDelete] = useState<Version | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const deleteVersion = async (v: Version) => {
    const rest = versionsOf(v.sheet_id).filter((x) => x.id !== v.id);
    const { error } = await db.from("drawing_sheet_versions").delete().eq("id", v.id);
    if (error) { toast({ title: "Delete failed", description: error.message, variant: "destructive" }); return; }
    if (rest.length === 0) { await db.from("drawing_sheets").delete().eq("id", v.sheet_id); setOpenSheet(null); }
    else await db.from("drawing_sheets").update({ current_version: Math.max(...rest.map((r) => r.version_number)) }).eq("id", v.sheet_id);
    await supabase.storage.from(BUCKET).remove([v.file_path, v.image_path].filter(Boolean) as string[]);
    setViewVersion(null);
    qc.invalidateQueries({ queryKey: ["drawings", projectId] });
  };

  const batchTags = pending.map((p, i) => {
    if (!sheetKey(p.sheetNumber)) return null;
    return nextVersionFor(p.sheetNumber, currentByKey, pending.slice(0, i).map((x) => x.sheetNumber));
  });

  const updatingSheets = pending.filter((_, i) => (batchTags[i] ?? 0) > 1);
  const newSheets = pending.filter((_, i) => batchTags[i] === 1);
  const requestSave = () => { if (updatingSheets.length) setConfirmSaveOpen(true); else save(); };

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchorRef = useRef<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const toggleSheet = (list: Sheet[], id: string, shift: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const turnOn = !prev.has(id);
      const a = anchorRef.current ? list.findIndex((x) => x.id === anchorRef.current) : -1;
      const b = list.findIndex((x) => x.id === id);
      if (shift && a >= 0 && b >= 0) {
        list.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => turnOn ? next.add(x.id) : next.delete(x.id));
      } else if (turnOn) next.add(id); else next.delete(id);
      return next;
    });
    anchorRef.current = id;
  };
  const downloadSelected = async (list: Sheet[]) => {
    const picks = list.filter((x) => selected.has(x.id));
    if (!picks.length) return;
    setDownloading(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      for (const sh of picks) {
        const c = currentOf(sh); if (!c) continue;
        const { data: blob, error } = await supabase.storage.from(BUCKET).download(c.file_path);
        if (error) throw error;
        const name = `${sh.sheet_number}${sh.title ? ` - ${sh.title}` : ""}`.replace(/[\\/:*?"<>|]/g, "-");
        zip.file(`${name}.pdf`, blob);
      }
      const url = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
      const el = document.createElement("a"); el.href = url; el.download = `Drawings ${format(new Date(), "MM-dd-yyyy")}.zip`; el.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast({ title: "Download failed", description: e?.message ?? String(e), variant: "destructive" });
    } finally { setDownloading(false); }
  };

  const [renameSheet, setRenameSheet] = useState<Sheet | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [bulkDelete, setBulkDelete] = useState<Sheet[] | null>(null);
  const [share, setShare] = useState<{ names: string[]; link: string; busy: boolean } | null>(null);
  const shareSelected = async (list: Sheet[]) => {
    const picks = list.filter((x) => selected.has(x.id) && currentOf(x));
    if (!picks.length) return;
    const names = picks.map((sh) => `${sh.sheet_number}${sh.title ? ` - ${sh.title}` : ""}`.replace(/[\\/:*?"<>|]/g, "-") + ".pdf");
    setShare({ names, link: "", busy: true });
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("You must be signed in to share.");
      const shareId = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      const files = picks.map((sh, i) => { const c = currentOf(sh)!; return { id: c.id, original_filename: names[i], relative_path: names[i], file_size: 0, file_type: "pdf", storage_path: c.file_path, project_id: projectId, uploaded_by: c.uploaded_by, uploaded_at: c.uploaded_at }; });
      const single = files.length === 1;
      const { error } = await db.from("shared_links").insert({
        share_id: shareId, share_type: single ? "file" : "folder",
        data: single ? { files } : { folder_path: "Drawings", folders: [], files },
        created_by: u.user.id, expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });
      if (error) throw error;
      setShare({ names, link: `https://nlmnwlvmmkngrgatnzkj.supabase.co/functions/v1/share-redirect?id=${shareId}&type=f`, busy: false });
    } catch (e: any) {
      setShare(null);
      toast({ title: "Share failed", description: e?.message ?? String(e), variant: "destructive" });
    }
  };
  const saveRename = async () => {
    const sh = renameSheet; if (!sh) return;
    const { error } = await db.from("drawing_sheets").update({ title: renameTitle.trim() || null }).eq("id", sh.id);
    if (error) { toast({ title: "Rename failed", description: error.message, variant: "destructive" }); return; }
    setRenameSheet(null);
    qc.invalidateQueries({ queryKey: ["drawings", projectId] });
  };
  const deleteSheets = async (list: Sheet[]) => {
    const ids = list.map((x) => x.id);
    const paths = ids.flatMap((id) => versionsOf(id).flatMap((v) => [v.file_path, v.image_path])).filter(Boolean) as string[];
    const { error: e1 } = await db.from("drawing_sheet_versions").delete().in("sheet_id", ids);
    const { error: e2 } = e1 ? { error: e1 } : await db.from("drawing_sheets").delete().in("id", ids);
    if (e2) { toast({ title: "Delete failed", description: e2.message, variant: "destructive" }); return; }
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    setSelected(new Set());
    toast({ title: `Deleted ${ids.length} drawing${ids.length === 1 ? "" : "s"}` });
    qc.invalidateQueries({ queryKey: ["drawings", projectId] });
  };

  const shown = viewVersion ?? (openSheet ? currentOf(openSheet) : undefined);
  const viewerSheets = disciplineGroups.find((g) => g.discipline === activeDiscipline)?.sheets ?? [];
  const viewerIndex = openSheet ? viewerSheets.findIndex((s) => s.id === openSheet.id) : -1;
  const goToSheet = (step: number) => {
    const next = viewerSheets[viewerIndex + step];
    if (next) { setOpenSheet(next); setViewVersion(null); }
  };
  useEffect(() => {
    if (!openSheet) return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      if (e.key === "ArrowLeft") goToSheet(-1);
      if (e.key === "ArrowRight") goToSheet(1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <SidebarInset className="flex-1">
          <DashboardHeader
            title="Drawings"
            subtitle="One place for every sheet, always on the latest version."
            projectId={projectId}
            headerAction={
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={preparing}>
                  <FileText className="h-4 w-4 mr-2" />Choose Drawings
                </Button>
                <Button variant="outline" size="sm" onClick={() => folderRef.current?.click()} disabled={preparing}>
                  <FolderOpen className="h-4 w-4 mr-2" />Choose Folder
                </Button>
                <Input placeholder="Search sheet number or title" value={search} onChange={(e) => updateSearchParam("q", e.target.value)} className="h-9 w-64" />
              </div>
            }
          />
          <input ref={fileRef} type="file" multiple accept="application/pdf,image/png,image/jpeg" className="hidden"
            onChange={(e) => { const f = Array.from(e.target.files || []); if (f.length) handleFiles(f); e.target.value = ""; }} />
          <input ref={folderRef} type="file" multiple className="hidden" {...({ webkitdirectory: "", directory: "" } as any)}
            onChange={(e) => { const f = Array.from(e.target.files || []); if (f.length) handleFiles(f); e.target.value = ""; }} />
          <div className="p-6 space-y-4">
            <Card>
              <div {...getRootProps()} className={`p-8 text-center cursor-pointer ${isDragActive ? "bg-muted" : ""}`}>
                <input {...getInputProps()} />
                {mlBusy ? <MlProcessingMessage text={mlText} detail={mlDetail} className="py-4" /> : (<>
                <Upload className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">{isDragActive ? "Drop drawings here" : "Upload drawings by dragging and dropping here"}</h3>
                <p className="text-muted-foreground mb-4">Drag and drop drawings or folders here, or use the buttons in the header to select files.</p>
                <p className="text-sm text-muted-foreground">Supports: PDF, PNG, JPG</p></>)}
              </div>
            </Card>
            {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> :
              disciplineGroups.length === 0 ? <p className="text-sm text-muted-foreground">No drawings yet. Upload a PDF drawing set to get started.</p> :
              <Tabs value={activeDiscipline} onValueChange={(value) => updateSearchParam("discipline", value)} className="space-y-4">
                <TabsList className="w-full justify-start overflow-x-auto">
                  {disciplineGroups.map((group) => (
                    <TabsTrigger key={group.discipline} value={group.discipline} className="gap-2">
                      {group.discipline}<Badge variant="secondary">{group.total}</Badge>
                    </TabsTrigger>
                  ))}
                </TabsList>
                {disciplineGroups.map((group) => (
                  <TabsContent key={group.discipline} value={group.discipline} className="mt-0">
                    {group.sheets.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No {group.discipline} sheets match your search.</p>
                    ) : (<>
                      {(() => { const n = group.sheets.filter((x) => selected.has(x.id)).length; const all = n === group.sheets.length; return (
                        <div className="flex items-center gap-3 mb-3 text-sm">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <Checkbox aria-label="Select all sheets" checked={all ? true : n > 0 ? "indeterminate" : false}
                              onCheckedChange={() => { anchorRef.current = null; setSelected((prev) => { const next = new Set(prev); group.sheets.forEach((x) => all ? next.delete(x.id) : next.add(x.id)); return next; }); }} />
                            Select all
                          </label>
                          {n > 0 && <>
                            <span className="text-muted-foreground">{n} selected · Shift-click to select a range</span>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" disabled={downloading}>{downloading && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Actions<ChevronDown className="h-4 w-4 ml-1" /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start">
                                <DropdownMenuItem onClick={() => downloadSelected(group.sheets)}>Download</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => shareSelected(group.sheets)}>Share</DropdownMenuItem>
                                {n === 1 && <DropdownMenuItem onClick={() => { const sh = group.sheets.find((x) => selected.has(x.id))!; setRenameSheet(sh); setRenameTitle(sh.title ?? ""); }}>Rename</DropdownMenuItem>}
                                <DropdownMenuItem onClick={() => setSelected(new Set())}>Clear</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-destructive" onClick={() => setBulkDelete(group.sheets.filter((x) => selected.has(x.id)))}>Delete</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>}
                        </div>); })()}
                      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {group.sheets.map((s) => { const c = currentOf(s); return (
                          <div key={s.id} role="button" tabIndex={0} onClick={() => { setOpenSheet(s); setViewVersion(null); }}
                            onKeyDown={(e) => { if (e.key === "Enter") { setOpenSheet(s); setViewVersion(null); } }}
                            className={`text-left border rounded-md overflow-hidden hover:border-foreground transition-colors bg-card cursor-pointer ${selected.has(s.id) ? "border-foreground ring-1 ring-foreground" : ""}`}>
                            <div className="aspect-[4/3] bg-muted">{c?.image_path && <img src={publicUrl(c.image_path)} alt={s.sheet_number} className="w-full h-full object-contain" loading="lazy" />}</div>
                            <div className="p-2 flex items-center gap-2">
                              <span className="text-sm font-medium truncate min-w-0 flex-1" title={`${s.sheet_number}${s.title ? ` · ${s.title}` : ""}`}>
                                {s.sheet_number}{s.title && <span className="text-muted-foreground font-normal"> · {s.title}</span>}
                              </span>
                              <Badge variant="secondary" className="shrink-0">V{s.current_version}</Badge>
                              <span className="shrink-0 flex" onClick={(e) => { e.stopPropagation(); toggleSheet(group.sheets, s.id, e.shiftKey); }}>
                                <Checkbox aria-label={`Select sheet ${s.sheet_number}`} checked={selected.has(s.id)} className="pointer-events-none" />
                              </span>
                            </div>
                          </div>); })}
                      </div>
                    </>)}
                  </TabsContent>
                ))}
              </Tabs>}
          </div>
        </SidebarInset>
      </div>

      <Dialog open={reviewOpen} onOpenChange={(o) => { if (!o && !saving) cancelReview(); }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          {mlBusy ? <div className="rounded-md border bg-muted/30"><MlProcessingMessage text={mlText} detail={mlDetail} className="py-6" /></div> : (<>
          <DialogHeader><DialogTitle>Review sheets before saving</DialogTitle></DialogHeader>
          <div className="flex items-center gap-2">
            <span className="text-sm whitespace-nowrap">Set name</span>
            <Input value={setName} onChange={(e) => setSetName(e.target.value)} />
          </div>
          <Table className="table-fixed">
            <TableHeader><TableRow>
              <TableHead className="w-24">Page</TableHead><TableHead className="w-32">Sheet #</TableHead>
              <TableHead className="w-40">Discipline</TableHead><TableHead>Title</TableHead><TableHead className="w-36">Will save as</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {pending.map((p, i) => (
                <TableRow key={p.pageIndex}>
                  <TableCell><img src={publicUrl(p.imagePath)} alt="" className="h-12 w-16 object-contain bg-muted rounded" /></TableCell>
                  <TableCell><Input value={p.sheetNumber} placeholder={p.reading ? "✦ Reading..." : "e.g. A-101"}
                    onChange={(e) => setPending((x) => x.map((y) => y.pageIndex === p.pageIndex ? { ...y, sheetNumber: e.target.value } : y))} /></TableCell>
                  <TableCell>
                    <Select
                      value={resolveDrawingDiscipline(p.sheetNumber, p.discipline, disciplineByKey.get(sheetKey(p.sheetNumber)))}
                      onValueChange={(discipline) => setPending((x) => x.map((y) => y.pageIndex === p.pageIndex ? { ...y, discipline } : y))}
                    >
                      <SelectTrigger aria-label={`Discipline for page ${p.pageIndex + 1}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DRAWING_DISCIPLINES.map((discipline) => <SelectItem key={discipline} value={discipline}>{discipline}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell><Input value={p.title} placeholder={p.reading ? "✦ Reading..." : "Sheet title"}
                    onChange={(e) => setPending((x) => x.map((y) => y.pageIndex === p.pageIndex ? { ...y, title: e.target.value } : y))} /></TableCell>
                  <TableCell>{batchTags[i] == null ? <span className="text-xs text-destructive">Needs sheet #</span>
                    : batchTags[i] === 1 ? <Badge>New</Badge> : <Badge variant="secondary">Version {batchTags[i]}</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </>)}
          <DialogFooter>
            <Button variant="outline" onClick={cancelReview} disabled={saving}>Cancel</Button>
            <Button onClick={requestSave} disabled={saving || preparing || pending.length === 0 || pending.some((p) => p.reading)}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save {pending.length} sheets
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!openSheet} onOpenChange={(o) => { if (!o) { setOpenSheet(null); setViewVersion(null); } }}>
        <DialogContent className="max-w-none w-screen h-screen sm:rounded-none flex flex-col p-4 gap-3">
          {openSheet && (<>
            <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0">
              <DialogTitle className="truncate">
                {viewerIndex >= 0 ? `Sheet ${viewerIndex + 1} of ${viewerSheets.length}` : `Sheet ${openSheet.sheet_number}`}{openSheet.title ? ` · ${openSheet.title}` : ""}
              </DialogTitle>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="outline" size="icon" aria-label="Previous sheet" disabled={viewerIndex <= 0} onClick={() => goToSheet(-1)}><ChevronLeft className="h-4 w-4" /></Button>
                <Button variant="outline" size="icon" aria-label="Next sheet" disabled={viewerIndex < 0 || viewerIndex >= viewerSheets.length - 1} onClick={() => goToSheet(1)}><ChevronRight className="h-4 w-4" /></Button>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline">V{shown?.version_number ?? openSheet.current_version}{shown?.version_number === openSheet.current_version ? " (current)" : ""}<ChevronDown className="h-4 w-4 ml-1" /></Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72 space-y-2 max-h-[60vh] overflow-y-auto">
                    <h4 className="text-sm font-semibold">Version history</h4>
                    {versionsOf(openSheet.id).map((v) => (
                      <div key={v.id} className={`border rounded p-2 text-xs cursor-pointer ${shown?.id === v.id ? "border-foreground" : ""}`} onClick={() => setViewVersion(v)}>
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Version {v.version_number}{v.version_number === openSheet.current_version ? " (current)" : ""}</span>
                          <div className="flex gap-1">
                            <a href={publicUrl(v.file_path)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Open PDF"><ExternalLink className="h-3.5 w-3.5" /></a>
                            <button onClick={(e) => { e.stopPropagation(); setPendingDelete(v); }} title="Delete version"><Trash2 className="h-3.5 w-3.5 text-destructive" /></button>
                          </div>
                        </div>
                        <div className="text-muted-foreground">{format(new Date(v.uploaded_at), "MM/dd/yyyy")}</div>
                      </div>
                    ))}
                  </PopoverContent>
                </Popover>
                {shown?.file_path && <Button variant="outline" size="icon" asChild><a href={publicUrl(shown.file_path)} target="_blank" rel="noreferrer" aria-label="Open PDF"><ExternalLink className="h-4 w-4" /></a></Button>}
                <Button variant="ghost" size="icon" aria-label="Close" onClick={() => { setOpenSheet(null); setViewVersion(null); }}><X className="h-5 w-5" /></Button>
              </div>
            </DialogHeader>
            <div className="bg-muted rounded flex-1 min-h-0">
              {shown?.image_path && <ZoomableImage key={openSheet.id} src={publicUrl(shown.image_path)} pdfUrl={shown.file_path ? publicUrl(shown.file_path) : undefined} />}
            </div>
          </>)}
        </DialogContent>
      </Dialog>
      <Dialog open={confirmSaveOpen} onOpenChange={setConfirmSaveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Upload new versions?</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <p><span className="font-medium">{updatingSheets.length} existing sheet{updatingSheets.length === 1 ? "" : "s"}</span> will get a new version: {updatingSheets.map((p) => cleanSheetNumber(p.sheetNumber)).join(", ")}</p>
            {newSheets.length > 0 && <p><span className="font-medium">{newSheets.length} new sheet{newSheets.length === 1 ? "" : "s"}</span> will be added: {newSheets.map((p) => cleanSheetNumber(p.sheetNumber)).join(", ")}</p>}
            <p className="text-muted-foreground">Earlier versions are kept in each sheet's version history.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmSaveOpen(false)}>Go back</Button>
            <Button onClick={() => { setConfirmSaveOpen(false); save(); }}>Confirm and save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmationDialog
        open={!!bulkDelete}
        onOpenChange={(o) => { if (!o) setBulkDelete(null); }}
        title={bulkDelete?.length === 1 ? "Delete this drawing?" : `Delete ${bulkDelete?.length ?? 0} drawings?`}
        description="Every version of the selected drawings will be deleted. This can't be undone."
        onConfirm={async () => { const l = bulkDelete; setBulkDelete(null); if (l) await deleteSheets(l); }}
      />
      <Dialog open={!!share} onOpenChange={(o) => { if (!o) setShare(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{share?.names.length === 1 ? "Share Drawing" : `Share ${share?.names.length ?? 0} Drawings`}</DialogTitle></DialogHeader>
          <div className="p-2 bg-yellow-50 border border-yellow-200 rounded text-yellow-800 text-sm">⚠️ This link will expire in 7 days. Please download the files within this timeframe.</div>
          <div className="max-h-40 overflow-y-auto text-sm space-y-1">
            {share?.names.map((n) => <div key={n} className="flex items-center gap-2 truncate"><FileText className="h-4 w-4 shrink-0 text-muted-foreground" />{n}</div>)}
          </div>
          {share?.busy ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Generating share link...</div>
          ) : (
            <div className="flex gap-2">
              <Input aria-label="Share link" value={share?.link ?? ""} readOnly className="flex-1" />
              <Button variant="outline" size="icon" aria-label="Copy link" onClick={async () => { await navigator.clipboard.writeText(share?.link ?? ""); toast({ title: "Copied!", description: "Link copied to clipboard" }); }}><Copy className="h-4 w-4" /></Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!renameSheet} onOpenChange={(o) => { if (!o) setRenameSheet(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Rename sheet {renameSheet?.sheet_number}</DialogTitle></DialogHeader>
          <Input aria-label="Sheet title" value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveRename(); }} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameSheet(null)}>Cancel</Button>
            <Button onClick={saveRename}>Rename</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DeleteConfirmationDialog
        open={!!pendingDelete}
        onOpenChange={(o) => { if (!o) setPendingDelete(null); }}
        title="Delete this version?"
        description={pendingDelete && openSheet ? `Delete Version ${pendingDelete.version_number} of sheet ${openSheet.sheet_number}${openSheet.title ? ` - ${openSheet.title}` : ""}? This can't be undone.` : ""}
        onConfirm={async () => { const v = pendingDelete; setPendingDelete(null); if (v) await deleteVersion(v); }}
      />
    </SidebarProvider>
  );
}

function ZoomableImage({ src, pdfUrl }: { src: string; pdfUrl?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const viewRef = useRef(view); viewRef.current = view;
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sharp, setSharp] = useState<string | null>(null);
  const pageRef = useRef<any>(null);
  const [renderZoom, setRenderZoom] = useState(1);
  useEffect(() => {
    setSharp(null); pageRef.current = null; if (!pdfUrl) return;
    let doc: any; let dead = false;
    (async () => {
      try {
        ensurePdfWorker(); doc = await pdfjsLib.getDocument(pdfUrl).promise;
        const page = await doc.getPage(1);
        if (dead) return; pageRef.current = page; setRenderZoom((z) => z + 0.0001);
      } catch (e) { console.error("Drawing PDF load failed", e); }
    })();
    return () => { dead = true; doc?.destroy?.(); };
  }, [pdfUrl]);
  useEffect(() => { const t = setTimeout(() => setRenderZoom(view.z), 250); return () => clearTimeout(t); }, [view.z]);
  useEffect(() => {
    const page = pageRef.current, el = ref.current; if (!page || !el) return;
    let task: any; let dead = false;
    const base = page.getViewport({ scale: 1 });
    const fit = Math.min(el.clientWidth / base.width, el.clientHeight / base.height);
    let scale = fit * (window.devicePixelRatio || 1) * Math.max(1, renderZoom);
    const longest = Math.max(base.width, base.height) * scale;
    if (longest > 8000) scale *= 8000 / longest;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    task = page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp });
    task.promise.then(() => { if (!dead) canvas.toBlob((b) => { if (b && !dead) setSharp((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); }); }); }).catch(() => {});
    return () => { dead = true; task?.cancel?.(); };
  }, [renderZoom]);
  const clampView = (z: number, x: number, y: number) => {
    const el = ref.current; if (!el || z <= 1) return { z: 1, x: 0, y: 0 };
    const w = el.clientWidth, h = el.clientHeight;
    return { z, x: Math.min(0, Math.max(w - w * z, x)), y: Math.min(0, Math.max(h - h * z, y)) };
  };
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const next = Math.min(8, Math.max(1, v.z * Math.exp(-dy * 0.0015)));
      const r = el.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top; const k = next / v.z;
      setView(clampView(next, px - (px - v.x) * k, py - (py - v.y) * k));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  return (
    <div ref={ref} className="relative w-full h-full overflow-hidden select-none" style={{ cursor: dragging ? "grabbing" : "grab", touchAction: "none" }}
      onDoubleClick={() => setView({ z: 1, x: 0, y: 0 })}
      onPointerDown={(e) => { if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: viewRef.current.x, oy: viewRef.current.y }; setDragging(true); }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; setView(clampView(viewRef.current.z, d.ox + e.clientX - d.x, d.oy + e.clientY - d.y)); }}
      onPointerUp={() => { drag.current = null; setDragging(false); }}
      onPointerCancel={() => { drag.current = null; setDragging(false); }}>
      <img src={sharp || src} alt="" draggable={false} className="w-full h-full object-contain"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`, transformOrigin: "0 0" }} />
      <div className="absolute bottom-2 right-2 flex items-center gap-2 rounded bg-background/90 border px-2 py-1 text-xs">
        <span>{Math.round(view.z * 100)}%</span>
        <button className="font-medium" onClick={() => setView({ z: 1, x: 0, y: 0 })}>Fit</button>
      </div>
    </div>
  );
}
