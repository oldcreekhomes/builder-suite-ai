import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BillMentionTextarea } from "./BillMentionTextarea";
import { useBillMentionHistory, NoteMentionStatus } from "./BillMentionHistory";
import { toast } from "@/hooks/use-toast";
import { StickyNote, User, Calendar } from "lucide-react";
import { appendBillNote, formatBillNote, parseBillNotes } from "@/lib/billNoteUtils";
import { supabase } from "@/integrations/supabase/client";

interface BillNotesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billInfo: {
    vendor: string;
    amount: number;
  };
  initialValue: string;
  onSave: (notes: string) => void | Promise<unknown>;
  billId?: string;
  projectId?: string;
  stageNote?: boolean;
}

export function BillNotesDialog({
  open,
  onOpenChange,
  billInfo,
  initialValue,
  onSave,
  billId,
  projectId,
  stageNote = false,
}: BillNotesDialogProps) {
  const [newNote, setNewNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [legacyUserName, setLegacyUserName] = useState<string>("");
  const [legacyDate, setLegacyDate] = useState<string>("");

  // Reset new note when dialog opens
  useEffect(() => {
    if (open) {
      setNewNote("");
    }
  }, [open]);

  // Fetch the bill's creator/created_at to use as fallback for legacy notes
  useEffect(() => {
    if (!open || !billId) {
      if (!open) {
        setLegacyUserName("");
        setLegacyDate("");
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const { data: bill } = await supabase
          .from("bills")
          .select("created_by, created_at")
          .eq("id", billId)
          .maybeSingle();
        if (cancelled || !bill) return;

        let name = "";
        if ((bill as any).created_by) {
          const { data: userRow } = await supabase
            .from("users")
            .select("first_name, last_name, email")
            .eq("id", (bill as any).created_by)
            .maybeSingle();
          if (userRow) {
            name =
              `${(userRow as any).first_name || ""} ${(userRow as any).last_name || ""}`.trim() ||
              (userRow as any).email ||
              "";
          }
        }

        let date = "";
        if ((bill as any).created_at) {
          const d = new Date((bill as any).created_at);
          if (!isNaN(d.getTime())) {
            date = d.toLocaleDateString("en-US", {
              month: "2-digit",
              day: "2-digit",
              year: "numeric",
            });
          }
        }

        if (!cancelled) {
          setLegacyUserName(name);
          setLegacyDate(date);
        }
      } catch (err) {
        console.error("Error loading bill creator for legacy notes:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, billId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      let noteToSave = newNote;
      if (stageNote) {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) throw new Error("Sign in to save notes");
        const { data: author, error } = await supabase.from("users").select("first_name,last_name").eq("id", user.id).single();
        if (error) throw error;
        const name = `${author.first_name || ""} ${author.last_name || ""}`.trim() || "Team member";
        noteToSave = appendBillNote(initialValue, formatBillNote(name, newNote));
      }
      await onSave(noteToSave);
      setNewNote("");
      onOpenChange(false);
    } catch {
      toast({ title: "Note not saved", description: "Your text is still here. Please try again.", variant: "destructive" });
    } finally { setSaving(false); }
  };

  const handleCancel = () => {
    setNewNote("");
    onOpenChange(false);
  };

  // Parse notes into structured format
  const parsedNotes = parseBillNotes(initialValue);
  const mentionHistory = useBillMentionHistory(billId, open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-yellow-600" />
            Bill Notes
          </DialogTitle>
          <div className="text-sm text-muted-foreground mt-1">
            {billInfo.vendor} - ${billInfo.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </DialogHeader>
        
        <div className="space-y-4 overflow-y-auto flex-1 min-h-0 pr-1">
          {/* New note input */}
          <div>
            <label className="text-sm font-medium mb-2 block">Add a note</label>
            <BillMentionTextarea
              billId={billId}
              projectId={projectId}
              aria-label="Add a note"
              placeholder="Type your note here..."
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="min-h-[80px] resize-none border border-foreground focus-visible:border-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </div>

          {/* Existing notes (structured display) */}
          {parsedNotes.length > 0 && (
            <div>
              <label className="text-sm font-medium mb-2 block text-muted-foreground">Note history</label>
              <div className="h-[240px] scrollbar-always-visible pr-1">
                <div className="space-y-2">
                  {parsedNotes.map((note, index) => {
                    const displayUser =
                      note.userName || (note.isLegacy ? legacyUserName : "") || "Unknown User";
                    const displayDate =
                      note.date || (note.isLegacy ? legacyDate : "");
                    return (
                      <div
                        key={index}
                        className="bg-muted/50 rounded-md p-3 text-sm border border-border/50"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <User className="h-3 w-3" />
                            <span className="font-medium">
                              {displayUser}
                            </span>
                            <NoteMentionStatus content={note.content} mentions={mentionHistory.mentions} retry={mentionHistory.retry} />
                          </div>
                          {displayDate ? (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Calendar className="h-3 w-3" />
                              <span>{displayDate}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">
                              (no date)
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap">{note.content}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleCancel} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !newNote.trim()}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
