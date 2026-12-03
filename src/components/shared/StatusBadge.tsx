import { Badge } from '@/components/ui/badge';
import type { BookingStatus, PaymentStatus } from '@/types/domain';

const BOOKING_STATUS_CONFIG: Record<
  BookingStatus,
  { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'secondary' | 'outline' }
> = {
  enquiry: { label: 'Enquiry', variant: 'info' },
  tentative: { label: 'Tentative', variant: 'warning' },
  confirmed: { label: 'Confirmed', variant: 'success' },
  on_hold: { label: 'On Hold', variant: 'secondary' },
  completed: { label: 'Completed', variant: 'outline' },
  cancelled: { label: 'Cancelled', variant: 'danger' },
};

const PAYMENT_STATUS_CONFIG: Record<
  PaymentStatus,
  { label: string; variant: 'success' | 'warning' | 'danger' | 'info' }
> = {
  pending: { label: 'Pending', variant: 'danger' },
  partially_paid: { label: 'Partially Paid', variant: 'warning' },
  paid: { label: 'Paid', variant: 'success' },
  overpaid: { label: 'Overpaid', variant: 'info' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const cfg = BOOKING_STATUS_CONFIG[status] ?? { label: status, variant: 'outline' };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const cfg = PAYMENT_STATUS_CONFIG[status] ?? { label: status, variant: 'info' };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
