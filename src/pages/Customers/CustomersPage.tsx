import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Edit2, Eye, Phone, Plus, Search, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { customerSchema } from '@/schemas/validation';
import { upsertCustomer } from '@/services/dataService';
import type { Customer } from '@/types/domain';
import { formatDate, formatINR } from '@/utils/formatters';
import { canPerform } from '@/utils/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BookingStatusBadge } from '@/components/shared/StatusBadge';

type CustomerFormValues = {
  full_name: string;
  guardian_name: string;
  mobile: string;
  alternate_mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  id_type: string;
  id_number_masked: string;
  notes: string;
};

export function CustomersPage() {
  const { user, isDemoMode } = useAuth();
  const { customers, bookings, payments, refresh } = useAppData();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      full_name: '',
      guardian_name: '',
      mobile: '',
      alternate_mobile: '',
      email: '',
      address: '',
      city: '',
      state: 'Rajasthan',
      pin_code: '',
      id_type: '',
      id_number_masked: '',
      notes: '',
    },
  });

  const watchedMobile = form.watch('mobile');
  const duplicateCustomer = useMemo(() => {
    if (!watchedMobile || watchedMobile.length < 10 || editingCustomer) return null;
    return customers.find((c) => c.mobile === watchedMobile) ?? null;
  }, [watchedMobile, customers, editingCustomer]);

  const customerSummaries = useMemo(() => {
    return customers.map((c) => {
      const custBookings = bookings.filter((b) => b.customer_id === c.id);
      const nonCancelled = custBookings.filter((b) => b.status !== 'cancelled');
      const totalValue = nonCancelled.reduce((s, b) => s + b.total_payable, 0);
      const totalReceived = nonCancelled.reduce((s, b) => s + b.financials.total_received, 0);
      const outstanding = nonCancelled.reduce(
        (s, b) => s + Math.max(0, b.financials.remaining_balance),
        0
      );
      return {
        customer: c,
        bookingCount: custBookings.length,
        totalValue,
        totalReceived,
        outstanding,
      };
    });
  }, [customers, bookings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customerSummaries;
    return customerSummaries.filter(
      ({ customer }) =>
        customer.full_name.toLowerCase().includes(q) ||
        customer.mobile.includes(q) ||
        customer.customer_code.toLowerCase().includes(q) ||
        customer.city.toLowerCase().includes(q)
    );
  }, [customerSummaries, search]);

  const openNewModal = () => {
    setEditingCustomer(null);
    form.reset({
      full_name: '',
      guardian_name: '',
      mobile: '',
      alternate_mobile: '',
      email: '',
      address: '',
      city: '',
      state: 'Rajasthan',
      pin_code: '',
      id_type: '',
      id_number_masked: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    form.reset({
      full_name: c.full_name,
      guardian_name: c.guardian_name,
      mobile: c.mobile,
      alternate_mobile: c.alternate_mobile,
      email: c.email,
      address: c.address,
      city: c.city,
      state: c.state,
      pin_code: c.pin_code,
      id_type: c.id_type,
      id_number_masked: c.id_number_masked,
      notes: c.notes,
    });
    setFormOpen(true);
  };

  const onSubmit = async (values: CustomerFormValues) => {
    if (!user) return;
    setSaving(true);
    try {
      await upsertCustomer(isDemoMode, user, values, editingCustomer?.id);
      await refresh();
      toast.success(editingCustomer ? 'Customer updated' : 'Customer created');
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save customer');
    } finally {
      setSaving(false);
    }
  };

  const selectedCustomerBookings = selectedCustomer
    ? bookings.filter((b) => b.customer_id === selectedCustomer.id)
    : [];
  const selectedCustomerPayments = selectedCustomer
    ? payments.filter((p) => p.customer_id === selectedCustomer.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Customer Directory</h1>
          <p className="text-sm text-muted-foreground">
            Manage customer profiles, booking history, and outstanding balances
          </p>
        </div>
        <Button onClick={openNewModal}>
          <Plus className="h-4 w-4" /> Add Customer
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, mobile, code or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {/* Mobile Card View */}
          <div className="space-y-3 md:hidden">
            {filtered.map(({ customer, bookingCount, totalValue, outstanding }) => (
              <div key={customer.id} className="rounded-xl border bg-white p-3.5 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{customer.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {customer.customer_code} • {customer.mobile}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" onClick={() => setSelectedCustomer(customer)}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {canPerform(user?.role, 'edit_booking') && (
                      <Button variant="outline" size="sm" onClick={() => openEditModal(customer)}>
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between border-t pt-2 text-xs">
                  <span className="text-muted-foreground">
                    {bookingCount} booking(s) • {formatINR(totalValue)}
                  </span>
                  <span className="tabular-nums font-bold text-destructive">
                    Due: {formatINR(outstanding)}
                  </span>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No matching customers found.
              </p>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-3 pr-4">Customer</th>
                  <th className="py-3 pr-4">Mobile</th>
                  <th className="py-3 pr-4">City</th>
                  <th className="py-3 pr-4 text-right">Bookings</th>
                  <th className="py-3 pr-4 text-right">Total Value</th>
                  <th className="py-3 pr-4 text-right">Received</th>
                  <th className="py-3 pr-4 text-right">Outstanding</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map(({ customer, bookingCount, totalValue, totalReceived, outstanding }) => (
                  <tr key={customer.id} className="hover:bg-muted/30">
                    <td className="py-3 pr-4">
                      <p className="font-semibold">{customer.full_name}</p>
                      <p className="text-xs text-muted-foreground">{customer.customer_code}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                        {customer.mobile}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">{customer.city || '—'}</td>
                    <td className="py-3 pr-4 text-right tabular-nums">{bookingCount}</td>
                    <td className="py-3 pr-4 text-right tabular-nums">{formatINR(totalValue)}</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-emerald-700">
                      {formatINR(totalReceived)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums font-semibold text-destructive">
                      {formatINR(outstanding)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedCustomer(customer)}
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canPerform(user?.role, 'edit_booking') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditModal(customer)}
                            title="Edit Customer"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      No matching customers found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit Customer Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingCustomer ? 'Edit Customer' : 'Add New Customer'}</DialogTitle>
            <DialogDescription>
              Duplicate mobile numbers are automatically checked to reuse existing customer records.
            </DialogDescription>
          </DialogHeader>

          {duplicateCustomer && (
            <div className="mb-3 flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-amber-700" />
                <span>
                  Customer <strong>{duplicateCustomer.full_name}</strong> already exists with this mobile.
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setFormOpen(false);
                  setSelectedCustomer(duplicateCustomer);
                }}
              >
                View Existing
              </Button>
            </div>
          )}

          <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Customer Full Name *</Label>
              <Input {...form.register('full_name')} placeholder="e.g., Vikram Singh Rathore" />
              {form.formState.errors.full_name && (
                <p className="mt-1 text-xs text-destructive">{form.formState.errors.full_name.message}</p>
              )}
            </div>
            <div>
              <Label>Father / Guardian Name</Label>
              <Input {...form.register('guardian_name')} placeholder="S/O or W/O" />
            </div>
            <div>
              <Label>Primary Mobile *</Label>
              <Input {...form.register('mobile')} placeholder="10-digit mobile" />
              {form.formState.errors.mobile && (
                <p className="mt-1 text-xs text-destructive">{form.formState.errors.mobile.message}</p>
              )}
            </div>
            <div>
              <Label>Alternate Mobile</Label>
              <Input {...form.register('alternate_mobile')} placeholder="Optional 10-digit" />
            </div>
            <div>
              <Label>Email Address</Label>
              <Input type="email" {...form.register('email')} placeholder="Optional email" />
            </div>
            <div>
              <Label>ID Proof Type (Optional)</Label>
              <Input {...form.register('id_type')} placeholder="Aadhaar / PAN / Voter ID" />
            </div>
            <div className="sm:col-span-2">
              <Label>Complete Address *</Label>
              <Input {...form.register('address')} placeholder="House/Plot, Street, Locality" />
              {form.formState.errors.address && (
                <p className="mt-1 text-xs text-destructive">{form.formState.errors.address.message}</p>
              )}
            </div>
            <div>
              <Label>City</Label>
              <Input {...form.register('city')} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>State</Label>
                <Input {...form.register('state')} />
              </div>
              <div>
                <Label>PIN Code</Label>
                <Input {...form.register('pin_code')} />
              </div>
            </div>
            <div>
              <Label>Masked ID Number (Optional)</Label>
              <Input {...form.register('id_number_masked')} placeholder="e.g., XXXX-XXXX-4821" />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea {...form.register('notes')} rows={2} />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingCustomer ? 'Save Changes' : 'Create Customer'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Details Drawer/Modal */}
      <Dialog open={Boolean(selectedCustomer)} onOpenChange={(o) => !o && setSelectedCustomer(null)}>
        <DialogContent className="max-w-3xl">
          {selectedCustomer && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedCustomer.full_name}</DialogTitle>
                <DialogDescription>
                  {selectedCustomer.customer_code} • Mobile: {selectedCustomer.mobile} •{' '}
                  {selectedCustomer.address}, {selectedCustomer.city}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm">Booking History ({selectedCustomerBookings.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {selectedCustomerBookings.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No bookings yet.</p>
                    ) : (
                      selectedCustomerBookings.map((b) => (
                        <Link
                          key={b.id}
                          to={`/bookings/${b.id}`}
                          onClick={() => setSelectedCustomer(null)}
                          className="flex items-center justify-between rounded-lg border p-2.5 text-xs hover:bg-muted/40"
                        >
                          <div>
                            <p className="font-semibold">
                              {b.booking_number} — {b.event_name}
                            </p>
                            <p className="text-muted-foreground">
                              Event: {formatDate(b.event_date)} • Payable: {formatINR(b.total_payable)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums font-semibold">
                              Bal: {formatINR(b.financials.remaining_balance)}
                            </span>
                            <BookingStatusBadge status={b.status} />
                          </div>
                        </Link>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm">Payment History ({selectedCustomerPayments.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {selectedCustomerPayments.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No payments recorded.</p>
                    ) : (
                      selectedCustomerPayments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between rounded-lg border p-2 text-xs">
                          <span>
                            {p.receipt_number} • {formatDate(p.payment_date)} • {p.booking_number}
                          </span>
                          <span className="tabular-nums font-semibold">{formatINR(p.amount)}</span>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
