import * as React from "react";
import { format, parse, isValid } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/hooks/use-toast";
import { parseCompleteFilterDate } from "@/lib/accountDateFilter";

interface DateInputPickerProps {
  date: Date | undefined;
  onDateChange: (date: Date) => void;
  disabled?: boolean;
  className?: string;
  hideCalendarButton?: boolean;
  liveFilter?: boolean;
  label?: string;
}

export function DateInputPicker({ 
  date, 
  onDateChange, 
  disabled = false,
  className,
  hideCalendarButton = false,
  liveFilter = false,
  label,
}: DateInputPickerProps) {
  const [inputValue, setInputValue] = React.useState("");
  const [isOpen, setIsOpen] = React.useState(false);

  // Sync input value with date prop
  React.useEffect(() => {
    if (date) {
      setInputValue(format(date, "MM/dd/yyyy"));
    } else {
      setInputValue("");
    }
  }, [date]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInputValue(value);
    if (liveFilter) {
      if (!value.trim()) onDateChange(undefined);
      else {
        const parsed = parseCompleteFilterDate(value);
        if (parsed) onDateChange(parsed);
      }
    }
  };

  const handleInputBlur = () => {
    if (!inputValue.trim()) return;

    // Try to parse various date formats
    const formats = ["MM/dd/yyyy", "M/d/yyyy", "MM-dd-yyyy", "M-d-yyyy"];
    let parsedDate: Date | null = null;
    if (liveFilter) parsedDate = parseCompleteFilterDate(inputValue) ?? null;

    for (const formatStr of formats) {
      if (liveFilter) break;
      try {
        const parsed = parse(inputValue, formatStr, new Date());
        if (isValid(parsed)) {
          parsedDate = parsed;
          break;
        }
      } catch {
        continue;
      }
    }

    if (parsedDate && isValid(parsedDate)) {
      onDateChange(parsedDate);
      setInputValue(format(parsedDate, "MM/dd/yyyy"));
    } else {
      toast({
        title: "Invalid Date",
        description: "Please enter a valid date (MM/DD/YYYY)",
        variant: "destructive",
      });
      // Reset to current date or empty
      if (date) {
        setInputValue(format(date, "MM/dd/yyyy"));
      } else {
        setInputValue("");
      }
    }
  };

  const handleCalendarSelect = (selectedDate: Date | undefined) => {
    if (selectedDate) {
      onDateChange(selectedDate);
      setInputValue(format(selectedDate, "MM/dd/yyyy"));
      setIsOpen(false);
    }
  };

  const inputEl = (
    <Input
      type="text"
      value={inputValue}
      onChange={handleInputChange}
      onBlur={handleInputBlur}
      onKeyDown={(event) => {
        if (liveFilter && event.key === "Enter") {
          event.preventDefault();
          handleInputBlur();
        }
      }}
      aria-label={label}
      onClick={() => hideCalendarButton && !disabled && setIsOpen(true)}
      onFocus={() => hideCalendarButton && !disabled && setIsOpen(true)}
      placeholder="MM/DD/YYYY"
      disabled={disabled}
      className="h-9 w-32"
    />
  );

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        {hideCalendarButton ? (
          <PopoverTrigger asChild>{inputEl}</PopoverTrigger>
        ) : (
          <>
            {inputEl}
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-9 w-9 p-0"
                disabled={disabled}
                aria-label={label ? `Choose ${label.toLowerCase()}` : undefined}
              >
                <CalendarIcon className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
          </>
        )}
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            onSelect={handleCalendarSelect}
            initialFocus
            className="pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
