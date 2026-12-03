import type { UserRole } from '@/types/domain';

export type PermissionAction =
  | 'view_dashboard'
  | 'manage_customers'
  | 'create_booking'
  | 'edit_booking'
  | 'record_payment'
  | 'reverse_payment'
  | 'create_refund'
  | 'manage_accounts'
  | 'transfer_funds'
  | 'view_expenses'
  | 'manage_expenses'
  | 'view_reports'
  | 'export_reports'
  | 'view_audit_logs'
  | 'manage_settings'
  | 'manage_users'
  | 'manage_backups';

const ROLE_PERMISSIONS: Record<UserRole, PermissionAction[]> = {
  super_admin: [
    'view_dashboard',
    'manage_customers',
    'create_booking',
    'edit_booking',
    'record_payment',
    'reverse_payment',
    'create_refund',
    'manage_accounts',
    'transfer_funds',
    'view_expenses',
    'manage_expenses',
    'view_reports',
    'export_reports',
    'view_audit_logs',
    'manage_settings',
    'manage_users',
    'manage_backups',
  ],
  admin: [
    'view_dashboard',
    'manage_customers',
    'create_booking',
    'edit_booking',
    'record_payment',
    'reverse_payment',
    'create_refund',
    'manage_accounts',
    'transfer_funds',
    'view_expenses',
    'manage_expenses',
    'view_reports',
    'export_reports',
    'view_audit_logs',
    'manage_settings',
  ],
  manager: [
    'view_dashboard',
    'manage_customers',
    'create_booking',
    'edit_booking',
    'record_payment',
    'view_expenses',
    'view_reports',
    'export_reports',
    'view_audit_logs',
  ],
  operator: [
    'view_dashboard',
    'manage_customers',
    'create_booking',
    'record_payment',
  ],
};

export function canPerform(role: UserRole | undefined | null, action: PermissionAction): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  manager: 'Manager',
  operator: 'Operator',
};
