import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Database, Download, FileSpreadsheet, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { venueSettingsSchema, type VenueSettingsInput } from '@/schemas/validation';
import { addLookupItem, resetDemoStore, saveVenueSettings } from '@/services/dataService';
import { downloadJSONBackup, exportToExcel } from '@/utils/exportUtils';
import { canPerform } from '@/utils/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Textarea } from '@/components/ui/input';

export function SettingsPage() {
  const { user, isDemoMode } = useAuth();
  const {
    venueSettings,
    eventTypes,
    venueAreas,
    customers,
    bookings,
    payments,
    refunds,
    expenses,
    accounts,
    transfers,
    auditLogs,
    refresh,
  } = useAppData();

  const [newEventType, setNewEventType] = useState('');
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaCode, setNewAreaCode] = useState('');
  const [newAreaCap, setNewAreaCap] = useState('300');
  const [newAreaRate, setNewAreaRate] = useState('50000');

  const form = useForm({
    resolver: zodResolver(venueSettingsSchema),
    defaultValues: {
      venue_name: venueSettings.venue_name,
      tagline: venueSettings.tagline,
      address: venueSettings.address,
      city: venueSettings.city,
      state: venueSettings.state,
      pin_code: venueSettings.pin_code,
      phone: venueSettings.phone,
      alternate_phone: venueSettings.alternate_phone,
      email: venueSettings.email,
      gst_number: venueSettings.gst_number,
      booking_id_prefix: venueSettings.booking_id_prefix,
      receipt_prefix: venueSettings.receipt_prefix,
      tentative_blocks_availability: venueSettings.tentative_blocks_availability,
      terms_and_conditions: venueSettings.terms_and_conditions,
    },
  });

  useEffect(() => {
    form.reset({
      venue_name: venueSettings.venue_name,
      tagline: venueSettings.tagline,
      address: venueSettings.address,
      city: venueSettings.city,
      state: venueSettings.state,
      pin_code: venueSettings.pin_code,
      phone: venueSettings.phone,
      alternate_phone: venueSettings.alternate_phone,
      email: venueSettings.email,
      gst_number: venueSettings.gst_number,
      booking_id_prefix: venueSettings.booking_id_prefix,
      receipt_prefix: venueSettings.receipt_prefix,
      tentative_blocks_availability: venueSettings.tentative_blocks_availability,
      terms_and_conditions: venueSettings.terms_and_conditions,
    });
  }, [venueSettings, form]);

  const onSaveSettings = async (vals: VenueSettingsInput) => {
    if (!user) return;
    try {
      await saveVenueSettings(isDemoMode, user, vals);
      await refresh();
      toast.success('Venue settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  const handleAddEventType = async () => {
    if (!newEventType.trim()) return;
    try {
      await addLookupItem(isDemoMode, 'event_types', {
        name: newEventType.trim(),
        description: '',
        sort_order: eventTypes.length + 1,
      });
      await refresh();
      setNewEventType('');
      toast.success('Event category added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add category');
    }
  };

  const handleAddArea = async () => {
    if (!newAreaName.trim() || !newAreaCode.trim()) return;
    try {
      await addLookupItem(isDemoMode, 'venue_areas', {
        name: newAreaName.trim(),
        code: newAreaCode.trim().toUpperCase(),
        is_complete_venue: false,
        capacity: Number(newAreaCap) || 100,
        base_rate: Number(newAreaRate) || 0,
        description: '',
      });
      await refresh();
      setNewAreaName('');
      setNewAreaCode('');
      toast.success('Venue area added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add venue area');
    }
  };

  const handleFullJSONBackup = () => {
    downloadJSONBackup(
      {
        exported_at: new Date().toISOString(),
        venue_settings: venueSettings,
        event_types: eventTypes,
        venue_areas: venueAreas,
        customers,
        bookings,
        payments,
        refunds,
        accounts,
        transfers,
        expenses,
        audit_logs: auditLogs,
      },
      `ChaudharyKiHaveli-Backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    toast.success('Complete JSON backup downloaded');
  };

  const handleFullExcelBackup = () => {
    exportToExcel(`ChaudharyKiHaveli-Workbook-${new Date().toISOString().slice(0, 10)}.xlsx`, [
      {
        name: 'Customers',
        rows: customers.map((c) => ({ ...c })),
      },
      {
        name: 'Bookings',
        rows: bookings.map((b) => ({
          booking_number: b.booking_number,
          event_name: b.event_name,
          event_date: b.event_date,
          customer: b.customer?.full_name,
          mobile: b.customer?.mobile,
          status: b.status,
          total_payable: b.total_payable,
          received: b.financials.total_received,
          balance: b.financials.remaining_balance,
        })),
      },
      {
        name: 'Payments',
        rows: payments.map((p) => ({
          receipt_number: p.receipt_number,
          payment_date: p.payment_date,
          booking_number: p.booking_number,
          customer_name: p.customer_name,
          method: p.payment_method,
          account_name: p.account_name,
          amount: p.amount,
          reference: p.transaction_reference,
        })),
      },
      {
        name: 'Expenses',
        rows: expenses.map((e) => ({
          expense_number: e.expense_number,
          expense_date: e.expense_date,
          category: e.category_name,
          description: e.description,
          account: e.account_name,
          amount: e.amount,
        })),
      },
      {
        name: 'Accounts',
        rows: accounts.map((a) => ({
          account_name: a.account_name,
          type: a.account_type,
          opening_balance: a.opening_balance,
          current_balance: a.current_balance,
        })),
      },
    ]);
    toast.success('Multi-sheet Excel backup downloaded');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Application Settings & Backup</h1>
        <p className="text-sm text-muted-foreground">
          Configure venue identity, booking rules, venue areas, and independent data backups
        </p>
      </div>

      {/* Venue Info & Booking Rules */}
      <Card>
        <CardHeader>
          <CardTitle>Venue Information & Rules</CardTitle>
          <CardDescription>Printed on official payment receipts & booking summaries</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit(onSaveSettings)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Venue Name *</Label>
              <Input {...form.register('venue_name')} />
            </div>
            <div>
              <Label>Tagline</Label>
              <Input {...form.register('tagline')} />
            </div>
            <div className="sm:col-span-2">
              <Label>Address *</Label>
              <Input {...form.register('address')} />
            </div>
            <div>
              <Label>City *</Label>
              <Input {...form.register('city')} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>State *</Label>
                <Input {...form.register('state')} />
              </div>
              <div>
                <Label>PIN Code *</Label>
                <Input {...form.register('pin_code')} />
              </div>
            </div>
            <div>
              <Label>Primary Phone *</Label>
              <Input {...form.register('phone')} />
            </div>
            <div>
              <Label>Email</Label>
              <Input {...form.register('email')} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Booking Prefix</Label>
                <Input {...form.register('booking_id_prefix')} />
              </div>
              <div>
                <Label>Receipt Prefix</Label>
                <Input {...form.register('receipt_prefix')} />
              </div>
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                id="tentative-block"
                {...form.register('tentative_blocks_availability')}
                className="h-4 w-4 accent-primary"
              />
              <Label htmlFor="tentative-block">Tentative & On-Hold bookings block availability</Label>
            </div>
            <div className="sm:col-span-2">
              <Label>Booking Summary Terms & Conditions</Label>
              <Textarea {...form.register('terms_and_conditions')} rows={4} />
            </div>
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit">Save Venue Settings</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Event Categories & Venue Areas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Event Categories ({eventTypes.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {eventTypes.map((et) => (
                <span key={et.id} className="rounded-full border bg-secondary/40 px-3 py-1 text-xs font-medium">
                  {et.name}
                </span>
              ))}
            </div>
            <div className="flex gap-2 pt-2">
              <Input
                placeholder="New event category..."
                value={newEventType}
                onChange={(e) => setNewEventType(e.target.value)}
              />
              <Button type="button" onClick={handleAddEventType}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Venue Areas ({venueAreas.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              {venueAreas.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-md border p-2 text-xs">
                  <span className="font-semibold">
                    {a.name} ({a.code})
                  </span>
                  <span className="text-muted-foreground">
                    Cap: {a.capacity} • Base ₹{a.base_rate}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Input placeholder="Area name" value={newAreaName} onChange={(e) => setNewAreaName(e.target.value)} />
              <Input placeholder="Code (e.g. GARDEN)" value={newAreaCode} onChange={(e) => setNewAreaCode(e.target.value)} />
              <Input placeholder="Capacity" value={newAreaCap} onChange={(e) => setNewAreaCap(e.target.value)} />
              <Input placeholder="Base Rate" value={newAreaRate} onChange={(e) => setNewAreaRate(e.target.value)} />
            </div>
            <Button type="button" variant="outline" onClick={handleAddArea} className="w-full">
              <Plus className="h-4 w-4" /> Add Venue Area
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Backup & Recovery */}
      <Card className="border-primary/30">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            <CardTitle>Backup & Recovery</CardTitle>
          </div>
          <CardDescription>
            Independent manual exports recommended weekly — free-tier hosting is not a substitute for offline backups.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {canPerform(user?.role, 'manage_backups') || canPerform(user?.role, 'export_reports') ? (
            <>
              <Button onClick={handleFullJSONBackup}>
                <Download className="h-4 w-4" /> Full JSON Snapshot Backup
              </Button>
              <Button variant="outline" onClick={handleFullExcelBackup}>
                <FileSpreadsheet className="h-4 w-4" /> Multi-Sheet Excel Workbook
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Only Super Admin or authorized managers can export full backups.
            </p>
          )}

          {isDemoMode && (
            <Button
              variant="destructive"
              onClick={async () => {
                resetDemoStore();
                await refresh();
                toast.info('Demo sandbox data reset to initial sample dataset');
              }}
            >
              <RotateCcw className="h-4 w-4" /> Reset Demo Data
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
