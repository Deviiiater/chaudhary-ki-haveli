import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, CheckCircle2, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { bookingSchema, customerSchema, type CustomerInput } from '@/schemas/validation';
import {
  checkAvailabilityServer,
  saveBooking,
  upsertCustomer,
} from '@/services/dataService';
import type { AvailabilityResult, BookingStatus } from '@/types/domain';
import { computeTotalPayable, formatINR, todayISO } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type BookingFormValues = {
  customer_id: string;
  registration_date: string;
  event_type_id: string;
  event_name: string;
  event_date: string;
  start_time: string;
  end_time: string;
  expected_guests: number;
  venue_area_ids: string[];
  status: BookingStatus;
  booking_amount: number;
  discount_amount: number;
  additional_charges: number;
  additional_requirements: string;
  internal_notes: string;
  status_reason: string;
};

export function BookingFormPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isDemoMode } = useAuth();
  const { customers, bookings, eventTypes, venueAreas, refresh } = useAppData();

  const existingBooking = useMemo(
    () => (id ? bookings.find((b) => b.id === id) ?? null : null),
    [id, bookings]
  );

  const [customerSearch, setCustomerSearch] = useState('');
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quickCustOpen, setQuickCustOpen] = useState(false);

  const form = useForm<BookingFormValues>({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      customer_id: '',
      registration_date: todayISO(),
      event_type_id: eventTypes[0]?.id || '',
      event_name: '',
      event_date: searchParams.get('date') || todayISO(),
      start_time: '16:00',
      end_time: '23:00',
      expected_guests: 300,
      venue_area_ids: venueAreas[0] ? [venueAreas[0].id] : [],
      status: 'confirmed',
      booking_amount: 100000,
      discount_amount: 0,
      additional_charges: 0,
      additional_requirements: '',
      internal_notes: '',
      status_reason: '',
    },
  });

  const quickCustForm = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      full_name: '',
      guardian_name: '',
      mobile: '',
      alternate_mobile: '',
      email: '',
      address: '',
      city: 'Jaipur',
      state: 'Rajasthan',
      pin_code: '',
      id_type: '',
      id_number_masked: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (existingBooking) {
      form.reset({
        customer_id: existingBooking.customer_id,
        registration_date: existingBooking.registration_date,
        event_type_id: existingBooking.event_type_id,
        event_name: existingBooking.event_name,
        event_date: existingBooking.event_date,
        start_time: existingBooking.start_time.slice(0, 5),
        end_time: existingBooking.end_time.slice(0, 5),
        expected_guests: existingBooking.expected_guests,
        venue_area_ids: existingBooking.venue_areas.map((a) => a.id),
        status: existingBooking.status,
        booking_amount: existingBooking.booking_amount,
        discount_amount: existingBooking.discount_amount,
        additional_charges: existingBooking.additional_charges,
        additional_requirements: existingBooking.additional_requirements,
        internal_notes: existingBooking.internal_notes,
        status_reason: '',
      });
    } else if (eventTypes.length > 0 && !form.getValues('event_type_id')) {
      form.setValue('event_type_id', eventTypes[0].id);
    }
  }, [existingBooking, eventTypes, form]);

  const watchDate = form.watch('event_date');
  const watchStart = form.watch('start_time');
  const watchEnd = form.watch('end_time');
  const watchAreas = form.watch('venue_area_ids');
  const watchStatus = form.watch('status');
  const watchAmount = form.watch('booking_amount');
  const watchDiscount = form.watch('discount_amount');
  const watchExtras = form.watch('additional_charges');

  const computedPayable = computeTotalPayable(watchAmount, watchDiscount, watchExtras);

  useEffect(() => {
    let active = true;
    async function verify() {
      if (!watchDate || !watchStart || !watchEnd || watchAreas.length === 0 || watchEnd <= watchStart) {
        setAvailability(null);
        return;
      }
      setCheckingAvail(true);
      try {
        const res = await checkAvailabilityServer(isDemoMode, {
          eventDate: watchDate,
          startTime: watchStart.length === 5 ? `${watchStart}:00` : watchStart,
          endTime: watchEnd.length === 5 ? `${watchEnd}:00` : watchEnd,
          venueAreaIds: watchAreas,
          excludeBookingId: existingBooking?.id,
        });
        if (active) setAvailability(res);
      } catch {
        // Ignore transient checks
      } finally {
        if (active) setCheckingAvail(false);
      }
    }
    void verify();
    return () => {
      active = false;
    };
  }, [watchDate, watchStart, watchEnd, watchAreas, isDemoMode, existingBooking?.id]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.full_name.toLowerCase().includes(q) || c.mobile.includes(q)
    );
  }, [customers, customerSearch]);

  const toggleArea = (areaId: string, isComplete: boolean) => {
    const current = form.getValues('venue_area_ids');
    if (isComplete) {
      form.setValue('venue_area_ids', current.includes(areaId) ? [] : [areaId], {
        shouldValidate: true,
      });
      return;
    }
    const completeIds = venueAreas.filter((a) => a.is_complete_venue).map((a) => a.id);
    const cleaned = current.filter((x) => !completeIds.includes(x));
    if (cleaned.includes(areaId)) {
      form.setValue(
        'venue_area_ids',
        cleaned.filter((x) => x !== areaId),
        { shouldValidate: true }
      );
    } else {
      form.setValue('venue_area_ids', [...cleaned, areaId], { shouldValidate: true });
    }
  };

  const onCreateQuickCustomer = async (vals: CustomerInput) => {
    if (!user) return;
    try {
      const created = await upsertCustomer(isDemoMode, user, vals);
      await refresh();
      form.setValue('customer_id', created.id, { shouldValidate: true });
      setQuickCustOpen(false);
      toast.success(`Customer ${created.full_name} added & selected`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create customer');
    }
  };

  const onSubmit = async (values: BookingFormValues) => {
    if (!user) return;
    setSubmitting(true);
    try {
      const result = await saveBooking(
        isDemoMode,
        user,
        {
          ...values,
          start_time: values.start_time.length === 5 ? `${values.start_time}:00` : values.start_time,
          end_time: values.end_time.length === 5 ? `${values.end_time}:00` : values.end_time,
        },
        existingBooking?.id
      );
      await refresh();
      toast.success(
        existingBooking
          ? `Booking ${result.booking_number} updated`
          : `Booking ${result.booking_number} created`
      );
      navigate(`/bookings/${result.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save booking');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <div>
          <h1 className="font-display text-2xl font-bold">
            {existingBooking ? `Edit ${existingBooking.booking_number}` : 'New Manual Booking'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Enter finalized offline booking details with automatic conflict checking
          </p>
        </div>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Customer Selection */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>1. Customer Association</CardTitle>
              <CardDescription>Search existing customer by mobile or create new</CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setQuickCustOpen(true)}>
              <Plus className="h-4 w-4" /> New Customer
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filter customer list by name or mobile..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div>
              <Label>Selected Customer *</Label>
              <Select {...form.register('customer_id')} disabled={Boolean(existingBooking)}>
                <option value="">-- Select Customer --</option>
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} — {c.mobile} ({c.customer_code})
                  </option>
                ))}
              </Select>
              {form.formState.errors.customer_id && (
                <p className="mt-1 text-xs text-destructive">
                  {form.formState.errors.customer_id.message}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Event & Venue Area */}
        <Card>
          <CardHeader>
            <CardTitle>2. Event Schedule & Venue Areas</CardTitle>
            <CardDescription>
              Complete Venue automatically locks all individual areas for the selected time slot.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Event Category *</Label>
              <Select {...form.register('event_type_id')}>
                {eventTypes
                  .filter((e) => e.is_active)
                  .map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.name}
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <Label>Event Name / Title *</Label>
              <Input {...form.register('event_name')} placeholder="e.g., Sharma Family Marriage" />
              {form.formState.errors.event_name && (
                <p className="mt-1 text-xs text-destructive">{form.formState.errors.event_name.message}</p>
              )}
            </div>

            <div>
              <Label>Registration Date *</Label>
              <Input type="date" {...form.register('registration_date')} />
            </div>
            <div>
              <Label>Event Date *</Label>
              <Input type="date" {...form.register('event_date')} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Start Time *</Label>
                <Input type="time" {...form.register('start_time')} />
              </div>
              <div>
                <Label>End Time *</Label>
                <Input type="time" {...form.register('end_time')} />
                {form.formState.errors.end_time && (
                  <p className="mt-1 text-xs text-destructive">{form.formState.errors.end_time.message}</p>
                )}
              </div>
            </div>

            <div>
              <Label>Expected Guests *</Label>
              <Input type="number" {...form.register('expected_guests')} />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <Label>Venue Areas *</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {venueAreas
                  .filter((a) => a.is_active)
                  .map((area) => {
                    const selected = watchAreas.includes(area.id);
                    return (
                      <button
                        type="button"
                        key={area.id}
                        onClick={() => toggleArea(area.id, area.is_complete_venue)}
                        className={`flex items-center justify-between rounded-lg border p-3 text-left text-sm transition-colors ${
                          selected
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'bg-white hover:bg-muted/50'
                        }`}
                      >
                        <div>
                          <p className="font-semibold">{area.name}</p>
                          <p className="text-xs text-muted-foreground">
                            Cap: {area.capacity} • Base: {formatINR(area.base_rate)}
                          </p>
                        </div>
                        <input type="checkbox" checked={selected} readOnly className="h-4 w-4 accent-primary" />
                      </button>
                    );
                  })}
              </div>
              {form.formState.errors.venue_area_ids && (
                <p className="text-xs text-destructive">{form.formState.errors.venue_area_ids.message}</p>
              )}
            </div>

            {/* Availability Feedback */}
            <div className="sm:col-span-2">
              {checkingAvail ? (
                <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                  Checking venue availability...
                </div>
              ) : availability ? (
                availability.is_available ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    Selected venue area(s) and time slot are available!
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <div>
                      <p className="font-semibold">
                        Schedule Conflict Detected ({availability.conflict_reference})
                      </p>
                      <p>{availability.conflict_details}</p>
                      {['confirmed', 'tentative', 'on_hold'].includes(watchStatus) && (
                        <p className="mt-1 font-medium">
                          Change date/area or save as Enquiry to avoid double booking.
                        </p>
                      )}
                    </div>
                  </div>
                )
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Financials & Status */}
        <Card>
          <CardHeader>
            <CardTitle>3. Financial Terms & Status</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Booking Status *</Label>
              <Select {...form.register('status')}>
                <option value="enquiry">Enquiry</option>
                <option value="tentative">Tentative</option>
                <option value="confirmed">Confirmed</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
            <div>
              <Label>Booking Amount (₹) *</Label>
              <Input type="number" step="0.01" {...form.register('booking_amount')} />
            </div>
            <div>
              <Label>Discount (₹)</Label>
              <Input type="number" step="0.01" {...form.register('discount_amount')} />
            </div>
            <div>
              <Label>Additional Charges (₹)</Label>
              <Input type="number" step="0.01" {...form.register('additional_charges')} />
            </div>

            <div className="sm:col-span-2 flex items-center justify-between rounded-lg bg-secondary/70 p-4">
              <span className="text-sm font-medium">Final Payable Amount</span>
              <span className="tabular-nums text-xl font-bold text-primary">
                {formatINR(computedPayable)}
              </span>
            </div>

            {existingBooking && (
              <div className="sm:col-span-2">
                <Label>Reason for Update / Status Change</Label>
                <Input {...form.register('status_reason')} placeholder="Optional reason logged in status history" />
              </div>
            )}

            <div>
              <Label>Additional Requirements</Label>
              <Textarea {...form.register('additional_requirements')} rows={3} placeholder="Decor, sound, catering notes..." />
            </div>
            <div>
              <Label>Internal Staff Notes</Label>
              <Textarea {...form.register('internal_notes')} rows={3} placeholder="Private management notes..." />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : existingBooking ? 'Update Booking' : 'Create Booking'}
          </Button>
        </div>
      </form>

      {/* Quick Customer Creation Dialog */}
      <Dialog open={quickCustOpen} onOpenChange={setQuickCustOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Quick Add Customer</DialogTitle>
          </DialogHeader>
          <form onSubmit={quickCustForm.handleSubmit(onCreateQuickCustomer)} className="space-y-3">
            <div>
              <Label>Customer Full Name *</Label>
              <Input {...quickCustForm.register('full_name')} />
            </div>
            <div>
              <Label>Mobile Number *</Label>
              <Input {...quickCustForm.register('mobile')} placeholder="10-digit mobile" />
            </div>
            <div>
              <Label>Complete Address *</Label>
              <Input {...quickCustForm.register('address')} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>City</Label>
                <Input {...quickCustForm.register('city')} />
              </div>
              <div>
                <Label>State</Label>
                <Input {...quickCustForm.register('state')} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setQuickCustOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save & Select</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
