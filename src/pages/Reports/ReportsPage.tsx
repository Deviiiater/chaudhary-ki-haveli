import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '@/contexts/AppDataContext';
import { exportTableToPDF, exportToExcel } from '@/utils/exportUtils';
import { formatDate, formatINR, PAYMENT_METHOD_LABELS } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';

type ReportTab = 'financial' | 'outstanding' | 'bookings' | 'payments' | 'expenses';
const COLORS = ['#7A1C24', '#C6922C', '#15803D', '#0369A1', '#7C3AED', '#B45309'];

export function ReportsPage() {
  const { bookings, payments, refunds, expenses, accounts, venueSettings } = useAppData();
  const [tab, setTab] = useState<ReportTab>('financial');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [outstandingDateMode, setOutstandingDateMode] = useState<'event_date' | 'registration_date'>('event_date');

  const inRange = (d: string) => {
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const filteredBookings = useMemo(
    () => bookings.filter((b) => inRange(b.event_date)),
    [bookings, fromDate, toDate]
  );

  const filteredPayments = useMemo(
    () => payments.filter((p) => inRange(p.payment_date)),
    [payments, fromDate, toDate]
  );

  const filteredRefunds = useMemo(
    () => refunds.filter((r) => inRange(r.refund_date)),
    [refunds, fromDate, toDate]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => inRange(e.expense_date)),
    [expenses, fromDate, toDate]
  );

  const outstandingBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (b.status === 'cancelled' || b.financials.remaining_balance <= 0) return false;
      const targetDate = outstandingDateMode === 'event_date' ? b.event_date : b.registration_date;
      return inRange(targetDate);
    });
  }, [bookings, outstandingDateMode, fromDate, toDate]);

  // Consistent accounting definitions (SRS Section 13.5)
  const financialSummary = useMemo(() => {
    const bookingRevenue = filteredBookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((s, b) => s + b.total_payable, 0);
    const actualCollections = filteredPayments.reduce((s, p) => s + p.amount, 0);
    const totalRefunds = filteredRefunds.reduce((s, r) => s + r.amount, 0);
    const totalExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const outstandingBalances = bookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((s, b) => s + Math.max(0, b.financials.remaining_balance), 0);
    const totalAccountBalances = accounts.reduce((s, a) => s + a.current_balance, 0);
    const netCashFlow = actualCollections - totalRefunds - totalExpenses;

    return {
      bookingRevenue,
      actualCollections,
      totalRefunds,
      totalExpenses,
      outstandingBalances,
      totalAccountBalances,
      netCashFlow,
    };
  }, [filteredBookings, filteredPayments, filteredRefunds, filteredExpenses, bookings, accounts]);

  const paymentByMethod = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of filteredPayments) {
      const label = PAYMENT_METHOD_LABELS[p.payment_method];
      map.set(label, (map.get(label) || 0) + p.amount);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredPayments]);

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of filteredExpenses) {
      const label = e.category_name || 'Other';
      map.set(label, (map.get(label) || 0) + e.amount);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredExpenses]);

  const handleExportExcel = () => {
    if (tab === 'outstanding') {
      exportToExcel('Outstanding-Report', [
        {
          name: 'Outstanding Balances',
          rows: outstandingBookings.map((b) => ({
            Booking_ID: b.booking_number,
            Customer: b.customer?.full_name || '',
            Mobile: b.customer?.mobile || '',
            Event_Date: b.event_date,
            Total_Payable: b.total_payable,
            Total_Received: b.financials.total_received,
            Remaining_Balance: b.financials.remaining_balance,
          })),
        },
      ]);
    } else if (tab === 'payments') {
      exportToExcel('Payments-Report', [
        {
          name: 'Payments',
          rows: filteredPayments.map((p) => ({
            Receipt_No: p.receipt_number,
            Date: p.payment_date,
            Booking_ID: p.booking_number || '',
            Customer: p.customer_name || '',
            Method: PAYMENT_METHOD_LABELS[p.payment_method],
            Account: p.account_name || '',
            Amount: p.amount,
            Reference: p.transaction_reference,
          })),
        },
      ]);
    } else if (tab === 'expenses') {
      exportToExcel('Expenses-Report', [
        {
          name: 'Expenses',
          rows: filteredExpenses.map((e) => ({
            Expense_No: e.expense_number,
            Date: e.expense_date,
            Category: e.category_name || '',
            Description: e.description,
            Account: e.account_name || '',
            Vendor: e.vendor_name,
            Amount: e.amount,
          })),
        },
      ]);
    } else {
      exportToExcel('Bookings-Financial-Report', [
        {
          name: 'Financial Summary',
          rows: [financialSummary],
        },
        {
          name: 'Bookings',
          rows: filteredBookings.map((b) => ({
            Booking_ID: b.booking_number,
            Event: b.event_name,
            Category: b.event_type?.name || '',
            Event_Date: b.event_date,
            Customer: b.customer?.full_name || '',
            Status: b.status,
            Payable: b.total_payable,
            Received: b.financials.total_received,
            Balance: b.financials.remaining_balance,
          })),
        },
      ]);
    }
  };

  const handleExportPDF = () => {
    if (tab === 'outstanding') {
      exportTableToPDF({
        title: 'Outstanding Customer Balances Report',
        subtitle: `Filter: ${fromDate || 'Start'} to ${toDate || 'Present'} (${outstandingDateMode})`,
        venueName: venueSettings.venue_name,
        columns: ['Booking ID', 'Customer', 'Mobile', 'Event Date', 'Payable', 'Received', 'Balance'],
        rows: outstandingBookings.map((b) => [
          b.booking_number,
          b.customer?.full_name || '',
          b.customer?.mobile || '',
          formatDate(b.event_date),
          formatINR(b.total_payable),
          formatINR(b.financials.total_received),
          formatINR(b.financials.remaining_balance),
        ]),
        filename: 'Outstanding-Report.pdf',
      });
    } else if (tab === 'payments') {
      exportTableToPDF({
        title: 'Payments Collection Report',
        venueName: venueSettings.venue_name,
        columns: ['Receipt #', 'Date', 'Booking', 'Customer', 'Method', 'Amount'],
        rows: filteredPayments.map((p) => [
          p.receipt_number,
          formatDate(p.payment_date),
          p.booking_number || '',
          p.customer_name || '',
          PAYMENT_METHOD_LABELS[p.payment_method],
          formatINR(p.amount),
        ]),
        filename: 'Payments-Report.pdf',
      });
    } else if (tab === 'expenses') {
      exportTableToPDF({
        title: 'Operational Expenses Report',
        venueName: venueSettings.venue_name,
        columns: ['Expense #', 'Date', 'Category', 'Description', 'Account', 'Amount'],
        rows: filteredExpenses.map((e) => [
          e.expense_number,
          formatDate(e.expense_date),
          e.category_name || '',
          e.description,
          e.account_name || '',
          formatINR(e.amount),
        ]),
        filename: 'Expenses-Report.pdf',
      });
    } else {
      exportTableToPDF({
        title: 'Bookings & Revenue Report',
        venueName: venueSettings.venue_name,
        columns: ['Booking ID', 'Event', 'Event Date', 'Customer', 'Status', 'Payable', 'Received'],
        rows: filteredBookings.map((b) => [
          b.booking_number,
          b.event_name,
          formatDate(b.event_date),
          b.customer?.full_name || '',
          b.status,
          formatINR(b.total_payable),
          formatINR(b.financials.total_received),
        ]),
        filename: 'Bookings-Report.pdf',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Reports & Business Analytics</h1>
          <p className="text-sm text-muted-foreground">
            Accounting-accurate financial, booking, payment, outstanding, and expense reports
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportPDF}>
            <Download className="h-4 w-4" /> PDF
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
        </div>
      </div>

      {/* Filters & Tabs */}
      <Card className="no-print">
        <CardContent className="flex flex-col gap-4 pt-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap gap-1 rounded-lg border p-1">
            {(
              [
                ['financial', 'Financial Summary'],
                ['outstanding', 'Outstanding Dues'],
                ['bookings', 'Bookings'],
                ['payments', 'Payments'],
                ['expenses', 'Expenses'],
              ] as Array<[ReportTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            {tab === 'outstanding' && (
              <div>
                <Label className="text-xs">Filter By</Label>
                <Select
                  value={outstandingDateMode}
                  onChange={(e) => setOutstandingDateMode(e.target.value as 'event_date' | 'registration_date')}
                  className="w-40"
                >
                  <option value="event_date">Event Date</option>
                  <option value="registration_date">Booking Date</option>
                </Select>
              </div>
            )}
            <div>
              <Label className="text-xs">From Date</Label>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36" />
            </div>
            <div>
              <Label className="text-xs">To Date</Label>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36" />
            </div>
            {(fromDate || toDate) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {tab === 'financial' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Booked Revenue (Non-Cancelled)', formatINR(financialSummary.bookingRevenue)],
              ['Actual Collections', formatINR(financialSummary.actualCollections)],
              ['Total Refunds Issued', formatINR(financialSummary.totalRefunds)],
              ['Operating Expenses', formatINR(financialSummary.totalExpenses)],
              ['Net Cash Flow (In - Refund - Exp)', formatINR(financialSummary.netCashFlow)],
              ['Outstanding Customer Balances', formatINR(financialSummary.outstandingBalances)],
              ['Total Available Account Balances', formatINR(financialSummary.totalAccountBalances)],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  <p className="mt-1 tabular-nums text-xl font-bold">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Collections by Payment Method</CardTitle>
                <CardDescription>Cash, UPI, Bank Transfer & Cheque breakdown</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={paymentByMethod} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                      {paymentByMethod.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatINR(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Expenses by Category</CardTitle>
                <CardDescription>Operational spending breakdown</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expenseByCategory}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip formatter={(val: number) => formatINR(val)} />
                    <Bar dataKey="value" fill="#7A1C24" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'outstanding' && (
        <Card>
          <CardHeader>
            <CardTitle>Outstanding Customer Balances ({outstandingBookings.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Booking ID</th>
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Contact</th>
                  <th className="py-2 pr-4">Event Date</th>
                  <th className="py-2 pr-4 text-right">Payable</th>
                  <th className="py-2 pr-4 text-right">Received</th>
                  <th className="py-2 text-right">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {outstandingBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 font-semibold">{b.booking_number}</td>
                    <td className="py-2.5 pr-4">{b.customer?.full_name}</td>
                    <td className="py-2.5 pr-4">{b.customer?.mobile}</td>
                    <td className="py-2.5 pr-4">{formatDate(b.event_date)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{formatINR(b.total_payable)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-700">
                      {formatINR(b.financials.total_received)}
                    </td>
                    <td className="py-2.5 text-right tabular-nums font-bold text-destructive">
                      {formatINR(b.financials.remaining_balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'bookings' && (
        <Card>
          <CardHeader>
            <CardTitle>Bookings Summary ({filteredBookings.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Booking ID</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Event Date</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 font-semibold">{b.booking_number}</td>
                    <td className="py-2.5 pr-4">{b.event_name}</td>
                    <td className="py-2.5 pr-4">{b.event_type?.name}</td>
                    <td className="py-2.5 pr-4">{formatDate(b.event_date)}</td>
                    <td className="py-2.5 pr-4 uppercase text-xs">{b.status}</td>
                    <td className="py-2.5 text-right tabular-nums font-semibold">{formatINR(b.total_payable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'payments' && (
        <Card>
          <CardHeader>
            <CardTitle>Payment Collection Report ({filteredPayments.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Receipt #</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Booking</th>
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-semibold">{p.receipt_number}</td>
                    <td className="py-2.5 pr-4">{formatDate(p.payment_date)}</td>
                    <td className="py-2.5 pr-4">{p.booking_number}</td>
                    <td className="py-2.5 pr-4">{p.customer_name}</td>
                    <td className="py-2.5 pr-4">{PAYMENT_METHOD_LABELS[p.payment_method]}</td>
                    <td className="py-2.5 text-right tabular-nums font-semibold">{formatINR(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'expenses' && (
        <Card>
          <CardHeader>
            <CardTitle>Expense Report ({filteredExpenses.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Expense #</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Description</th>
                  <th className="py-2 pr-4">Account</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-4 font-semibold">{e.expense_number}</td>
                    <td className="py-2.5 pr-4">{formatDate(e.expense_date)}</td>
                    <td className="py-2.5 pr-4">{e.category_name}</td>
                    <td className="py-2.5 pr-4">{e.description}</td>
                    <td className="py-2.5 pr-4">{e.account_name}</td>
                    <td className="py-2.5 text-right tabular-nums font-semibold">{formatINR(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
