import type { BookingFinancialSummary, PaymentMethod, PaymentStatus } from '@/types/domain';

export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime12(timeStr: string | null | undefined): string {
  if (!timeStr) return '—';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr ?? 0);
  if (Number.isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function computeTotalPayable(
  bookingAmount: number,
  discountAmount: number,
  additionalCharges: number
): number {
  return Math.max(0, Number(bookingAmount || 0) - Number(discountAmount || 0) + Number(additionalCharges || 0));
}

export function computePaymentStatus(totalPayable: number, totalReceived: number): PaymentStatus {
  if (totalReceived <= 0) return 'pending';
  if (totalReceived < totalPayable) return 'partially_paid';
  if (totalReceived === totalPayable) return 'paid';
  return 'overpaid';
}

export function computeBookingFinancials(
  bookingAmount: number,
  discountAmount: number,
  additionalCharges: number,
  paymentsSum: number,
  refundsSum: number
): BookingFinancialSummary {
  const total_payable = computeTotalPayable(bookingAmount, discountAmount, additionalCharges);
  const total_received = Number(paymentsSum || 0);
  const total_refunded = Number(refundsSum || 0);
  const net_received = total_received - total_refunded;
  const remaining_balance = total_payable - total_received;
  return {
    total_payable,
    total_received,
    total_refunded,
    net_received,
    remaining_balance,
    payment_status: computePaymentStatus(total_payable, total_received),
  };
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  cheque: 'Cheque',
  other: 'Other',
};

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDateRangeForPreset(
  preset: 'today' | 'week' | 'month' | 'year' | 'all',
  customFrom?: string,
  customTo?: string
): { from: string | null; to: string | null } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const toISO = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  switch (preset) {
    case 'today': {
      const s = toISO(now);
      return { from: s, to: s };
    }
    case 'week': {
      const day = now.getDay();
      const diffToMon = day === 0 ? -6 : 1 - day;
      const mon = new Date(y, m, d + diffToMon);
      const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
      return { from: toISO(mon), to: toISO(sun) };
    }
    case 'month': {
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);
      return { from: toISO(start), to: toISO(end) };
    }
    case 'year': {
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    }
    case 'all':
    default:
      return { from: customFrom || null, to: customTo || null };
  }
}
