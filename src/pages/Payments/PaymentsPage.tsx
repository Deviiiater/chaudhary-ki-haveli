import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Plus, RotateCcw, Search, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { paymentReversalSchema, paymentSchema, refundSchema, type PaymentInput, type RefundInput } from '@/schemas/validation';
import { createRefund, recordPayment, reversePayment } from '@/services/dataService';
import type { PaymentMethod, PaymentRecord } from '@/types/domain';
import { downloadPaymentReceiptPDF } from '@/utils/exportUtils';
import { formatDate, formatINR, PAYMENT_METHOD_LABELS, todayISO } from '@/utils/formatters';
import { canPerform } from '@/utils/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

export function PaymentsPage() {
  const { user, isDemoMode } = useAuth();
  const { bookings, payments, refunds, receipts, accounts, venueSettings, refresh } = useAppData();
  const [tab, setTab] = useState<'payments' | 'refunds'>('payments');
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [payOpen, setPayOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [revTarget, setRevTarget] = useState<PaymentRecord | null>(null);

  const payForm = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      booking_id: bookings[0]?.id || '',
      payment_date: todayISO(),
      amount: 0,
      payment_method: 'upi' as PaymentMethod,
      account_id: accounts[0]?.id || '',
      transaction_reference: '',
      notes: '',
    },
  });

  const refundForm = useForm({
    resolver: zodResolver(refundSchema),
    defaultValues: {
      booking_id: bookings[0]?.id || '',
      refund_date: todayISO(),
      amount: 0,
      refund_method: 'bank_transfer' as PaymentMethod,
      account_id: accounts[0]?.id || '',
      reason: '',
      reference_number: '',
    },
  });

  const revForm = useForm({
    resolver: zodResolver(paymentReversalSchema),
    defaultValues: { reason: '' },
  });

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false;
      if (!q) return true;
      return (
        p.receipt_number.toLowerCase().includes(q) ||
        (p.booking_number || '').toLowerCase().includes(q) ||
        (p.customer_name || '').toLowerCase().includes(q) ||
        p.transaction_reference.toLowerCase().includes(q)
      );
    });
  }, [payments, search, methodFilter]);

  const filteredRefunds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return refunds.filter((r) => {
      if (!q) return true;
      return (
        r.refund_number.toLowerCase().includes(q) ||
        (r.booking_number || '').toLowerCase().includes(q) ||
        (r.customer_name || '').toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
      );
    });
  }, [refunds, search]);

  const reversedIds = useMemo(
    () =>
      new Set(
        payments.filter((p) => p.is_reversal && p.reversed_payment_id).map((p) => p.reversed_payment_id!)
      ),
    [payments]
  );

  const handleCreatePayment = async (vals: PaymentInput) => {
    if (!user) return;
    try {
      const res = await recordPayment(isDemoMode, user, {
        ...vals,
        idempotency_key: crypto.randomUUID(),
      });
      await refresh();
      toast.success(`Payment ${res.receipt_number} recorded`);
      setPayOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record payment');
    }
  };

  const handleCreateRefund = async (vals: RefundInput) => {
    if (!user) return;
    try {
      await createRefund(isDemoMode, user, {
        ...vals,
        idempotency_key: crypto.randomUUID(),
      });
      await refresh();
      toast.success('Refund recorded');
      setRefundOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to issue refund');
    }
  };

  const handleReverse = async (vals: { reason: string }) => {
    if (!user || !revTarget) return;
    try {
      const res = await reversePayment(isDemoMode, user, revTarget.id, vals.reason);
      await refresh();
      toast.success(`Reversal ${res.reversal_number} posted`);
      setRevTarget(null);
      revForm.reset();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reversal failed');
    }
  };

  const handleDownloadReceipt = (p: PaymentRecord) => {
    const rec = receipts.find((r) => r.payment_id === p.id);
    if (rec) {
      downloadPaymentReceiptPDF(rec, venueSettings);
      return;
    }
    const bk = bookings.find((b) => b.id === p.booking_id);
    downloadPaymentReceiptPDF(
      {
        id: p.id,
        receipt_number: p.receipt_number,
        payment_id: p.id,
        booking_id: p.booking_id,
        receipt_date: p.payment_date,
        created_at: p.created_at,
        snapshot_json: {
          receipt_number: p.receipt_number,
          receipt_date: p.payment_date,
          venue_name: venueSettings.venue_name,
          venue_address: `${venueSettings.address}, ${venueSettings.city}`,
          venue_phone: venueSettings.phone,
          booking_number: p.booking_number || '',
          event_name: bk?.event_name || '',
          event_date: bk?.event_date || p.payment_date,
          customer_name: p.customer_name || '',
          customer_mobile: bk?.customer?.mobile || '',
          total_payable: bk?.total_payable || p.amount,
          previous_received: 0,
          current_payment: p.amount,
          remaining_balance: bk?.financials.remaining_balance ?? 0,
          payment_method: p.payment_method,
          transaction_reference: p.transaction_reference,
        },
      },
      venueSettings
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Payments & Refunds</h1>
          <p className="text-sm text-muted-foreground">
            Track installment receipts, reversals, and customer refunds
          </p>
        </div>

        <div className="flex gap-2">
          {canPerform(user?.role, 'record_payment') && (
            <Button
              onClick={() => {
                payForm.reset({
                  booking_id: bookings[0]?.id || '',
                  payment_date: todayISO(),
                  amount: 0,
                  payment_method: 'upi',
                  account_id: accounts[0]?.id || '',
                  transaction_reference: '',
                  notes: '',
                });
                setPayOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Record Payment
            </Button>
          )}
          {canPerform(user?.role, 'create_refund') && (
            <Button
              variant="outline"
              onClick={() => {
                refundForm.reset({
                  booking_id: bookings[0]?.id || '',
                  refund_date: todayISO(),
                  amount: 0,
                  refund_method: 'bank_transfer',
                  account_id: accounts[0]?.id || '',
                  reason: '',
                  reference_number: '',
                });
                setRefundOpen(true);
              }}
            >
              <Undo2 className="h-4 w-4" /> Issue Refund
            </Button>
          )}
        </div>
      </div>

      <div className="inline-flex rounded-lg border bg-card p-1">
        <button
          onClick={() => setTab('payments')}
          className={`rounded-md px-4 py-1.5 text-sm font-medium ${
            tab === 'payments' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
          }`}
        >
          Payments ({payments.length})
        </button>
        {canPerform(user?.role, 'view_expenses') && (
          <button
            onClick={() => setTab('refunds')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${
              tab === 'refunds' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            }`}
          >
            Refunds ({refunds.length})
          </button>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search receipt #, booking ID, customer, reference..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {tab === 'payments' && (
            <Select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="w-44"
            >
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="cheque">Cheque</option>
              <option value="other">Other</option>
            </Select>
          )}
        </CardHeader>

        <CardContent>
          {tab === 'payments' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-3 pr-4">Receipt #</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Booking & Customer</th>
                    <th className="py-3 pr-4">Method & Account</th>
                    <th className="py-3 pr-4">Reference</th>
                    <th className="py-3 pr-4 text-right">Amount</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-4 font-semibold">{p.receipt_number}</td>
                      <td className="py-3 pr-4">{formatDate(p.payment_date)}</td>
                      <td className="py-3 pr-4">
                        <Link to={`/bookings/${p.booking_id}`} className="font-medium text-primary hover:underline">
                          {p.booking_number}
                        </Link>
                        <p className="text-xs text-muted-foreground">{p.customer_name}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <p>{PAYMENT_METHOD_LABELS[p.payment_method]}</p>
                        <p className="text-xs text-muted-foreground">{p.account_name}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {p.transaction_reference || '—'}
                        {p.is_reversal && <p className="text-destructive">Reversal: {p.reversal_reason}</p>}
                      </td>
                      <td
                        className={`py-3 pr-4 text-right tabular-nums font-bold ${
                          p.is_reversal ? 'text-destructive' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1">
                          {!p.is_reversal && (
                            <Button variant="outline" size="sm" onClick={() => handleDownloadReceipt(p)}>
                              <Download className="h-3.5 w-3.5" /> PDF
                            </Button>
                          )}
                          {!p.is_reversal &&
                            !reversedIds.has(p.id) &&
                            canPerform(user?.role, 'reverse_payment') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setRevTarget(p)}
                                title="Reverse Payment"
                              >
                                <RotateCcw className="h-3.5 w-3.5 text-destructive" />
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-3 pr-4">Refund #</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Booking & Customer</th>
                    <th className="py-3 pr-4">Source Account</th>
                    <th className="py-3 pr-4">Reason</th>
                    <th className="py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRefunds.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-4 font-semibold">{r.refund_number}</td>
                      <td className="py-3 pr-4">{formatDate(r.refund_date)}</td>
                      <td className="py-3 pr-4">
                        <Link to={`/bookings/${r.booking_id}`} className="text-primary hover:underline">
                          {r.booking_number}
                        </Link>
                        <p className="text-xs text-muted-foreground">{r.customer_name}</p>
                      </td>
                      <td className="py-3 pr-4">
                        {PAYMENT_METHOD_LABELS[r.refund_method]} • {r.account_name}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">{r.reason}</td>
                      <td className="py-3 text-right tabular-nums font-bold text-rose-700">
                        -{formatINR(r.amount)}
                      </td>
                    </tr>
                  ))}
                  {filteredRefunds.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-muted-foreground">
                        No refunds recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment Modal */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Booking Payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={payForm.handleSubmit(handleCreatePayment)} className="space-y-3">
            <div>
              <Label>Booking *</Label>
              <Select {...payForm.register('booking_id')}>
                {bookings
                  .filter((b) => b.status !== 'cancelled')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_number} — {b.customer?.full_name} (Bal: {formatINR(b.financials.remaining_balance)})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Payment Date *</Label>
                <Input type="date" {...payForm.register('payment_date')} />
              </div>
              <div>
                <Label>Amount (₹) *</Label>
                <Input type="number" step="0.01" {...payForm.register('amount')} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Method *</Label>
                <Select {...payForm.register('payment_method')}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </Select>
              </div>
              <div>
                <Label>Receiving Account *</Label>
                <Select {...payForm.register('account_id')}>
                  {accounts
                    .filter((a) => a.is_active)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.account_name}
                      </option>
                    ))}
                </Select>
              </div>
            </div>
            <div>
              <Label>Transaction Reference</Label>
              <Input {...payForm.register('transaction_reference')} />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea {...payForm.register('notes')} rows={2} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Payment & Generate Receipt</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Refund Modal */}
      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue Customer Refund</DialogTitle>
          </DialogHeader>
          <form onSubmit={refundForm.handleSubmit(handleCreateRefund)} className="space-y-3">
            <div>
              <Label>Booking *</Label>
              <Select {...refundForm.register('booking_id')}>
                {bookings
                  .filter((b) => b.financials.net_received > 0)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_number} — {b.customer?.full_name} (Collected: {formatINR(b.financials.net_received)})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Refund Date *</Label>
                <Input type="date" {...refundForm.register('refund_date')} />
              </div>
              <div>
                <Label>Amount (₹) *</Label>
                <Input type="number" step="0.01" {...refundForm.register('amount')} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Method *</Label>
                <Select {...refundForm.register('refund_method')}>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                </Select>
              </div>
              <div>
                <Label>Source Account *</Label>
                <Select {...refundForm.register('account_id')}>
                  {accounts
                    .filter((a) => a.is_active)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.account_name}
                      </option>
                    ))}
                </Select>
              </div>
            </div>
            <div>
              <Label>Reason *</Label>
              <Input {...refundForm.register('reason')} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRefundOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Authorize Refund
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reversal Modal */}
      <Dialog open={Boolean(revTarget)} onOpenChange={(o) => !o && setRevTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse Payment {revTarget?.receipt_number}</DialogTitle>
            <DialogDescription>
              Reversals preserve the original entry and post a negative correction entry.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={revForm.handleSubmit(handleReverse)} className="space-y-3">
            <div>
              <Label>Reason *</Label>
              <Textarea {...revForm.register('reason')} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRevTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Confirm Reversal
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
