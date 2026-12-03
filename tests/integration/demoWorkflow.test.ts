import { beforeEach, describe, expect, it } from 'vitest';
import {
  createAccountTransfer,
  createRefund,
  fetchWorkspaceData,
  recordExpense,
  recordPayment,
  resetDemoStore,
  reversePayment,
  saveBooking,
  upsertCustomer,
} from '@/services/dataService';
import { createDemoStore } from '@/services/demoSeed';

describe('End-to-End Business Workflow (Demo Repository)', () => {
  const actor = createDemoStore().profiles[0];

  beforeEach(() => {
    localStorage.clear();
    resetDemoStore();
  });

  it('executes booking -> installment payments -> reversal -> transfer -> expense -> refund cleanly', async () => {
    const initial = await fetchWorkspaceData(true, actor.role);
    const cashAcc = initial.accounts.find((a) => a.account_type === 'cash')!;
    const bankAcc = initial.accounts.find((a) => a.account_type === 'bank')!;
    const initialCash = cashAcc.current_balance;
    const initialBank = bankAcc.current_balance;

    // 1. Create customer
    const cust = await upsertCustomer(true, actor, {
      full_name: 'Deepak Sharma',
      guardian_name: 'S/O Ramesh Sharma',
      mobile: '9988776655',
      alternate_mobile: '',
      email: '',
      address: '12 Civil Lines',
      city: 'Jaipur',
      state: 'Rajasthan',
      pin_code: '302006',
      id_type: '',
      id_number_masked: '',
      notes: '',
    });

    // 2. Create booking on an open future date
    const bk = await saveBooking(true, actor, {
      customer_id: cust.id,
      registration_date: '2026-12-03',
      event_type_id: initial.eventTypes[0].id,
      event_name: 'Deepak Wedding',
      event_date: '2027-02-14',
      start_time: '17:00:00',
      end_time: '23:00:00',
      expected_guests: 400,
      venue_area_ids: [initial.venueAreas[1].id],
      status: 'confirmed',
      booking_amount: 100000,
      discount_amount: 0,
      additional_charges: 0,
      additional_requirements: '',
      internal_notes: '',
    });

    // 3. Record duplicate-protected payment in cash
    const pay1 = await recordPayment(true, actor, {
      booking_id: bk.id,
      payment_date: '2026-12-03',
      amount: 40000,
      payment_method: 'cash',
      account_id: cashAcc.id,
      transaction_reference: '',
      notes: 'Advance',
      idempotency_key: 'idem-1',
    });
    const pay1Dup = await recordPayment(true, actor, {
      booking_id: bk.id,
      payment_date: '2026-12-03',
      amount: 40000,
      payment_method: 'cash',
      account_id: cashAcc.id,
      transaction_reference: '',
      notes: 'Advance',
      idempotency_key: 'idem-1',
    });
    expect(pay1Dup.duplicate).toBe(true);

    // 4. Reverse payment and confirm cash balance reverts
    await reversePayment(true, actor, pay1.payment_id, 'Entered wrong account');
    let state = await fetchWorkspaceData(true, actor.role);
    expect(state.accounts.find((a) => a.id === cashAcc.id)!.current_balance).toBe(initialCash);

    // 5. Record valid cash payment + internal transfer to bank
    await recordPayment(true, actor, {
      booking_id: bk.id,
      payment_date: '2026-12-03',
      amount: 50000,
      payment_method: 'cash',
      account_id: cashAcc.id,
      transaction_reference: '',
      notes: 'Confirmed advance',
      idempotency_key: 'idem-2',
    });

    await createAccountTransfer(true, actor, {
      from_account_id: cashAcc.id,
      to_account_id: bankAcc.id,
      amount: 30000,
      transfer_date: '2026-12-03',
      reference_number: 'DEP-01',
      notes: 'Cash deposit',
    });

    // 6. Expense + Refund
    await recordExpense(true, actor, {
      expense_date: '2026-12-03',
      category_id: initial.expenseCategories[0].id,
      description: 'Staff advance',
      amount: 5000,
      payment_method: 'cash',
      account_id: cashAcc.id,
      vendor_name: '',
      reference_number: '',
      notes: '',
    });

    await createRefund(true, actor, {
      booking_id: bk.id,
      refund_date: '2026-12-03',
      amount: 10000,
      refund_method: 'bank_transfer',
      account_id: bankAcc.id,
      reason: 'Partial reduction',
      reference_number: 'RFD-REF',
      idempotency_key: 'rfd-1',
    });

    state = await fetchWorkspaceData(true, actor.role);
    const updatedCash = state.accounts.find((a) => a.id === cashAcc.id)!.current_balance;
    const updatedBank = state.accounts.find((a) => a.id === bankAcc.id)!.current_balance;
    const updatedBooking = state.bookings.find((b) => b.id === bk.id)!;

    // Cash: initial + 50,000 - 30,000 (transfer) - 5,000 (expense) = initial + 15,000
    expect(updatedCash).toBe(initialCash + 15000);
    // Bank: initial + 30,000 (transfer) - 10,000 (refund) = initial + 20,000
    expect(updatedBank).toBe(initialBank + 20000);
    // Booking net received: 50,000 - 10,000 = 40,000
    expect(updatedBooking.financials.net_received).toBe(40000);
  });
});
