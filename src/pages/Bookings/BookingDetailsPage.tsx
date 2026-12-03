import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Download,
  Edit,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Undo2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { paymentReversalSchema, paymentSchema, refundSchema, type PaymentInput, type RefundInput } from '@/schemas/validation';
import {
  createRefund,
  fetchBookingDetailsExtra,
  getDocumentSignedUrl,
  recordPayment,
  reversePayment,
  uploadBookingDocument,
} from '@/services/dataService';
import type {
  BookingDocument,
  BookingStatusHistory,
  DocumentType,
  PaymentMethod,
  PaymentRecord,
} from '@/types/domain';
import {
  downloadBookingSummaryPDF,
  downloadPaymentReceiptPDF,
} from '@/utils/exportUtils';
import {
  formatDate,
  formatDateTime,
  formatINR,
  formatTime12,
  PAYMENT_METHOD_LABELS,
  todayISO,
} from '@/utils/formatters';
import { canPerform } from '@/utils/permissions';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

export function BookingDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isDemoMode } = useAuth();
  const {
    bookings,
    payments,
    refunds,
    receipts,
    accounts,
    auditLogs,
    venueSettings,
    refresh,
  } = useAppData();

  const booking = useMemo(() => bookings.find((b) => b.id === id) ?? null, [bookings, id]);
  const bookingPayments = useMemo(
    () => payments.filter((p) => p.booking_id === id),
    [payments, id]
  );
  const bookingRefunds = useMemo(
    () => refunds.filter((r) => r.booking_id === id),
    [refunds, id]
  );
  const bookingAudit = useMemo(
    () => auditLogs.filter((a) => a.entity_id === id || bookingPayments.some((p) => p.id === a.entity_id)),
    [auditLogs, id, bookingPayments]
  );

  const [history, setHistory] = useState<BookingStatusHistory[]>([]);
  const [documents, setDocuments] = useState<BookingDocument[]>([]);
  const [payOpen, setPayOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [revTarget, setRevTarget] = useState<PaymentRecord | null>(null);
  const [docType, setDocType] = useState<DocumentType>('agreement');
  const [docNotes, setDocNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadExtra = useCallback(async () => {
    if (!id) return;
    const res = await fetchBookingDetailsExtra(isDemoMode, id);
    setHistory(res.history);
    setDocuments(res.documents);
  }, [id, isDemoMode]);

  useEffect(() => {
    void loadExtra();
  }, [loadExtra]);

  const payForm = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      booking_id: id || '',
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
      booking_id: id || '',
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

  if (!booking) {
    return (
      <div className="py-12 text-center">
        <p className="text-lg font-semibold">Booking not found</p>
        <Link to="/bookings" className="mt-2 inline-block text-sm text-primary hover:underline">
          Back to Bookings
        </Link>
      </div>
    );
  }

  const handleRecordPayment = async (vals: PaymentInput) => {
    if (!user) return;
    try {
      const res = await recordPayment(isDemoMode, user, {
        ...vals,
        booking_id: booking.id,
        idempotency_key: crypto.randomUUID(),
      });
      await refresh();
      toast.success(`Payment ${res.receipt_number} recorded`);
      setPayOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed');
    }
  };

  const handleReversePayment = async (vals: { reason: string }) => {
    if (!user || !revTarget) return;
    try {
      const res = await reversePayment(isDemoMode, user, revTarget.id, vals.reason);
      await refresh();
      toast.success(`Reversal ${res.reversal_number} recorded`);
      setRevTarget(null);
      revForm.reset();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reversal failed');
    }
  };

  const handleRefund = async (vals: RefundInput) => {
    if (!user) return;
    try {
      await createRefund(isDemoMode, user, {
        ...vals,
        booking_id: booking.id,
        idempotency_key: crypto.randomUUID(),
      });
      await refresh();
      toast.success('Refund recorded');
      setRefundOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Refund failed');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      await uploadBookingDocument(isDemoMode, user, booking.id, file, docType, docNotes);
      await loadExtra();
      setDocNotes('');
      toast.success(`Document "${file.name}" attached`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenDocument = async (doc: BookingDocument) => {
    if (isDemoMode) {
      toast.info(`Demo attachment: ${doc.file_name} (${Math.round(doc.file_size / 1024)} KB)`);
      return;
    }
    try {
      const url = await getDocumentSignedUrl(isDemoMode, doc.file_path);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not access document');
    }
  };

  const handleDownloadReceipt = (payment: PaymentRecord) => {
    const found = receipts.find((r) => r.payment_id === payment.id);
    if (found) {
      downloadPaymentReceiptPDF(found, venueSettings);
      return;
    }
    // Synthesize snapshot from live booking if needed
    downloadPaymentReceiptPDF(
      {
        id: payment.id,
        receipt_number: payment.receipt_number,
        payment_id: payment.id,
        booking_id: booking.id,
        receipt_date: payment.payment_date,
        created_at: payment.created_at,
        snapshot_json: {
          receipt_number: payment.receipt_number,
          receipt_date: payment.payment_date,
          venue_name: venueSettings.venue_name,
          venue_address: `${venueSettings.address}, ${venueSettings.city}`,
          venue_phone: venueSettings.phone,
          booking_number: booking.booking_number,
          event_name: booking.event_name,
          event_date: booking.event_date,
          customer_name: booking.customer?.full_name || '',
          customer_mobile: booking.customer?.mobile || '',
          total_payable: booking.total_payable,
          previous_received: Math.max(0, booking.financials.total_received - payment.amount),
          current_payment: payment.amount,
          remaining_balance: booking.financials.remaining_balance,
          payment_method: payment.payment_method,
          transaction_reference: payment.transaction_reference,
        },
      },
      venueSettings
    );
  };

  const reversedIds = new Set(
    bookingPayments.filter((p) => p.is_reversal && p.reversed_payment_id).map((p) => p.reversed_payment_id!)
  );

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate('/bookings')}>
            <ArrowLeft className="h-4 w-4" /> Bookings
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold">{booking.booking_number}</h1>
              <BookingStatusBadge status={booking.status} />
              <PaymentStatusBadge status={booking.financials.payment_status} />
            </div>
            <p className="text-sm text-muted-foreground">{booking.event_name}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadBookingSummaryPDF(booking, bookingPayments, venueSettings)}
          >
            <Download className="h-4 w-4" /> Summary PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          {canPerform(user?.role, 'edit_booking') && (
            <Link to={`/bookings/${booking.id}/edit`}>
              <Button variant="outline" size="sm">
                <Edit className="h-4 w-4" /> Edit
              </Button>
            </Link>
          )}
          {canPerform(user?.role, 'record_payment') && (
            <Button
              size="sm"
              onClick={() => {
                payForm.reset({
                  booking_id: booking.id,
                  payment_date: todayISO(),
                  amount: Math.max(0, booking.financials.remaining_balance),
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
          {canPerform(user?.role, 'create_refund') && booking.financials.net_received > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                refundForm.reset({
                  booking_id: booking.id,
                  refund_date: todayISO(),
                  amount: booking.financials.net_received,
                  refund_method: 'bank_transfer',
                  account_id: accounts[0]?.id || '',
                  reason: '',
                  reference_number: '',
                });
                setRefundOpen(true);
              }}
            >
              <Undo2 className="h-4 w-4" /> Refund
            </Button>
          )}
        </div>
      </div>

      {/* Customer, Event & Financial Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Customer Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="text-base font-semibold">{booking.customer?.full_name}</p>
            {booking.customer?.guardian_name && (
              <p className="text-muted-foreground">{booking.customer.guardian_name}</p>
            )}
            <p>Mobile: {booking.customer?.mobile}</p>
            {booking.customer?.alternate_mobile && <p>Alt: {booking.customer.alternate_mobile}</p>}
            {booking.customer?.email && <p>Email: {booking.customer.email}</p>}
            <p className="text-muted-foreground">
              {booking.customer?.address}, {booking.customer?.city} {booking.customer?.pin_code}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Event Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Category:</span> {booking.event_type?.name}
            </p>
            <p>
              <span className="text-muted-foreground">Event Date:</span>{' '}
              <strong>{formatDate(booking.event_date)}</strong>
            </p>
            <p>
              <span className="text-muted-foreground">Time:</span> {formatTime12(booking.start_time)} –{' '}
              {formatTime12(booking.end_time)}
            </p>
            <p>
              <span className="text-muted-foreground">Venue Areas:</span>{' '}
              {booking.venue_areas.map((a) => a.name).join(', ')}
            </p>
            <p>
              <span className="text-muted-foreground">Expected Guests:</span> {booking.expected_guests}
            </p>
            <p>
              <span className="text-muted-foreground">Booked On:</span>{' '}
              {formatDate(booking.registration_date)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-primary/30 bg-secondary/20">
          <CardHeader>
            <CardTitle>Financial Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Booking Amount</span>
              <span className="tabular-nums">{formatINR(booking.booking_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Discount</span>
              <span className="tabular-nums text-emerald-700">-{formatINR(booking.discount_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Additional Charges</span>
              <span className="tabular-nums">+{formatINR(booking.additional_charges)}</span>
            </div>
            <div className="flex justify-between border-t pt-2 font-semibold">
              <span>Total Payable</span>
              <span className="tabular-nums">{formatINR(booking.financials.total_payable)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Total Received</span>
              <span className="tabular-nums font-semibold">
                {formatINR(booking.financials.total_received)}
              </span>
            </div>
            {booking.financials.total_refunded > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>Total Refunded</span>
                <span className="tabular-nums">{formatINR(booking.financials.total_refunded)}</span>
              </div>
            )}
            <div className="flex justify-between border-t pt-2 text-base font-bold">
              <span>Remaining Balance</span>
              <span
                className={`tabular-nums ${
                  booking.financials.remaining_balance > 0 ? 'text-destructive' : 'text-emerald-700'
                }`}
              >
                {formatINR(booking.financials.remaining_balance)}
              </span>
            </div>
            {booking.financials.payment_status === 'overpaid' && (
              <p className="text-xs font-medium text-sky-700">
                Overpaid by {formatINR(Math.abs(booking.financials.remaining_balance))} — consider issuing a refund.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment Installments */}
      <Card>
        <CardHeader>
          <CardTitle>Payment & Installment History ({bookingPayments.length})</CardTitle>
          <CardDescription>
            Transactions are immutable. Corrections are recorded via reversal entries.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Receipt #</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Account</th>
                  <th className="py-2 pr-4">Reference / Notes</th>
                  <th className="py-2 pr-4 text-right">Amount</th>
                  <th className="py-2 text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {bookingPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-semibold">{p.receipt_number}</td>
                    <td className="py-2.5 pr-4">{formatDate(p.payment_date)}</td>
                    <td className="py-2.5 pr-4">{PAYMENT_METHOD_LABELS[p.payment_method]}</td>
                    <td className="py-2.5 pr-4">{p.account_name}</td>
                    <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                      {p.transaction_reference || '—'} {p.notes ? `• ${p.notes}` : ''}
                      {p.is_reversal && ` • Reason: ${p.reversal_reason}`}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right tabular-nums font-bold ${
                        p.is_reversal ? 'text-destructive' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-2.5 text-right no-print">
                      <div className="inline-flex gap-1">
                        {!p.is_reversal && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadReceipt(p)}
                          >
                            <Download className="h-3.5 w-3.5" /> Receipt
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
                {bookingPayments.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-muted-foreground">
                      No payments recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Refunds + Documents + Notes/History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Refund History ({bookingRefunds.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {bookingRefunds.length === 0 ? (
              <p className="text-sm text-muted-foreground">No refunds issued for this booking.</p>
            ) : (
              bookingRefunds.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-semibold">
                      {r.refund_number} • {formatDate(r.refund_date)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {PAYMENT_METHOD_LABELS[r.refund_method]} from {r.account_name} • {r.reason}
                    </p>
                  </div>
                  <span className="tabular-nums font-bold text-rose-700">-{formatINR(r.amount)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="no-print">
          <CardHeader>
            <CardTitle>Booking Documents ({documents.length})</CardTitle>
            <CardDescription>Agreements, payment proofs & ID attachments (Private Storage)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Select
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
                className="w-40"
              >
                <option value="agreement">Agreement</option>
                <option value="payment_proof">Payment Proof</option>
                <option value="id_proof">ID Proof</option>
                <option value="other">Other</option>
              </Select>
              <Input
                placeholder="Notes (optional)"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                className="flex-1 min-w-[140px]"
              />
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Upload'}
                <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
              </label>
            </div>
            <div className="space-y-2">
              {documents.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <div>
                      <p className="font-medium">{doc.file_name}</p>
                      <p className="text-muted-foreground">
                        {doc.document_type.replace('_', ' ')} • {formatDateTime(doc.created_at)}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleOpenDocument(doc)}>
                    Open
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Requirements & Internal Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Requirements</p>
              <p className="mt-1 whitespace-pre-wrap">{booking.additional_requirements || '—'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Internal Notes</p>
              <p className="mt-1 whitespace-pre-wrap">{booking.internal_notes || '—'}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status & Audit History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-60 overflow-y-auto text-xs">
            {history.map((h) => (
              <div key={h.id} className="rounded-md border p-2">
                <span className="font-semibold">
                  {h.old_status ? `${h.old_status} → ${h.new_status}` : `Created as ${h.new_status}`}
                </span>
                <span className="ml-2 text-muted-foreground">{formatDateTime(h.changed_at)}</span>
                {h.reason && <p className="mt-0.5 text-muted-foreground">{h.reason}</p>}
              </div>
            ))}
            {bookingAudit.map((a) => (
              <div key={a.id} className="rounded-md bg-muted/40 p-2">
                <span className="font-semibold">{a.action}</span> by {a.user_email} •{' '}
                {formatDateTime(a.created_at)}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Record Payment Modal */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment — {booking.booking_number}</DialogTitle>
            <DialogDescription>
              Remaining balance: {formatINR(booking.financials.remaining_balance)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={payForm.handleSubmit(handleRecordPayment)} className="space-y-3">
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
                <Label>Payment Method *</Label>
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
              <Label>Transaction Reference (UTR / Cheque No.)</Label>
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
              <Button type="submit">Confirm & Generate Receipt</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reverse Payment Modal */}
      <Dialog open={Boolean(revTarget)} onOpenChange={(o) => !o && setRevTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse Payment {revTarget?.receipt_number}</DialogTitle>
            <DialogDescription>
              Creates a permanent negative reversal entry of {formatINR(-(revTarget?.amount ?? 0))}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={revForm.handleSubmit(handleReversePayment)} className="space-y-3">
            <div>
              <Label>Reason for Reversal *</Label>
              <Textarea {...revForm.register('reason')} placeholder="e.g., Wrong amount entered / Cheque bounced" />
              {revForm.formState.errors.reason && (
                <p className="mt-1 text-xs text-destructive">{revForm.formState.errors.reason.message}</p>
              )}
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

      {/* Refund Modal */}
      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue Refund — {booking.booking_number}</DialogTitle>
            <DialogDescription>
              Net collected available for refund: {formatINR(booking.financials.net_received)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={refundForm.handleSubmit(handleRefund)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Refund Date *</Label>
                <Input type="date" {...refundForm.register('refund_date')} />
              </div>
              <div>
                <Label>Refund Amount (₹) *</Label>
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
              <Input {...refundForm.register('reason')} placeholder="e.g., Booking cancelled / Overpayment refund" />
            </div>
            <div>
              <Label>Reference Number</Label>
              <Input {...refundForm.register('reference_number')} />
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
    </div>
  );
}
