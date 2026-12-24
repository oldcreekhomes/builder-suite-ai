import { useEffect, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { ensurePdfWorker } from "@/lib/pdfConfig";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Loader2 } from "lucide-react";
import { diffInk, isSameDrawing, classifyDrawing, sameShape, REMOVED_RGB, ADDED_RGB, type DrawingMatch } from "@/lib/drawingCompare";

/** One version of a sheet: its preview image, plus its PDF when a sharper comparison is wanted. */
export type DrawingSource = { image: string; pdf?: string | Uint8Array };
export type CompareMode = "highlight" | "fade";
export type DrawingDiff = {
  status: "loading" | "ready" | "error";
  diffUrl?: string; olderUrl?: string; newerUrl?: string;
  changed?: number; ink?: number; sharp?: boolean;
};

const DETECT_PX = 1600;
const SHARP_PX = 3000;

function blank(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  return { canvas, ctx };
}

async function imageCanvas(url: string, maxPx: number): Promise<HTMLCanvasElement> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load drawing (${res.status})`);
  const bmp = await createImageBitmap(await res.blob());
  const k = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const { canvas, ctx } = blank(Math.round(bmp.width * k), Math.round(bmp.height * k));
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas;
}

async function pdfCanvas(pdf: string | Uint8Array, maxPx: number): Promise<HTMLCanvasElement> {
  ensurePdfWorker();
  const doc = await pdfjsLib.getDocument(typeof pdf === "string" ? pdf : { data: pdf.slice() }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: maxPx / Math.max(base.width, base.height) });
    const { canvas, ctx } = blank(Math.floor(vp.width), Math.floor(vp.height));
    await page.render({ canvasContext: ctx, viewport: vp, canvas } as any).promise;
    return canvas;
  } finally { await doc.destroy(); }
}

/** Lays the older drawing over the newer one's page size and compares the linework. */
function compare(older: HTMLCanvasElement, newer: HTMLCanvasElement) {
  const w = newer.width, h = newer.height;
  let a = older;
  if (older.width !== w || older.height !== h) { const s = blank(w, h); s.ctx.drawImage(older, 0, 0, w, h); a = s.canvas; }
  const pa = a.getContext("2d")!.getImageData(0, 0, w, h).data;
  const pb = newer.getContext("2d")!.getImageData(0, 0, w, h).data;
  return { ...diffInk(pa, pb, w, h), w, h, olderCanvas: a };
}

const toUrl = (c: HTMLCanvasElement, type = "image/png") =>
  new Promise<string>((res, rej) => c.toBlob((b) => (b ? res(URL.createObjectURL(b)) : rej(new Error("Could not build comparison"))), type, 0.9));

/** Used at upload: is the new page the same drawing as the saved one, a revision of it, or another drawing altogether? */
export async function matchDrawing(olderImage: string, newerImage: string): Promise<{ match: DrawingMatch; ratio: number }> {
  const [a, b] = await Promise.all([imageCanvas(olderImage, DETECT_PX), imageCanvas(newerImage, DETECT_PX)]);
  if (!sameShape(a.width, a.height, b.width, b.height)) return { match: "different", ratio: 1 };
  const d = compare(a, b);
  return { match: classifyDrawing(d), ratio: d.ink ? d.changed / d.ink : 0 };
}

/** Builds the change overlay for two versions: quickly from previews, then sharply from the PDFs. */
export function useDrawingDiff(older: DrawingSource | null, newer: DrawingSource | null): DrawingDiff {
  const [state, setState] = useState<DrawingDiff & { key?: string }>({ status: "loading" });
  const key = older && newer ? `${older.image}|${newer.image}` : "";
  useEffect(() => {
    if (!older || !newer) return;
    let dead = false; const made: string[] = [];
    setState({ status: "loading" });
    const stage = async (load: (s: DrawingSource) => Promise<HTMLCanvasElement>, sharp: boolean) => {
      const [a, b] = await Promise.all([load(older), load(newer)]);
      const d = compare(a, b);
      const out = blank(d.w, d.h);
      out.ctx.putImageData(new ImageData(d.overlay as any, d.w, d.h), 0, 0);
      const [diffUrl, olderUrl, newerUrl] = await Promise.all([toUrl(out.canvas), toUrl(d.olderCanvas, "image/jpeg"), toUrl(b, "image/jpeg")]);
      made.push(diffUrl, olderUrl, newerUrl);
      if (!dead) setState({ key, status: "ready", diffUrl, olderUrl, newerUrl, changed: d.changed, ink: d.ink, sharp });
    };
    (async () => {
      try {
        await stage((s) => imageCanvas(s.image, DETECT_PX), !(older.pdf && newer.pdf));
        if (!dead && older.pdf && newer.pdf) await stage((s) => pdfCanvas(s.pdf!, SHARP_PX), true);
      } catch (e) {
        console.error("Drawing comparison failed", e);
        if (!dead) setState((s) => (s.status === "ready" && s.key === key ? { ...s, sharp: true } : { key, status: "error" }));
      }
    })();
    return () => { dead = true; made.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state : { status: "loading" };
}

const swatch = (rgb: number[]) => ({ backgroundColor: `rgb(${rgb.join(",")})` });

export function CompareBar({ diff, mode, onMode, fade, onFade, olderLabel, newerLabel }: {
  diff: DrawingDiff; mode: CompareMode; onMode: (m: CompareMode) => void;
  fade: number; onFade: (n: number) => void; olderLabel: string; newerLabel: string;
}) {
  const same = diff.status === "ready" && isSameDrawing({ changed: diff.changed ?? 0 });
  const pct = diff.ink ? ((diff.changed ?? 0) / diff.ink) * 100 : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm" data-testid="compare-bar">
      <div className="flex gap-1">
        <Button type="button" size="sm" variant={mode === "highlight" ? "default" : "outline"} onClick={() => onMode("highlight")}>Highlight changes</Button>
        <Button type="button" size="sm" variant={mode === "fade" ? "default" : "outline"} onClick={() => onMode("fade")}>Fade between</Button>
      </div>
      {mode === "highlight" ? (
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={swatch(REMOVED_RGB)} />Only in {olderLabel} (removed)</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={swatch(ADDED_RGB)} />Only in {newerLabel} (added)</span>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span>{olderLabel}</span>
          <Slider aria-label="Fade between versions" className="w-48" min={0} max={100} step={1} value={[fade]} onValueChange={(v) => onFade(v[0])} />
          <span>{newerLabel}</span>
        </div>
      )}
      <span className="font-medium" data-testid="compare-result">
        {diff.status === "loading" ? <span className="flex items-center gap-1.5 font-normal text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Comparing...</span>
          : diff.status === "error" ? <span className="text-destructive">Couldn't compare these two versions.</span>
          : same ? `No differences found — ${newerLabel} is the same drawing as ${olderLabel}.`
          : `Changes found — ${pct < 0.1 ? "less than 0.1" : pct.toFixed(1)}% of the linework differs.`}
      </span>
      {diff.status === "ready" && !diff.sharp && <span className="flex items-center gap-1.5 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Sharpening...</span>}
    </div>
  );
}

/** What the zoomable viewer should draw while comparing. */
export function compareLayers(diff: DrawingDiff, mode: CompareMode, fade: number): { src: string; top?: { src: string; opacity: number } } | undefined {
  if (diff.status !== "ready") return undefined;
  if (mode === "highlight") return { src: diff.diffUrl! };
  return { src: diff.olderUrl!, top: { src: diff.newerUrl!, opacity: fade / 100 } };
}
