import { useState, useEffect } from "react";
import { format } from "date-fns";
import { formatDateSafe } from "@/utils/dateOnly";
import { CalendarIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useProjectPaymentAccounts } from "@/hooks/useProjectPaymentAccounts";
import { useProjectDefaultBankAccountId } from "@/hooks/useProjectDefaultBankAccountId";
import { getParentAccountIds, isAccountSelectable } from "@/lib/accountSelectable";

interface BillForPayment {
  id: string;
  vendor_id: string;
  bill_date: string;
  due_date?: string | null;
  total_amount: number;
  amount_paid?: number;
  reference_number?: string | null;
  terms?: string | null;
  project_id?: string | null;
  companies?: {
    company_name: string;
  };
  projects?: {
    address: string;
  };
}

interface PayBillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bills: BillForPayment | BillForPayment[] | null;
  onConfirm: (billIds: string[], paymentAccountId: string, paymentDate: string, memo?: string, paymentAmount?: number, checkNumber?: string) => void;
  isLoading?: boolean;
}

export function PayBillDialog({
  open,
  onOpenChange,
  bills,
  onConfirm,
  isLoading = false
}: PayBillDialogProps) {
  const billsArray = Array.isArray(bills) ? bills : bills ? [bills] : [];
  const isMultiple = billsArray.length > 1;
  // Resolve default bank: use per-project override only when all bills share the same project.
  const uniqueProjectIds = Array.from(new Set(billsArray.map(b => b.project_id).filter(Boolean))) as string[];
  const resolvedProjectId = uniqueProjectIds.length === 1 ? uniqueProjectIds[0] : undefined;
  const defaultBankAccountId = useProjectDefaultBankAccountId(resolvedProjectId);
  const [paymentAccountId, setPaymentAccountId] = useState<string>("");
  const [paymentDate, setPaymentDate] = useState<Date>(new Date());
  const [memo, setMemo] = useState<string>("");
  const [checkNumber, setCheckNumber] = useState<string>("");
  
  // For single bill, calculate remaining balance and allow partial payment
  const singleBill = !isMultiple ? billsArray[0] : null;
  const remainingBalance = singleBill 
    ? Math.round(
        (singleBill.total_amount < 0
          ? singleBill.total_amount + (singleBill.amount_paid || 0)
          : singleBill.total_amount - (singleBill.amount_paid || 0)
        ) * 100
      ) / 100
    : 0;
  const [paymentAmount, setPaymentAmount] = useState<string>("");
  const [paymentAmountError, setPaymentAmountError] = useState<string>("");

  // Payment methods scoped to the project: excluded accounts removed, project
  // account-name overrides applied.
  const { paymentAccounts: allPaymentMethods } = useProjectPaymentAccounts(resolvedProjectId);


  const handleConfirm = () => {
    if (billsArray.length === 0 || !paymentAccountId) return;
    
    // Validate payment amount for single bill
    if (!isMultiple) {
      const amount = parseFloat(paymentAmount);
      if (isNaN(amount) || amount <= 0) {
        setPaymentAmountError("Payment amount must be greater than $0");
        return;
      }
      const amountCents = Math.round(amount * 100);
      const balanceCents = Math.round(remainingBalance * 100);
      if (amountCents > balanceCents) {
        setPaymentAmountError(`Payment amount cannot exceed remaining balance of ${formatCurrency(remainingBalance)}`);
        return;
      }
    }
    
    const billIds = billsArray.map(b => b.id);
    const amount = !isMultiple ? parseFloat(paymentAmount) : undefined;
    onConfirm(billIds, paymentAccountId, format(paymentDate, 'yyyy-MM-dd'), memo || undefined, amount, checkNumber || undefined);
  };

  // Auto-fill default bank when the dialog opens (covers external open prop changes
  // and async-loaded accounts list). If the stored default isn't available for
  // this project (excluded from its Chart of Accounts), fall back to the first
  // allowed bank account instead of preselecting a hidden account.
  useEffect(() => {
    if (!open || paymentAccountId || allPaymentMethods.length === 0) return;
    const allowedIds = new Set(allPaymentMethods.map((a) => a.id));
    if (defaultBankAccountId && allowedIds.has(defaultBankAccountId)) {
      setPaymentAccountId(defaultBankAccountId);
      return;
    }
    const firstBank = allPaymentMethods.find((a) => a.category === 'Cash/Bank');
    if (firstBank) setPaymentAccountId(firstBank.id);
  }, [open, defaultBankAccountId, paymentAccountId, allPaymentMethods]);

  // Auto-fill payment amount with remaining balance when dialog opens for a single bill.
  useEffect(() => {
    if (open && !isMultiple && singleBill) {
      setPaymentAmount(remainingBalance.toFixed(2));
      setPaymentAmountError("");
    }
  }, [open, isMultiple, singleBill?.id, remainingBalance]);

  const resetForm = () => {
    setPaymentAccountId("");
    setPaymentDate(new Date());
    setMemo("");
    setCheckNumber("");
    setPaymentAmount("");
    setPaymentAmountError("");
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      resetForm();
    } else {
      // When dialog opens, set default payment amount to remaining balance for single bill
      if (!isMultiple && singleBill) {
        const remaining = Math.round((singleBill.total_amount - (singleBill.amount_paid || 0)) * 100) / 100;
        setPaymentAmount(remaining.toFixed(2));
      }
      // Default payment method is preselected by the effect above, which also
      // guards against defaults excluded from this project.
    }
    onOpenChange(newOpen);
  };

  if (billsArray.length === 0) return null;
  
  const handlePaymentAmountChange = (value: string) => {
    setPaymentAmount(value);
    setPaymentAmountError("");
  };
  
  const parsedPaymentAmount = parseFloat(paymentAmount);
  const newRemainingBalance = !isNaN(parsedPaymentAmount) 
    ? Math.round((remainingBalance - parsedPaymentAmount) * 100) / 100 
    : remainingBalance;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  // Calculate credit/bill breakdown for multiple bills
  const getOpenBalance = (b: BillForPayment) =>
    b.total_amount < 0
      ? b.total_amount + (b.amount_paid || 0)
      : b.total_amount - (b.amount_paid || 0);

  const regularBillsTotal = billsArray
    .filter(b => getOpenBalance(b) > 0)
    .reduce((sum, b) => sum + Math.round(getOpenBalance(b) * 100) / 100, 0);
  
  const creditsTotal = billsArray
    .filter(b => getOpenBalance(b) < 0)
    .reduce((sum, b) => sum + Math.round(Math.abs(getOpenBalance(b)) * 100) / 100, 0);
  
  const netPayment = regularBillsTotal - creditsTotal;
  const hasCredits = creditsTotal > 0;
  const creditExceedsBills = creditsTotal > regularBillsTotal;
  const remainingCreditAfter = creditExceedsBills ? creditsTotal - regularBillsTotal : 0;

  const totalAmount = billsArray.reduce((sum, bill) => sum + Math.round(getOpenBalance(bill) * 100) / 100, 0);
  const vendorName = billsArray[0]?.companies?.company_name || 'Unknown Vendor';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isMultiple ? `Pay ${billsArray.length} Bills` : 'Pay Bill'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Bill Summary */}
          <div className="border bg-muted/50 p-4 rounded-lg space-y-2">
            <div className="flex justify-between">
              <span>Vendor:</span>
              <span>{vendorName}</span>
            </div>
            <div className="space-y-1">
              {billsArray.map((bill) => {
                const openBalance = getOpenBalance(bill);
                const isCredit = openBalance < 0;
                return (
                  <div key={bill.id} className="space-y-1 text-sm">
                    <div className="flex justify-between gap-4">
                      <span>
                        Invoice #: {bill.reference_number || 'No ref'}
                        {isCredit && <span className="ml-1 text-green-600">(Credit)</span>}
                      </span>
                      {!(bill.amount_paid > 0) && (
                        <span className={isCredit ? 'text-green-600' : ''}>
                          {formatCurrency(openBalance)}
                        </span>
                      )}
                    </div>
                    {bill.amount_paid > 0 && (
                      <div className="space-y-1 pl-3">
                        <div className="flex justify-between gap-4 text-muted-foreground">
                          <span>{bill.total_amount < 0 ? 'Original Credit:' : 'Original Bill:'}</span>
                          <span>{formatCurrency(bill.total_amount)}</span>
                        </div>
                        <div className="flex justify-between gap-4 text-muted-foreground">
                          <span>{bill.total_amount < 0 ? 'Previously Applied:' : 'Previously Paid:'}</span>
                          <span>{formatCurrency(bill.total_amount < 0 ? bill.amount_paid : -bill.amount_paid)}</span>
                        </div>
                        <div className="flex justify-between gap-4 font-medium">
                          <span>{bill.total_amount < 0 ? 'Remaining Credit:' : 'Remaining Balance:'}</span>
                          <span className={isCredit ? 'text-green-600' : ''}>
                            {formatCurrency(openBalance)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between font-semibold pt-2 border-t">
              <span>Total:</span>
              <span>{formatCurrency(totalAmount)}</span>
            </div>
          </div>

          {/* Payment Amount (single bill only) */}
          {!isMultiple && (
            <div className="space-y-2">
              <Label htmlFor="payment-amount">Payment Amount *</Label>
              <Input
                id="payment-amount"
                type="number"
                step="0.01"
                min="0.01"
                max={remainingBalance}
                value={paymentAmount}
                onChange={(e) => handlePaymentAmountChange(e.target.value)}
                placeholder="0.00"
                className={paymentAmountError ? "border-destructive" : ""}
              />
              {paymentAmountError && (
                <p className="text-sm text-destructive">{paymentAmountError}</p>
              )}
              {!paymentAmountError && !isNaN(parsedPaymentAmount) && parsedPaymentAmount > 0 && (
              <div className={`text-sm ${newRemainingBalance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  After payment: <span className="font-medium">{formatCurrency(newRemainingBalance)}</span> remaining
                </div>
              )}
            </div>
          )}

          {/* Payment Method and Date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="payment-method">Payment Method *</Label>
              <Select value={paymentAccountId} onValueChange={setPaymentAccountId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select payment method" />
                </SelectTrigger>
                <SelectContent>
                  {allPaymentMethods.length === 0 ? (
                    <SelectItem value="no-payment-accounts" disabled>
                      No payment accounts available
                    </SelectItem>
                  ) : (
                    (() => {
                      const parentIds = getParentAccountIds(allPaymentMethods);
                      return allPaymentMethods.map((account) => {
                        const isParent = !isAccountSelectable(account, parentIds);
                        return (
                          <SelectItem key={account.id} value={account.id} disabled={isParent}>
                            {account.category === 'Credit Card' ? '💳' : '🏦'} {account.code} - {account.name}
                            {isParent && ' (has sub-accounts)'}
                          </SelectItem>
                        );
                      });
                    })()
                  )}
                </SelectContent>
              </Select>
              {allPaymentMethods.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No payment accounts found. Please create Cash/Bank or Credit Card accounts first.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="payment-date">Payment Date *</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !paymentDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {paymentDate ? format(paymentDate, "PPP") : <span>Pick a date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={paymentDate}
                    onSelect={(date) => date && setPaymentDate(date)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Check Number (for multiple bills) */}
          {isMultiple && (
            <div className="space-y-2">
              <Label htmlFor="check-number">Check Number</Label>
              <Input
                id="check-number"
                placeholder="Enter check number (optional)"
                value={checkNumber}
                onChange={(e) => setCheckNumber(e.target.value)}
              />
            </div>
          )}

          {/* Payment Memo */}
          <div className="space-y-2">
            <Label htmlFor="memo">Payment Memo</Label>
            <Textarea
              id="memo"
              placeholder="Optional payment reference or memo"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={2}
            />
          </div>

        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isLoading}>
            Cancel
          </Button>
          <Button 
            onClick={handleConfirm} 
            disabled={!paymentAccountId || isLoading || (!isMultiple && (!paymentAmount || parseFloat(paymentAmount) <= 0))}
          >
            {isLoading ? "Processing..." : "Record Payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}