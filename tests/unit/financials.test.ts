import { describe, expect, it } from 'vitest';
import {
  computeBookingFinancials,
  computePaymentStatus,
  computeTotalPayable,
  formatINR,
} from '@/utils/formatters';

describe('Financial Calculations & Formatting', () => {
  it('calculates final payable accurately with discount and extra charges', () => {
    expect(computeTotalPayable(250000, 10000, 15000)).toBe(255000);
    expect(computeTotalPayable(50000, 75000, 0)).toBe(0);
  });

  it('derives payment status across pending, partial, paid, and overpaid', () => {
    expect(computePaymentStatus(100000, 0)).toBe('pending');
    expect(computePaymentStatus(100000, 50000)).toBe('partially_paid');
    expect(computePaymentStatus(100000, 100000)).toBe('paid');
    expect(computePaymentStatus(100000, 110000)).toBe('overpaid');
  });

  it('computes net received, remaining balance, and refunds cleanly', () => {
    const summary = computeBookingFinancials(250000, 0, 0, 150000, 20000);
    expect(summary.total_payable).toBe(250000);
    expect(summary.total_received).toBe(150000);
    expect(summary.total_refunded).toBe(20000);
    expect(summary.net_received).toBe(130000);
    expect(summary.remaining_balance).toBe(100000);
    expect(summary.payment_status).toBe('partially_paid');
  });

  it('formats INR using Indian lakh/crore grouping', () => {
    expect(formatINR(250000)).toBe('₹2,50,000');
  });
});
