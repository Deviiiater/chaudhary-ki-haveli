import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import type {
  AccountTransaction,
  AccountTransfer,
  AuditLogEntry,
  AvailabilityResult,
  BlockedDate,
  BookingDocument,
  BookingStatus,
  BookingStatusHistory,
  BookingWithDetails,
  Customer,
  DocumentType,
  EventType,
  ExpenseCategory,
  ExpenseRecord,
  FinancialAccount,
  NotificationItem,
  PaymentMethod,
  PaymentRecord,
  Profile,
  ReceiptRecord,
  RefundRecord,
  UserRole,
  VenueArea,
  VenueSettings,
} from '@/types/domain';
import { evaluateBookingAvailability } from '@/utils/availability';
import { computeBookingFinancials, todayISO } from '@/utils/formatters';
import { createDemoStore, type DemoStore } from './demoSeed';

const DEMO_STORAGE_KEY = 'chv_demo_sandbox_v1';

function loadDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoStore;
  } catch {
    // Ignore storage read failures
  }
  const fresh = createDemoStore();
  saveDemoStore(fresh);
  return fresh;
}

function saveDemoStore(store: DemoStore) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

export function resetDemoStore(): DemoStore {
  const fresh = createDemoStore();
  saveDemoStore(fresh);
  return fresh;
}

function uid(prefix = 'id'): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export interface FullWorkspaceData {
  venueSettings: VenueSettings;
  eventTypes: EventType[];
  venueAreas: VenueArea[];
  customers: Customer[];
  bookings: BookingWithDetails[];
  blockedDates: BlockedDate[];
  accounts: FinancialAccount[];
  transfers: AccountTransfer[];
  accountTransactions: AccountTransaction[];
  payments: PaymentRecord[];
  receipts: ReceiptRecord[];
  refunds: RefundRecord[];
  expenseCategories: ExpenseCategory[];
  expenses: ExpenseRecord[];
  auditLogs: AuditLogEntry[];
  profiles: Profile[];
  notifications: NotificationItem[];
}

export async function fetchWorkspaceData(isDemoMode: boolean, role?: UserRole): Promise<FullWorkspaceData> {
  if (isDemoMode || !isSupabaseConfigured || !supabase) {
    const s = loadDemoStore();
    return {
      venueSettings: s.venueSettings,
      eventTypes: s.eventTypes,
      venueAreas: s.venueAreas,
      customers: s.customers,
      bookings: s.bookings,
      blockedDates: s.blockedDates,
      accounts: s.accounts,
      transfers: s.transfers,
      accountTransactions: s.accountTransactions,
      payments: s.payments,
      receipts: s.receipts,
      refunds: s.refunds,
      expenseCategories: s.expenseCategories,
      expenses: s.expenses,
      auditLogs: s.auditLogs,
      profiles: s.profiles,
      notifications: s.notifications,
    };
  }

  const canReadExpensesAndAudit = role !== 'operator';

  const [
    settingsRes,
    eventTypesRes,
    areasRes,
    customersRes,
    bookingsRes,
    bookingAreasRes,
    blockedRes,
    accountsRes,
    paymentsRes,
    receiptsRes,
    refundsRes,
    expCatRes,
    expensesRes,
    transfersRes,
    txnsRes,
    auditRes,
    profilesRes,
    notifRes,
  ] = await Promise.all([
    supabase.from('venue_settings').select('*').limit(1).single(),
    supabase.from('event_types').select('*').order('sort_order', { ascending: true }),
    supabase.from('venue_areas').select('*').order('is_complete_venue', { ascending: false }),
    supabase.from('customers').select('*').order('created_at', { ascending: false }),
    supabase.from('bookings').select('*').order('event_date', { ascending: false }),
    supabase.from('booking_areas').select('*'),
    supabase.from('blocked_dates').select('*').order('block_date', { ascending: true }),
    supabase.from('account_balances_view').select('*').order('account_name', { ascending: true }),
    supabase.from('payments').select('*').order('created_at', { ascending: false }),
    supabase.from('receipts').select('*').order('created_at', { ascending: false }),
    canReadExpensesAndAudit
      ? supabase.from('refunds').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    supabase.from('expense_categories').select('*').order('name', { ascending: true }),
    canReadExpensesAndAudit
      ? supabase.from('expenses').select('*').order('expense_date', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    canReadExpensesAndAudit
      ? supabase.from('account_transfers').select('*').order('transfer_date', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    canReadExpensesAndAudit
      ? supabase.from('account_transactions').select('*').order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [], error: null }),
    canReadExpensesAndAudit
      ? supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300)
      : Promise.resolve({ data: [], error: null }),
    role === 'super_admin' || role === 'admin' || role === 'manager'
      ? supabase.from('profiles').select('*').order('created_at', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  if (settingsRes.error) throw settingsRes.error;
  if (bookingsRes.error) throw bookingsRes.error;

  const eventTypes = (eventTypesRes.data ?? []) as EventType[];
  const venueAreas = (areasRes.data ?? []) as VenueArea[];
  const customers = (customersRes.data ?? []) as Customer[];
  const accounts = (accountsRes.data ?? []) as FinancialAccount[];
  const rawPayments = (paymentsRes.data ?? []) as PaymentRecord[];
  const rawRefunds = (refundsRes.data ?? []) as RefundRecord[];
  const expCategories = (expCatRes.data ?? []) as ExpenseCategory[];
  const rawExpenses = (expensesRes.data ?? []) as ExpenseRecord[];
  const rawTransfers = (transfersRes.data ?? []) as AccountTransfer[];
  const rawTxns = (txnsRes.data ?? []) as AccountTransaction[];
  const bookingAreasRows = (bookingAreasRes.data ?? []) as Array<{ booking_id: string; venue_area_id: string }>;

  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const eventTypeMap = new Map(eventTypes.map((e) => [e.id, e]));
  const areaMap = new Map(venueAreas.map((a) => [a.id, a]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const expCatMap = new Map(expCategories.map((c) => [c.id, c]));

  const bookings: BookingWithDetails[] = (bookingsRes.data ?? []).map((b) => {
    const bAreas = bookingAreasRows
      .filter((ba) => ba.booking_id === b.id)
      .map((ba) => areaMap.get(ba.venue_area_id))
      .filter(Boolean) as VenueArea[];
    const paySum = rawPayments
      .filter((p) => p.booking_id === b.id)
      .reduce((acc, p) => acc + Number(p.amount), 0);
    const refSum = rawRefunds
      .filter((r) => r.booking_id === b.id)
      .reduce((acc, r) => acc + Number(r.amount), 0);

    return {
      ...b,
      booking_amount: Number(b.booking_amount),
      discount_amount: Number(b.discount_amount),
      additional_charges: Number(b.additional_charges),
      total_payable: Number(b.total_payable),
      customer: customerMap.get(b.customer_id),
      event_type: eventTypeMap.get(b.event_type_id),
      venue_areas: bAreas,
      financials: computeBookingFinancials(
        Number(b.booking_amount),
        Number(b.discount_amount),
        Number(b.additional_charges),
        paySum,
        refSum
      ),
    };
  });

  const bookingMap = new Map(bookings.map((b) => [b.id, b]));

  const payments: PaymentRecord[] = rawPayments.map((p) => ({
    ...p,
    amount: Number(p.amount),
    booking_number: bookingMap.get(p.booking_id)?.booking_number,
    customer_name: customerMap.get(p.customer_id)?.full_name,
    account_name: accountMap.get(p.account_id)?.account_name,
  }));

  const refunds: RefundRecord[] = rawRefunds.map((r) => ({
    ...r,
    amount: Number(r.amount),
    booking_number: bookingMap.get(r.booking_id)?.booking_number,
    customer_name: customerMap.get(r.customer_id)?.full_name,
    account_name: accountMap.get(r.account_id)?.account_name,
  }));

  const expenses: ExpenseRecord[] = rawExpenses.map((e) => ({
    ...e,
    amount: Number(e.amount),
    category_name: expCatMap.get(e.category_id)?.name,
    account_name: accountMap.get(e.account_id)?.account_name,
  }));

  const transfers: AccountTransfer[] = rawTransfers.map((t) => ({
    ...t,
    amount: Number(t.amount),
    from_account_name: accountMap.get(t.from_account_id)?.account_name,
    to_account_name: accountMap.get(t.to_account_id)?.account_name,
  }));

  const accountTransactions: AccountTransaction[] = rawTxns.map((tx) => ({
    ...tx,
    amount: Number(tx.amount),
    account_name: accountMap.get(tx.account_id)?.account_name,
  }));

  const blockedDates: BlockedDate[] = (blockedRes.data ?? []).map((bd) => ({
    ...bd,
    venue_area_name: areaMap.get(bd.venue_area_id)?.name,
  }));

  return {
    venueSettings: settingsRes.data as VenueSettings,
    eventTypes,
    venueAreas,
    customers,
    bookings,
    blockedDates,
    accounts: accounts.map((a) => ({
      ...a,
      opening_balance: Number(a.opening_balance),
      current_balance: Number(a.current_balance),
    })),
    transfers,
    accountTransactions,
    payments,
    receipts: (receiptsRes.data ?? []) as ReceiptRecord[],
    refunds,
    expenseCategories: expCategories,
    expenses,
    auditLogs: (auditRes.data ?? []) as AuditLogEntry[],
    profiles: (profilesRes.data ?? []) as Profile[],
    notifications: (notifRes.data ?? []) as NotificationItem[],
  };
}

// ---------------------------------------------------------------------------
// CUSTOMER OPERATIONS
// ---------------------------------------------------------------------------
export async function upsertCustomer(
  isDemoMode: boolean,
  actor: Profile,
  payload: Omit<Customer, 'id' | 'customer_code' | 'created_at' | 'updated_at'>,
  existingId?: string
): Promise<Customer> {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const now = new Date().toISOString();
    if (existingId) {
      const idx = store.customers.findIndex((c) => c.id === existingId);
      if (idx === -1) throw new Error('Customer not found');
      const updated = { ...store.customers[idx], ...payload, updated_at: now };
      store.customers[idx] = updated;
      store.bookings = store.bookings.map((b) =>
        b.customer_id === existingId ? { ...b, customer: updated } : b
      );
      store.auditLogs.unshift({
        id: uid('aud'),
        user_id: actor.id,
        user_email: actor.email,
        action: 'CUSTOMER_UPDATED',
        entity_type: 'customer',
        entity_id: existingId,
        old_data: null,
        new_data: { full_name: updated.full_name, mobile: updated.mobile },
        metadata: {},
        created_at: now,
      });
      saveDemoStore(store);
      return updated;
    }

    if (store.customers.some((c) => c.mobile === payload.mobile)) {
      throw new Error(`A customer with mobile ${payload.mobile} already exists`);
    }
    const created: Customer = {
      ...payload,
      id: uid('cust'),
      customer_code: `CUS-${String(store.customers.length + 1).padStart(4, '0')}`,
      created_at: now,
      updated_at: now,
    };
    store.customers.unshift(created);
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'CUSTOMER_CREATED',
      entity_type: 'customer',
      entity_id: created.id,
      old_data: null,
      new_data: { full_name: created.full_name, mobile: created.mobile },
      metadata: {},
      created_at: now,
    });
    saveDemoStore(store);
    return created;
  }

  if (existingId) {
    const { data, error } = await supabase
      .from('customers')
      .update(payload)
      .eq('id', existingId)
      .select()
      .single();
    if (error) throw error;
    return data as Customer;
  }

  const customerCode = `CUS-${Date.now().toString().slice(-6)}`;
  const { data, error } = await supabase
    .from('customers')
    .insert({ ...payload, customer_code: customerCode, created_by: actor.id })
    .select()
    .single();
  if (error) throw error;
  return data as Customer;
}

// ---------------------------------------------------------------------------
// AVAILABILITY CHECK
// ---------------------------------------------------------------------------
export async function checkAvailabilityServer(
  isDemoMode: boolean,
  params: {
    eventDate: string;
    startTime: string;
    endTime: string;
    venueAreaIds: string[];
    excludeBookingId?: string;
  }
): Promise<AvailabilityResult> {
  if (isDemoMode || !supabase) {
    const s = loadDemoStore();
    return evaluateBookingAvailability({
      eventDate: params.eventDate,
      startTime: params.startTime,
      endTime: params.endTime,
      selectedAreaIds: params.venueAreaIds,
      allAreas: s.venueAreas,
      existingBookings: s.bookings,
      blockedDates: s.blockedDates,
      tentativeBlocksAvailability: s.venueSettings.tentative_blocks_availability,
      excludeBookingId: params.excludeBookingId,
    });
  }

  const { data, error } = await supabase.rpc('check_booking_availability', {
    p_event_date: params.eventDate,
    p_start_time: params.startTime,
    p_end_time: params.endTime,
    p_venue_area_ids: params.venueAreaIds,
    p_exclude_booking_id: params.excludeBookingId || null,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row ?? {
    is_available: true,
    conflict_type: null,
    conflict_reference: null,
    conflict_details: null,
  }) as AvailabilityResult;
}

// ---------------------------------------------------------------------------
// BOOKING CREATE / UPDATE / DETAILS
// ---------------------------------------------------------------------------
export interface SaveBookingInput {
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
  status_reason?: string;
}

export async function saveBooking(
  isDemoMode: boolean,
  actor: Profile,
  input: SaveBookingInput,
  existingBookingId?: string
): Promise<{ id: string; booking_number: string }> {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const now = new Date().toISOString();

    if (['confirmed', 'tentative', 'on_hold'].includes(input.status)) {
      const avail = evaluateBookingAvailability({
        eventDate: input.event_date,
        startTime: input.start_time,
        endTime: input.end_time,
        selectedAreaIds: input.venue_area_ids,
        allAreas: store.venueAreas,
        existingBookings: store.bookings,
        blockedDates: store.blockedDates,
        tentativeBlocksAvailability: store.venueSettings.tentative_blocks_availability,
        excludeBookingId: existingBookingId,
      });
      if (!avail.is_available) {
        throw new Error(`Booking conflict detected: ${avail.conflict_details}`);
      }
    }

    const customer = store.customers.find((c) => c.id === input.customer_id);
    const eventType = store.eventTypes.find((e) => e.id === input.event_type_id);
    const areas = store.venueAreas.filter((a) => input.venue_area_ids.includes(a.id));

    if (existingBookingId) {
      const idx = store.bookings.findIndex((b) => b.id === existingBookingId);
      if (idx === -1) throw new Error('Booking not found');
      const old = store.bookings[idx];
      const paySum = store.payments
        .filter((p) => p.booking_id === existingBookingId)
        .reduce((a, p) => a + p.amount, 0);
      const refSum = store.refunds
        .filter((r) => r.booking_id === existingBookingId)
        .reduce((a, r) => a + r.amount, 0);
      const financials = computeBookingFinancials(
        input.booking_amount,
        input.discount_amount,
        input.additional_charges,
        paySum,
        refSum
      );
      const updated: BookingWithDetails = {
        ...old,
        ...input,
        total_payable: financials.total_payable,
        customer,
        event_type: eventType,
        venue_areas: areas,
        financials,
        updated_at: now,
      };
      store.bookings[idx] = updated;
      if (old.status !== input.status) {
        store.bookingStatusHistory.unshift({
          id: uid('bsh'),
          booking_id: existingBookingId,
          old_status: old.status,
          new_status: input.status,
          reason: input.status_reason || 'Status updated',
          changed_by: actor.id,
          changed_by_name: actor.full_name,
          changed_at: now,
        });
      }
      store.auditLogs.unshift({
        id: uid('aud'),
        user_id: actor.id,
        user_email: actor.email,
        action: input.status === 'cancelled' && old.status !== 'cancelled' ? 'BOOKING_CANCELLED' : 'BOOKING_UPDATED',
        entity_type: 'booking',
        entity_id: existingBookingId,
        old_data: { status: old.status, booking_amount: old.booking_amount },
        new_data: { status: input.status, booking_amount: input.booking_amount },
        metadata: {},
        created_at: now,
      });
      saveDemoStore(store);
      return { id: existingBookingId, booking_number: old.booking_number };
    }

    const year = input.event_date.slice(0, 4);
    const prefix = store.venueSettings.booking_id_prefix || 'CHV';
    const seq = store.bookings.length + 1;
    const bookingNumber = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
    const financials = computeBookingFinancials(
      input.booking_amount,
      input.discount_amount,
      input.additional_charges,
      0,
      0
    );
    const newId = uid('bk');
    const created: BookingWithDetails = {
      id: newId,
      booking_number: bookingNumber,
      customer_id: input.customer_id,
      registration_date: input.registration_date,
      event_type_id: input.event_type_id,
      event_name: input.event_name,
      event_date: input.event_date,
      start_time: input.start_time.length === 5 ? `${input.start_time}:00` : input.start_time,
      end_time: input.end_time.length === 5 ? `${input.end_time}:00` : input.end_time,
      expected_guests: input.expected_guests,
      status: input.status,
      booking_amount: input.booking_amount,
      discount_amount: input.discount_amount,
      additional_charges: input.additional_charges,
      total_payable: financials.total_payable,
      additional_requirements: input.additional_requirements,
      internal_notes: input.internal_notes,
      created_by: actor.id,
      created_at: now,
      updated_at: now,
      customer,
      event_type: eventType,
      venue_areas: areas,
      financials,
    };
    store.bookings.unshift(created);
    store.bookingStatusHistory.unshift({
      id: uid('bsh'),
      booking_id: newId,
      old_status: null,
      new_status: input.status,
      reason: 'Initial booking created',
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      changed_at: now,
    });
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'BOOKING_CREATED',
      entity_type: 'booking',
      entity_id: newId,
      old_data: null,
      new_data: { booking_number: bookingNumber, status: input.status, booking_amount: input.booking_amount },
      metadata: {},
      created_at: now,
    });
    saveDemoStore(store);
    return { id: newId, booking_number: bookingNumber };
  }

  if (existingBookingId) {
    const { data, error } = await supabase.rpc('update_booking_atomic', {
      p_booking_id: existingBookingId,
      p_event_type_id: input.event_type_id,
      p_event_name: input.event_name,
      p_event_date: input.event_date,
      p_start_time: input.start_time,
      p_end_time: input.end_time,
      p_expected_guests: input.expected_guests,
      p_status: input.status,
      p_booking_amount: input.booking_amount,
      p_discount_amount: input.discount_amount,
      p_additional_charges: input.additional_charges,
      p_venue_area_ids: input.venue_area_ids,
      p_additional_requirements: input.additional_requirements,
      p_internal_notes: input.internal_notes,
      p_status_reason: input.status_reason || '',
    });
    if (error) throw error;
    return data as { id: string; booking_number: string };
  }

  const { data, error } = await supabase.rpc('create_booking_atomic', {
    p_customer_id: input.customer_id,
    p_event_type_id: input.event_type_id,
    p_event_name: input.event_name,
    p_event_date: input.event_date,
    p_start_time: input.start_time,
    p_end_time: input.end_time,
    p_expected_guests: input.expected_guests,
    p_status: input.status,
    p_booking_amount: input.booking_amount,
    p_discount_amount: input.discount_amount,
    p_additional_charges: input.additional_charges,
    p_venue_area_ids: input.venue_area_ids,
    p_registration_date: input.registration_date,
    p_additional_requirements: input.additional_requirements,
    p_internal_notes: input.internal_notes,
  });
  if (error) throw error;
  return data as { id: string; booking_number: string };
}

export async function fetchBookingDetailsExtra(
  isDemoMode: boolean,
  bookingId: string
): Promise<{ history: BookingStatusHistory[]; documents: BookingDocument[] }> {
  if (isDemoMode || !supabase) {
    const s = loadDemoStore();
    return {
      history: s.bookingStatusHistory.filter((h) => h.booking_id === bookingId),
      documents: s.documents.filter((d) => d.booking_id === bookingId),
    };
  }

  const [histRes, docsRes] = await Promise.all([
    supabase
      .from('booking_status_history')
      .select('*')
      .eq('booking_id', bookingId)
      .order('changed_at', { ascending: false }),
    supabase
      .from('booking_documents')
      .select('*')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false }),
  ]);

  return {
    history: (histRes.data ?? []) as BookingStatusHistory[],
    documents: (docsRes.data ?? []) as BookingDocument[],
  };
}

// ---------------------------------------------------------------------------
// PAYMENTS & REVERSALS
// ---------------------------------------------------------------------------
export async function recordPayment(
  isDemoMode: boolean,
  actor: Profile,
  input: {
    booking_id: string;
    payment_date: string;
    amount: number;
    payment_method: PaymentMethod;
    account_id: string;
    transaction_reference: string;
    notes: string;
    idempotency_key: string;
  }
): Promise<{ payment_id: string; receipt_number: string; duplicate: boolean }> {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const existing = store.payments.find((p) => p.idempotency_key === input.idempotency_key);
    if (existing) {
      return { payment_id: existing.id, receipt_number: existing.receipt_number, duplicate: true };
    }
    const bkIdx = store.bookings.findIndex((b) => b.id === input.booking_id);
    if (bkIdx === -1) throw new Error('Booking not found');
    const bk = store.bookings[bkIdx];
    const accIdx = store.accounts.findIndex((a) => a.id === input.account_id);
    if (accIdx === -1) throw new Error('Account not found');

    const now = new Date().toISOString();
    const prevReceived = store.payments
      .filter((p) => p.booking_id === input.booking_id)
      .reduce((s, p) => s + p.amount, 0);

    const year = input.payment_date.slice(0, 4);
    const prefix = store.venueSettings.receipt_prefix || 'RCP';
    const receiptNumber = `${prefix}-${year}-${String(store.payments.length + 1).padStart(4, '0')}`;
    const payId = uid('pay');

    const newPay: PaymentRecord = {
      id: payId,
      receipt_number: receiptNumber,
      booking_id: input.booking_id,
      booking_number: bk.booking_number,
      customer_id: bk.customer_id,
      customer_name: bk.customer?.full_name,
      payment_date: input.payment_date,
      amount: input.amount,
      payment_method: input.payment_method,
      account_id: input.account_id,
      account_name: store.accounts[accIdx].account_name,
      transaction_reference: input.transaction_reference,
      notes: input.notes,
      is_reversal: false,
      reversed_payment_id: null,
      reversal_reason: '',
      idempotency_key: input.idempotency_key,
      recorded_by: actor.id,
      recorded_by_name: actor.full_name,
      created_at: now,
    };

    store.payments.unshift(newPay);
    store.accounts[accIdx].current_balance += input.amount;
    store.accountTransactions.unshift({
      id: uid('at'),
      account_id: input.account_id,
      account_name: store.accounts[accIdx].account_name,
      transaction_date: input.payment_date,
      transaction_type: 'payment_in',
      direction: 'credit',
      amount: input.amount,
      reference_id: payId,
      transfer_group_id: null,
      description: `Payment ${receiptNumber} for ${bk.booking_number}`,
      created_at: now,
    });

    const newRemaining = bk.total_payable - (prevReceived + input.amount);
    store.receipts.unshift({
      id: uid('rcp'),
      receipt_number: receiptNumber,
      payment_id: payId,
      booking_id: bk.id,
      receipt_date: input.payment_date,
      snapshot_json: {
        receipt_number: receiptNumber,
        receipt_date: input.payment_date,
        venue_name: store.venueSettings.venue_name,
        venue_address: `${store.venueSettings.address}, ${store.venueSettings.city}`,
        venue_phone: store.venueSettings.phone,
        booking_number: bk.booking_number,
        event_name: bk.event_name,
        event_date: bk.event_date,
        customer_name: bk.customer?.full_name || '',
        customer_mobile: bk.customer?.mobile || '',
        total_payable: bk.total_payable,
        previous_received: prevReceived,
        current_payment: input.amount,
        remaining_balance: newRemaining,
        payment_method: input.payment_method,
        transaction_reference: input.transaction_reference,
      },
      created_at: now,
    });

    const refSum = store.refunds
      .filter((r) => r.booking_id === bk.id)
      .reduce((s, r) => s + r.amount, 0);
    store.bookings[bkIdx].financials = computeBookingFinancials(
      bk.booking_amount,
      bk.discount_amount,
      bk.additional_charges,
      prevReceived + input.amount,
      refSum
    );

    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'PAYMENT_CREATED',
      entity_type: 'payment',
      entity_id: payId,
      old_data: null,
      new_data: { receipt_number: receiptNumber, booking_number: bk.booking_number, amount: input.amount },
      metadata: {},
      created_at: now,
    });

    saveDemoStore(store);
    return { payment_id: payId, receipt_number: receiptNumber, duplicate: false };
  }

  const { data, error } = await supabase.rpc('record_payment_atomic', {
    p_booking_id: input.booking_id,
    p_payment_date: input.payment_date,
    p_amount: input.amount,
    p_payment_method: input.payment_method,
    p_account_id: input.account_id,
    p_transaction_reference: input.transaction_reference,
    p_notes: input.notes,
    p_idempotency_key: input.idempotency_key,
  });
  if (error) throw error;
  return data as { payment_id: string; receipt_number: string; duplicate: boolean };
}

export async function reversePayment(
  isDemoMode: boolean,
  actor: Profile,
  paymentId: string,
  reason: string
): Promise<{ reversal_id: string; reversal_number: string }> {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const orig = store.payments.find((p) => p.id === paymentId);
    if (!orig) throw new Error('Payment not found');
    if (orig.is_reversal) throw new Error('Cannot reverse a reversal entry');
    if (store.payments.some((p) => p.reversed_payment_id === paymentId && p.is_reversal)) {
      throw new Error('This payment has already been reversed');
    }

    const now = new Date().toISOString();
    const revNum = `REV-${todayISO().slice(0, 4)}-${String(store.payments.length + 1).padStart(4, '0')}`;
    const revId = uid('rev');
    const accIdx = store.accounts.findIndex((a) => a.id === orig.account_id);
    if (accIdx !== -1) store.accounts[accIdx].current_balance -= orig.amount;

    store.payments.unshift({
      ...orig,
      id: revId,
      receipt_number: revNum,
      payment_date: todayISO(),
      amount: -orig.amount,
      is_reversal: true,
      reversed_payment_id: orig.id,
      reversal_reason: reason,
      notes: `Reversal of ${orig.receipt_number}`,
      idempotency_key: null,
      recorded_by: actor.id,
      recorded_by_name: actor.full_name,
      created_at: now,
    });

    store.accountTransactions.unshift({
      id: uid('at'),
      account_id: orig.account_id,
      account_name: orig.account_name,
      transaction_date: todayISO(),
      transaction_type: 'payment_reversal',
      direction: 'debit',
      amount: orig.amount,
      reference_id: revId,
      transfer_group_id: null,
      description: `Payment reversal ${revNum} for ${orig.receipt_number}: ${reason}`,
      created_at: now,
    });

    const bkIdx = store.bookings.findIndex((b) => b.id === orig.booking_id);
    if (bkIdx !== -1) {
      const bk = store.bookings[bkIdx];
      const paySum = store.payments
        .filter((p) => p.booking_id === bk.id)
        .reduce((s, p) => s + p.amount, 0);
      const refSum = store.refunds
        .filter((r) => r.booking_id === bk.id)
        .reduce((s, r) => s + r.amount, 0);
      store.bookings[bkIdx].financials = computeBookingFinancials(
        bk.booking_amount,
        bk.discount_amount,
        bk.additional_charges,
        paySum,
        refSum
      );
    }

    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'PAYMENT_REVERSED',
      entity_type: 'payment',
      entity_id: orig.id,
      old_data: { receipt_number: orig.receipt_number, amount: orig.amount },
      new_data: { reversal_number: revNum, reason },
      metadata: {},
      created_at: now,
    });

    saveDemoStore(store);
    return { reversal_id: revId, reversal_number: revNum };
  }

  const { data, error } = await supabase.rpc('reverse_payment_atomic', {
    p_payment_id: paymentId,
    p_reason: reason,
  });
  if (error) throw error;
  return data as { reversal_id: string; reversal_number: string };
}

// ---------------------------------------------------------------------------
// REFUNDS, ACCOUNTS, TRANSFERS, EXPENSES
// ---------------------------------------------------------------------------
export async function createRefund(
  isDemoMode: boolean,
  actor: Profile,
  input: {
    booking_id: string;
    refund_date: string;
    amount: number;
    refund_method: PaymentMethod;
    account_id: string;
    reason: string;
    reference_number: string;
    idempotency_key: string;
  }
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const bkIdx = store.bookings.findIndex((b) => b.id === input.booking_id);
    if (bkIdx === -1) throw new Error('Booking not found');
    const bk = store.bookings[bkIdx];
    if (input.amount > bk.financials.net_received) {
      throw new Error('Refund amount exceeds net collected amount');
    }
    const accIdx = store.accounts.findIndex((a) => a.id === input.account_id);
    if (accIdx === -1) throw new Error('Source account not found');
    const now = new Date().toISOString();
    const rfdNum = `RFD-${input.refund_date.slice(0, 4)}-${String(store.refunds.length + 1).padStart(4, '0')}`;
    const rfdId = uid('rfd');

    store.refunds.unshift({
      id: rfdId,
      refund_number: rfdNum,
      booking_id: bk.id,
      booking_number: bk.booking_number,
      customer_id: bk.customer_id,
      customer_name: bk.customer?.full_name,
      refund_date: input.refund_date,
      amount: input.amount,
      refund_method: input.refund_method,
      account_id: input.account_id,
      account_name: store.accounts[accIdx].account_name,
      reason: input.reason,
      reference_number: input.reference_number,
      authorized_by: actor.id,
      created_at: now,
    });
    store.accounts[accIdx].current_balance -= input.amount;
    store.accountTransactions.unshift({
      id: uid('at'),
      account_id: input.account_id,
      account_name: store.accounts[accIdx].account_name,
      transaction_date: input.refund_date,
      transaction_type: 'refund_out',
      direction: 'debit',
      amount: input.amount,
      reference_id: rfdId,
      transfer_group_id: null,
      description: `Refund ${rfdNum} for ${bk.booking_number}`,
      created_at: now,
    });
    const paySum = store.payments.filter((p) => p.booking_id === bk.id).reduce((s, p) => s + p.amount, 0);
    const refSum = store.refunds.filter((r) => r.booking_id === bk.id).reduce((s, r) => s + r.amount, 0);
    store.bookings[bkIdx].financials = computeBookingFinancials(
      bk.booking_amount,
      bk.discount_amount,
      bk.additional_charges,
      paySum,
      refSum
    );
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'REFUND_CREATED',
      entity_type: 'refund',
      entity_id: rfdId,
      old_data: null,
      new_data: { refund_number: rfdNum, amount: input.amount, reason: input.reason },
      metadata: {},
      created_at: now,
    });
    saveDemoStore(store);
    return { refund_id: rfdId, refund_number: rfdNum };
  }

  const { data, error } = await supabase.rpc('create_refund_atomic', {
    p_booking_id: input.booking_id,
    p_refund_date: input.refund_date,
    p_amount: input.amount,
    p_refund_method: input.refund_method,
    p_account_id: input.account_id,
    p_reason: input.reason,
    p_reference_number: input.reference_number,
    p_idempotency_key: input.idempotency_key,
  });
  if (error) throw error;
  return data;
}

export async function saveFinancialAccount(
  isDemoMode: boolean,
  input: Omit<FinancialAccount, 'id' | 'current_balance' | 'created_at' | 'updated_at'>,
  existingId?: string
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const now = new Date().toISOString();
    if (existingId) {
      const idx = store.accounts.findIndex((a) => a.id === existingId);
      if (idx === -1) throw new Error('Account not found');
      const diff = input.opening_balance - store.accounts[idx].opening_balance;
      store.accounts[idx] = {
        ...store.accounts[idx],
        ...input,
        current_balance: store.accounts[idx].current_balance + diff,
        updated_at: now,
      };
    } else {
      store.accounts.push({
        ...input,
        id: uid('acc'),
        current_balance: input.opening_balance,
        created_at: now,
        updated_at: now,
      });
    }
    saveDemoStore(store);
    return;
  }

  if (existingId) {
    const { error } = await supabase.from('financial_accounts').update(input).eq('id', existingId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('financial_accounts').insert(input);
    if (error) throw error;
  }
}

export async function createAccountTransfer(
  isDemoMode: boolean,
  actor: Profile,
  input: {
    from_account_id: string;
    to_account_id: string;
    amount: number;
    transfer_date: string;
    reference_number: string;
    notes: string;
  }
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const fromIdx = store.accounts.findIndex((a) => a.id === input.from_account_id);
    const toIdx = store.accounts.findIndex((a) => a.id === input.to_account_id);
    if (fromIdx === -1 || toIdx === -1) throw new Error('Account not found');
    const now = new Date().toISOString();
    const trfNum = `TRF-${input.transfer_date.slice(0, 4)}-${String(store.transfers.length + 1).padStart(4, '0')}`;
    const trfId = uid('trf');

    store.accounts[fromIdx].current_balance -= input.amount;
    store.accounts[toIdx].current_balance += input.amount;
    store.transfers.unshift({
      id: trfId,
      transfer_number: trfNum,
      ...input,
      from_account_name: store.accounts[fromIdx].account_name,
      to_account_name: store.accounts[toIdx].account_name,
      created_at: now,
    });
    store.accountTransactions.unshift(
      {
        id: uid('at'),
        account_id: input.to_account_id,
        account_name: store.accounts[toIdx].account_name,
        transaction_date: input.transfer_date,
        transaction_type: 'transfer_in',
        direction: 'credit',
        amount: input.amount,
        reference_id: trfId,
        transfer_group_id: trfId,
        description: `Internal transfer in ${trfNum}`,
        created_at: now,
      },
      {
        id: uid('at'),
        account_id: input.from_account_id,
        account_name: store.accounts[fromIdx].account_name,
        transaction_date: input.transfer_date,
        transaction_type: 'transfer_out',
        direction: 'debit',
        amount: input.amount,
        reference_id: trfId,
        transfer_group_id: trfId,
        description: `Internal transfer out ${trfNum}`,
        created_at: now,
      }
    );
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'ACCOUNT_TRANSFER',
      entity_type: 'account_transfer',
      entity_id: trfId,
      old_data: null,
      new_data: { transfer_number: trfNum, amount: input.amount },
      metadata: {},
      created_at: now,
    });
    saveDemoStore(store);
    return { transfer_id: trfId, transfer_number: trfNum };
  }

  const { data, error } = await supabase.rpc('create_account_transfer_atomic', {
    p_from_account_id: input.from_account_id,
    p_to_account_id: input.to_account_id,
    p_amount: input.amount,
    p_transfer_date: input.transfer_date,
    p_reference_number: input.reference_number,
    p_notes: input.notes,
  });
  if (error) throw error;
  return data;
}

export async function recordExpense(
  isDemoMode: boolean,
  actor: Profile,
  input: {
    expense_date: string;
    category_id: string;
    description: string;
    amount: number;
    payment_method: PaymentMethod;
    account_id: string;
    vendor_name: string;
    reference_number: string;
    notes: string;
  }
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const accIdx = store.accounts.findIndex((a) => a.id === input.account_id);
    if (accIdx === -1) throw new Error('Account not found');
    const cat = store.expenseCategories.find((c) => c.id === input.category_id);
    const now = new Date().toISOString();
    const expNum = `EXP-${input.expense_date.slice(0, 4)}-${String(store.expenses.length + 1).padStart(4, '0')}`;
    const expId = uid('exp');

    store.accounts[accIdx].current_balance -= input.amount;
    store.expenses.unshift({
      id: expId,
      expense_number: expNum,
      ...input,
      category_name: cat?.name,
      account_name: store.accounts[accIdx].account_name,
      recorded_by: actor.id,
      created_at: now,
    });
    store.accountTransactions.unshift({
      id: uid('at'),
      account_id: input.account_id,
      account_name: store.accounts[accIdx].account_name,
      transaction_date: input.expense_date,
      transaction_type: 'expense_out',
      direction: 'debit',
      amount: input.amount,
      reference_id: expId,
      transfer_group_id: null,
      description: `Expense ${expNum}: ${input.description}`,
      created_at: now,
    });
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'EXPENSE_CREATED',
      entity_type: 'expense',
      entity_id: expId,
      old_data: null,
      new_data: { expense_number: expNum, amount: input.amount, description: input.description },
      metadata: {},
      created_at: now,
    });
    saveDemoStore(store);
    return { expense_id: expId, expense_number: expNum };
  }

  const { data, error } = await supabase.rpc('record_expense_atomic', {
    p_expense_date: input.expense_date,
    p_category_id: input.category_id,
    p_description: input.description,
    p_amount: input.amount,
    p_payment_method: input.payment_method,
    p_account_id: input.account_id,
    p_vendor_name: input.vendor_name,
    p_reference_number: input.reference_number,
    p_notes: input.notes,
  });
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// DOCUMENTS (Private Storage)
// ---------------------------------------------------------------------------
export async function uploadBookingDocument(
  isDemoMode: boolean,
  actor: Profile,
  bookingId: string,
  file: File,
  documentType: DocumentType,
  notes: string
): Promise<BookingDocument> {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const doc: BookingDocument = {
      id: uid('doc'),
      booking_id: bookingId,
      file_name: file.name,
      file_path: `demo/${bookingId}/${file.name}`,
      file_size: file.size,
      mime_type: file.type || 'application/octet-stream',
      document_type: documentType,
      notes,
      uploaded_by: actor.id,
      created_at: new Date().toISOString(),
    };
    store.documents.unshift(doc);
    saveDemoStore(store);
    return doc;
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${bookingId}/${Date.now()}-${safeName}`;
  const { error: uploadErr } = await supabase.storage
    .from('booking-documents')
    .upload(filePath, file, { upsert: false });
  if (uploadErr) throw uploadErr;

  const { data, error } = await supabase
    .from('booking_documents')
    .insert({
      booking_id: bookingId,
      file_name: file.name,
      file_path: filePath,
      file_size: file.size,
      mime_type: file.type || 'application/octet-stream',
      document_type: documentType,
      notes,
      uploaded_by: actor.id,
    })
    .select()
    .single();
  if (error) throw error;
  return data as BookingDocument;
}

export async function getDocumentSignedUrl(isDemoMode: boolean, filePath: string): Promise<string | null> {
  if (isDemoMode || !supabase) return null;
  const { data, error } = await supabase.storage
    .from('booking-documents')
    .createSignedUrl(filePath, 120);
  if (error) throw error;
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// SETTINGS, BLOCKED DATES, CATEGORIES, AREAS & STAFF USERS
// ---------------------------------------------------------------------------
export async function saveVenueSettings(isDemoMode: boolean, actor: Profile, input: Partial<VenueSettings>) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    store.venueSettings = { ...store.venueSettings, ...input, updated_at: new Date().toISOString() };
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: 'SETTINGS_UPDATED',
      entity_type: 'venue_settings',
      entity_id: store.venueSettings.id,
      old_data: null,
      new_data: input as Record<string, unknown>,
      metadata: {},
      created_at: new Date().toISOString(),
    });
    saveDemoStore(store);
    return;
  }

  const { data: current } = await supabase.from('venue_settings').select('id').limit(1).single();
  if (!current) throw new Error('Venue settings row not found');
  const { error } = await supabase
    .from('venue_settings')
    .update({ ...input, updated_by: actor.id })
    .eq('id', current.id);
  if (error) throw error;
}

export async function addLookupItem(
  isDemoMode: boolean,
  table: 'event_types' | 'expense_categories' | 'venue_areas',
  payload: Record<string, unknown>
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    if (table === 'event_types') {
      store.eventTypes.push({
        id: uid('et'),
        name: String(payload.name),
        description: String(payload.description || ''),
        is_active: true,
        sort_order: store.eventTypes.length + 1,
      });
    } else if (table === 'expense_categories') {
      store.expenseCategories.push({
        id: uid('ec'),
        name: String(payload.name),
        description: String(payload.description || ''),
        is_active: true,
      });
    } else {
      store.venueAreas.push({
        id: uid('va'),
        name: String(payload.name),
        code: String(payload.code),
        is_complete_venue: Boolean(payload.is_complete_venue),
        capacity: Number(payload.capacity || 0),
        base_rate: Number(payload.base_rate || 0),
        description: String(payload.description || ''),
        is_active: true,
      });
    }
    saveDemoStore(store);
    return;
  }

  const { error } = await supabase.from(table).insert(payload);
  if (error) throw error;
}

export async function createBlockedDate(
  isDemoMode: boolean,
  actor: Profile,
  input: Omit<BlockedDate, 'id' | 'venue_area_name' | 'created_at'>
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const area = store.venueAreas.find((a) => a.id === input.venue_area_id);
    store.blockedDates.push({
      ...input,
      id: uid('blk'),
      venue_area_name: area?.name,
      created_at: new Date().toISOString(),
    });
    saveDemoStore(store);
    return;
  }

  const { error } = await supabase.from('blocked_dates').insert({ ...input, created_by: actor.id });
  if (error) throw error;
}

export async function deleteBlockedDate(isDemoMode: boolean, id: string) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    store.blockedDates = store.blockedDates.filter((b) => b.id !== id);
    saveDemoStore(store);
    return;
  }
  const { error } = await supabase.from('blocked_dates').delete().eq('id', id);
  if (error) throw error;
}

export async function manageStaffUser(
  isDemoMode: boolean,
  actor: Profile,
  payload:
    | { action: 'create_user'; email: string; password: string; full_name: string; phone?: string; role: UserRole }
    | { action: 'update_user'; user_id: string; full_name: string; phone?: string; role: UserRole; is_active: boolean }
) {
  if (isDemoMode || !supabase) {
    const store = loadDemoStore();
    const now = new Date().toISOString();
    if (payload.action === 'create_user') {
      store.profiles.push({
        id: uid('user'),
        full_name: payload.full_name,
        email: payload.email,
        phone: payload.phone || null,
        role: payload.role,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    } else {
      const idx = store.profiles.findIndex((p) => p.id === payload.user_id);
      if (idx !== -1) {
        store.profiles[idx] = {
          ...store.profiles[idx],
          full_name: payload.full_name,
          phone: payload.phone || null,
          role: payload.role,
          is_active: payload.is_active,
          updated_at: now,
        };
      }
    }
    store.auditLogs.unshift({
      id: uid('aud'),
      user_id: actor.id,
      user_email: actor.email,
      action: payload.action === 'create_user' ? 'USER_CREATED' : 'USER_PERMISSION_UPDATED',
      entity_type: 'profile',
      entity_id: payload.action === 'create_user' ? payload.email : payload.user_id,
      old_data: null,
      new_data: { role: payload.role },
      metadata: {},
      created_at: now,
    });
    saveDemoStore(store);
    return;
  }

  const { data, error } = await supabase.functions.invoke('manage-staff', { body: payload });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
}
