import { ReactNode } from "react";
import { format } from "date-fns";
import { CalendarIcon, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ReportHeaderControlsProps {
  asOfDate: Date;
  onAsOfDateChange: (date: Date) => void;
  onExportPdf: () => void;
  isExportingPdf: boolean;
  exportDisabled: boolean;
  /** Report-specific controls. Kept on the left so date and export never move between reports. */
  children?: ReactNode;
}

export function ReportHeaderControls({
  asOfDate,
  onAsOfDateChange,
  onExportPdf,
  isExportingPdf,
  exportDisabled,
  children,
}: ReportHeaderControlsProps) {
  return (
    <div className="flex items-center gap-2">
      {children}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-auto justify-start text-left font-normal">
            <CalendarIcon className="mr-2 h-4 w-4" />
            As of {format(asOfDate, "PPP")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            selected={asOfDate}
            defaultMonth={asOfDate}
            onSelect={(date) => date && onAsOfDateChange(date)}
            initialFocus
            className="pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
      <Button onClick={onExportPdf} variant="outline" size="sm" disabled={isExportingPdf || exportDisabled}>
        <FileDown className="h-4 w-4 mr-2" />
        {isExportingPdf ? "Exporting..." : "Export PDF"}
      </Button>
    </div>
  );
}
