import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Landmark,
  ReceiptIndianRupee,
  Smartphone,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '@/contexts/AppDataContext';
import type { DateFilterPreset } from '@/types/domain';
import {
  formatDate,
  formatINR,
  getDateRangeForPreset,
  PAYMENT_METHOD_LABELS,
  todayISO,
} from '@/utils/formatters';
import { StatCard } from '@/components/shared/StatCard';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/shared/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function DashboardPage() {
  const { bookings, payments, expenses, accounts, computedReminders } = useAppData();
  const [preset, setPreset] = useState<DateFilterPreset>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const { from, to } = useMemo(() => {
    if (preset === 'custom') return { from: customFrom || null, to: customTo || null };
    return getDateRangeForPreset(preset);
  }, [preset, customFrom, customTo]);

  const inRange = (dateStr: string) => {
    if (from && dateStr < from) return false;
    if (to && dateStr > to) return false;
    return true;
  };

  const today = todayISO();

  const stats = useMemo(() => {
    const filteredBookings = bookings.filter((b) => inRange(b.event_date));
    const nonCancelled = filteredBookings.filter((b) => b.status !== 'cancelled');

    const totalBookings = filteredBookings.length;
    const confirmedBookings = filteredBookings.filter((b) => b.status === 'confirmed').length;
    const upcomingEvents = filteredBookings.filter(
      (b) => b.event_date >= today && ['confirmed', 'tentative', 'on_hold'].includes(b.status)
    ).length;
    const completedEvents = filteredBookings.filter((b) => b.status === 'completed').length;
    const cancelledBookings = filteredBookings.filter((b) => b.status === 'cancelled').length;

    const totalBookingValue = nonCancelled.reduce((s, b) => s + b.total_payable, 0);

    const filteredPayments = payments.filter((p) => inRange(p.payment_date));
    const totalPaymentsReceived = filteredPayments.reduce((s, p) => s + p.amount, 0);

    const totalOutstanding = nonCancelled.reduce(
      (s, b) => s + Math.max(0, b.financials.remaining_balance),
      0
    );

    const filteredExpenses = expenses.filter((e) => inRange(e.expense_date));
    const totalExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);

    const cashBalance = accounts
      .filter((a) => a.account_type === 'cash' && a.is_active)
      .reduce((s, a) => s + a.current_balance, 0);
    const bankBalance = accounts
      .filter((a) => a.account_type === 'bank' && a.is_active)
      .reduce((s, a) => s + a.current_balance, 0);
    const upiBalance = accounts
      .filter((a) => a.account_type === 'upi' && a.is_active)
      .reduce((s, a) => s + a.current_balance, 0);

    return {
      totalBookings,
      confirmedBookings,
      upcomingEvents,
      completedEvents,
      cancelledBookings,
      totalBookingValue,
      totalPaymentsReceived,
      totalOutstanding,
      totalExpenses,
      cashBalance,
      bankBalance,
      upiBalance,
    };
  }, [bookings, payments, expenses, accounts, from, to, today]);

  // Monthly collection vs expense chart (last 6 months)
  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { month: string; Collections: number; Expenses: number }>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      map.set(key, { month: label, Collections: 0, Expenses: 0 });
    }
    for (const p of payments) {
      const key = p.payment_date.slice(0, 7);
      const entry = map.get(key);
      if (entry) entry.Collections += p.amount;
    }
    for (const e of expenses) {
      const key = e.expense_date.slice(0, 7);
      const entry = map.get(key);
      if (entry) entry.Expenses += e.amount;
    }
    return Array.from(map.values());
  }, [payments, expenses]);

  const upcomingList = useMemo(
    () =>
      bookings
        .filter((b) => b.event_date >= today && b.status !== 'cancelled')
        .sort((a, b) => a.event_date.localeCompare(b.event_date))
        .slice(0, 5),
    [bookings, today]
  );

  const pendingCustomers = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== 'cancelled' && b.financials.remaining_balance > 0)
        .sort((a, b) => b.financials.remaining_balance - a.financials.remaining_balance)
        .slice(0, 5),
    [bookings]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Business Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Operational & financial overview of Chaudhary की हवेली
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset}
            onChange={(e) => setPreset(e.target.value as DateFilterPreset)}
            className="w-40"
            aria-label="Date range filter"
          >
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="year">This Year</option>
            <option value="all">All Time</option>
            <option value="custom">Custom Range</option>
          </Select>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-36"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-36"
              />
            </div>
          )}
        </div>
      </div>

      {/* 12 Required KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Bookings" value={stats.totalBookings} icon={CalendarCheck} tone="maroon" />
        <StatCard title="Confirmed Bookings" value={stats.confirmedBookings} icon={CheckCircle2} tone="emerald" />
        <StatCard title="Upcoming Events" value={stats.upcomingEvents} icon={CalendarClock} tone="gold" />
        <StatCard title="Completed / Cancelled" value={`${stats.completedEvents} / ${stats.cancelledBookings}`} subtitle="Completed vs Cancelled" icon={XCircle} />

        <StatCard title="Total Booking Value" value={formatINR(stats.totalBookingValue)} icon={IndianRupee} tone="maroon" />
        <StatCard title="Payments Received" value={formatINR(stats.totalPaymentsReceived)} icon={TrendingUp} tone="emerald" />
        <StatCard title="Outstanding Balance" value={formatINR(stats.totalOutstanding)} icon={AlertTriangle} tone="amber" />
        <StatCard title="Total Expenses" value={formatINR(stats.totalExpenses)} icon={TrendingDown} tone="rose" />

        <StatCard title="Cash in Hand" value={formatINR(stats.cashBalance)} subtitle="Live Account Balance" icon={Banknote} tone="emerald" />
        <StatCard title="Bank Balance" value={formatINR(stats.bankBalance)} subtitle="Live Account Balance" icon={Landmark} tone="maroon" />
        <StatCard title="UPI Balance" value={formatINR(stats.upiBalance)} subtitle="Live Account Balance" icon={Smartphone} tone="gold" />
        <StatCard
          title="Net Liquid Funds"
          value={formatINR(stats.cashBalance + stats.bankBalance + stats.upiBalance)}
          subtitle="Cash + Bank + UPI"
          icon={CreditCard}
        />
      </div>

      {/* Charts + Reminders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Monthly Collection vs Expense Summary</CardTitle>
            <CardDescription>Last 6 months actual cash inflows vs operating expenses</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Legend />
                <Bar dataKey="Collections" fill="#7A1C24" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Expenses" fill="#C6922C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Important Reminders</CardTitle>
            <CardDescription>Upcoming events & payment follow-ups</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-72 overflow-y-auto">
            {computedReminders.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No urgent reminders.</p>
            ) : (
              computedReminders.slice(0, 6).map((rem) => (
                <Link
                  key={rem.id}
                  to={rem.related_entity_id ? `/bookings/${rem.related_entity_id}` : '/bookings'}
                  className="block rounded-lg border p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{rem.title}</span>
                    <Badge
                      variant={
                        rem.severity === 'urgent'
                          ? 'danger'
                          : rem.severity === 'warning'
                          ? 'warning'
                          : 'info'
                      }
                    >
                      {rem.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{rem.message}</p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Events</CardTitle>
              <CardDescription>Next scheduled celebrations at the Haveli</CardDescription>
            </div>
            <Link to="/bookings">
              <Button variant="outline" size="sm">View All</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingList.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">No upcoming events scheduled.</p>
            ) : (
              upcomingList.map((b) => (
                <Link
                  key={b.id}
                  to={`/bookings/${b.id}`}
                  className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{b.event_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.booking_number} • {formatDate(b.event_date)} • {b.customer?.full_name}
                    </p>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Customer Payments</CardTitle>
              <CardDescription>Bookings with remaining balance due</CardDescription>
            </div>
            <Link to="/reports">
              <Button variant="outline" size="sm">Outstanding Report</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingCustomers.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">All active bookings are fully paid.</p>
            ) : (
              pendingCustomers.map((b) => (
                <Link
                  key={b.id}
                  to={`/bookings/${b.id}`}
                  className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{b.customer?.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.booking_number} • Event: {formatDate(b.event_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular-nums text-sm font-bold text-destructive">
                      {formatINR(b.financials.remaining_balance)}
                    </p>
                    <PaymentStatusBadge status={b.financials.payment_status} />
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Payment Transactions</CardTitle>
              <CardDescription>Latest receipts & installments</CardDescription>
            </div>
            <Link to="/payments">
              <Button variant="outline" size="sm">All Payments</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {payments.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">
                    {p.receipt_number} — {p.customer_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(p.payment_date)} • {PAYMENT_METHOD_LABELS[p.payment_method]} • {p.account_name}
                  </p>
                </div>
                <span
                  className={`tabular-nums text-sm font-bold ${
                    p.is_reversal ? 'text-destructive' : 'text-emerald-700'
                  }`}
                >
                  {p.amount >= 0 ? `+${formatINR(p.amount)}` : formatINR(p.amount)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recently Recorded Expenses</CardTitle>
              <CardDescription>Latest operational outgoings</CardDescription>
            </div>
            <Link to="/expenses">
              <Button variant="outline" size="sm">All Expenses</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {expenses.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">No expenses recorded yet.</p>
            ) : (
              expenses.slice(0, 5).map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="flex items-center gap-2.5">
                    <ReceiptIndianRupee className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">{e.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(e.expense_date)} • {e.category_name} • {e.account_name}
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums text-sm font-bold text-rose-700">
                    -{formatINR(e.amount)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
