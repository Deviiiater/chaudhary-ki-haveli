import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Plus, Search } from 'lucide-react';
import { useAppData } from '@/contexts/AppDataContext';
import type { BookingStatus } from '@/types/domain';
import { formatDate, formatINR, formatTime12 } from '@/utils/formatters';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';

export function BookingsListPage() {
  const { bookings } = useAppData();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.booking_number.toLowerCase().includes(q) ||
        b.event_name.toLowerCase().includes(q) ||
        (b.customer?.full_name || '').toLowerCase().includes(q) ||
        (b.customer?.mobile || '').includes(q)
      );
    });
  }, [bookings, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Venue Bookings</h1>
          <p className="text-sm text-muted-foreground">
            Manual offline booking register, schedules, and payment balances
          </p>
        </div>
        <Link to="/bookings/new">
          <Button>
            <Plus className="h-4 w-4" /> New Booking
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search booking ID, customer, mobile or event..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
            className="w-44"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="tentative">Tentative</option>
            <option value="enquiry">Enquiry</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </CardHeader>

        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {filtered.map((b) => (
              <Link
                key={b.id}
                to={`/bookings/${b.id}`}
                className="block rounded-xl border bg-white p-3.5 shadow-sm active:bg-muted/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-primary">{b.booking_number}</p>
                    <p className="truncate text-sm font-semibold text-foreground">{b.event_name}</p>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {b.customer?.full_name} • {b.customer?.mobile}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(b.event_date)} • {formatTime12(b.start_time)} – {formatTime12(b.end_time)}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t pt-2 text-xs">
                  <span>
                    Payable: <strong className="tabular-nums">{formatINR(b.financials.total_payable)}</strong>
                  </span>
                  <span className="tabular-nums font-bold text-destructive">
                    Bal: {formatINR(b.financials.remaining_balance)}
                  </span>
                </div>
              </Link>
            ))}
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No bookings match your filters.
              </p>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-3 pr-4">Booking ID</th>
                  <th className="py-3 pr-4">Event & Areas</th>
                  <th className="py-3 pr-4">Customer</th>
                  <th className="py-3 pr-4">Event Date</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4 text-right">Payable</th>
                  <th className="py-3 pr-4 text-right">Received</th>
                  <th className="py-3 pr-4 text-right">Balance</th>
                  <th className="py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-muted/30">
                    <td className="py-3 pr-4 font-semibold text-primary">
                      <Link to={`/bookings/${b.id}`} className="hover:underline">
                        {b.booking_number}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{b.event_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {b.event_type?.name} • {b.venue_areas.map((a) => a.name).join(', ')}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{b.customer?.full_name}</p>
                      <p className="text-xs text-muted-foreground">{b.customer?.mobile}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <p>{formatDate(b.event_date)}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatTime12(b.start_time)} – {formatTime12(b.end_time)}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-col items-start gap-1">
                        <BookingStatusBadge status={b.status} />
                        <PaymentStatusBadge status={b.financials.payment_status} />
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums font-medium">
                      {formatINR(b.financials.total_payable)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-emerald-700">
                      {formatINR(b.financials.total_received)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums font-bold text-destructive">
                      {formatINR(b.financials.remaining_balance)}
                    </td>
                    <td className="py-3 text-right">
                      <Link to={`/bookings/${b.id}`}>
                        <Button variant="outline" size="sm">
                          <Eye className="h-4 w-4" /> Open
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-muted-foreground">
                      No bookings match your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
