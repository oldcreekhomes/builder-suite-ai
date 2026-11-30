import React from "react";
import { Input } from "@/components/ui/input";

export const fmtMoney = (n: number) =>
  (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Shows the cost with commas when not editing; plain digits while typing.
export const CostInput = ({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) => {
  const [focused, setFocused] = React.useState(false);
  const display = focused || value === '' ? value : fmtMoney(parseFloat(value));
  return (
    <Input
      type="text"
      inputMode="decimal"
      value={display}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const n = parseFloat(value);
        onChange(isNaN(n) ? '' : (Math.round(n * 100) / 100).toFixed(2));
      }}
      onChange={(e) => onChange(e.target.value.replace(/[^0-9.\-]/g, ''))}
      placeholder="0.00"
      className={className}
    />
  );
};
