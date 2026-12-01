import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface Props {
  value: string;
  onSearchChange: (value: string) => void;
  delayMs?: number;
}

/** Search box that keeps its own text so fast typing never drops letters; reports changes after a short pause. */
export function BillsSearchInput({ value, onSearchChange, delayMs = 200 }: Props) {
  const [text, setText] = useState(value);
  const cbRef = useRef(onSearchChange);
  cbRef.current = onSearchChange;

  useEffect(() => { setText((t) => (t === value ? t : value)); }, [value]);

  useEffect(() => {
    if (text === value) return;
    const id = setTimeout(() => cbRef.current(text), delayMs);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, delayMs]);

  return (
    <div className="relative w-64">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
      <Input placeholder="Search bills..." value={text} onChange={(e) => setText(e.target.value)} className="pl-9 h-9" />
    </div>
  );
}
