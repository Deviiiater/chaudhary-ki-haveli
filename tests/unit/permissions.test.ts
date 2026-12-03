import { describe, expect, it } from 'vitest';
import { canPerform } from '@/utils/permissions';

describe('Role-Based Access Control Matrix', () => {
  it('grants Super Admin full permissions including user and backup management', () => {
    expect(canPerform('super_admin', 'manage_users')).toBe(true);
    expect(canPerform('super_admin', 'manage_backups')).toBe(true);
    expect(canPerform('super_admin', 'reverse_payment')).toBe(true);
  });

  it('restricts Operator from reversing payments, managing expenses, or editing settings', () => {
    expect(canPerform('operator', 'create_booking')).toBe(true);
    expect(canPerform('operator', 'record_payment')).toBe(true);
    expect(canPerform('operator', 'reverse_payment')).toBe(false);
    expect(canPerform('operator', 'manage_expenses')).toBe(false);
    expect(canPerform('operator', 'manage_settings')).toBe(false);
    expect(canPerform('operator', 'manage_users')).toBe(false);
  });

  it('allows Manager to edit bookings and view reports, but not issue refunds or manage users', () => {
    expect(canPerform('manager', 'edit_booking')).toBe(true);
    expect(canPerform('manager', 'view_reports')).toBe(true);
    expect(canPerform('manager', 'create_refund')).toBe(false);
    expect(canPerform('manager', 'manage_users')).toBe(false);
  });
});
