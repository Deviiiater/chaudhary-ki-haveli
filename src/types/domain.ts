export type UserRole = 'super_admin' | 'admin' | 'manager' | 'operator';

export type BookingStatus =
  | 'enquiry'
  | 'tentative'
  | 'confirmed'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other';

export type PaymentStatus = 'pending' | 'partially_paid' | 'paid' | 'overpaid';

export type AccountType = 'cash' | 'bank' | 'upi';

export type AccountTransactionType =
  | 'payment_in'
  | 'payment_reversal'
  | 'refund_out'
  | 'expense_out'
  | 'transfer_in'
  | 'transfer_out';

export type DocumentType = 'agreement' | 'payment_proof' | 'id_proof' | 'other';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VenueSettings {
  id: string;
  venue_name: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  phone: string;
  alternate_phone: string;
  email: string;
  gst_number: string;
  logo_url: string;
  booking_id_prefix: string;
  receipt_prefix: string;
  default_currency: string;
  tentative_blocks_availability: boolean;
  terms_and_conditions: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  customer_code: string;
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
  created_at: string;
  updated_at: string;
}

export interface EventType {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  sort_order: number;
}

export interface VenueArea {
  id: string;
  name: string;
  code: string;
  is_complete_venue: boolean;
  capacity: number;
  base_rate: number;
  description: string;
  is_active: boolean;
}

export interface Booking {
  id: string;
  booking_number: string;
  customer_id: string;
  registration_date: string;
  event_type_id: string;
  event_name: string;
  event_date: string;
  start_time: string;
  end_time: string;
  expected_guests: number;
  status: BookingStatus;
  booking_amount: number;
  discount_amount: number;
  additional_charges: number;
  total_payable: number;
  additional_requirements: string;
  internal_notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingFinancialSummary {
  total_payable: number;
  total_received: number;
  total_refunded: number;
  net_received: number;
  remaining_balance: number;
  payment_status: PaymentStatus;
}

export interface BookingWithDetails extends Booking {
  customer?: Customer;
  event_type?: EventType;
  venue_areas: VenueArea[];
  financials: BookingFinancialSummary;
}

export interface BookingStatusHistory {
  id: string;
  booking_id: string;
  old_status: BookingStatus | null;
  new_status: BookingStatus;
  reason: string;
  changed_by: string | null;
  changed_by_name?: string;
  changed_at: string;
}

export interface BlockedDate {
  id: string;
  venue_area_id: string;
  venue_area_name?: string;
  block_date: string;
  start_time: string;
  end_time: string;
  reason: string;
  created_at: string;
}

export interface FinancialAccount {
  id: string;
  account_name: string;
  account_type: AccountType;
  bank_name: string;
  account_number_last4: string;
  upi_id: string;
  opening_balance: number;
  current_balance: number;
  is_active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface AccountTransfer {
  id: string;
  transfer_number: string;
  from_account_id: string;
  to_account_id: string;
  from_account_name?: string;
  to_account_name?: string;
  amount: number;
  transfer_date: string;
  reference_number: string;
  notes: string;
  created_at: string;
}

export interface AccountTransaction {
  id: string;
  account_id: string;
  account_name?: string;
  transaction_date: string;
  transaction_type: AccountTransactionType;
  direction: 'credit' | 'debit';
  amount: number;
  reference_id: string | null;
  transfer_group_id: string | null;
  description: string;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  receipt_number: string;
  booking_id: string;
  booking_number?: string;
  customer_id: string;
  customer_name?: string;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  account_id: string;
  account_name?: string;
  transaction_reference: string;
  notes: string;
  is_reversal: boolean;
  reversed_payment_id: string | null;
  reversal_reason: string;
  idempotency_key: string | null;
  recorded_by: string | null;
  recorded_by_name?: string;
  created_at: string;
}

export interface ReceiptRecord {
  id: string;
  receipt_number: string;
  payment_id: string;
  booking_id: string;
  receipt_date: string;
  snapshot_json: {
    receipt_number: string;
    receipt_date: string;
    venue_name: string;
    venue_address: string;
    venue_phone: string;
    booking_number: string;
    event_name: string;
    event_date: string;
    customer_name: string;
    customer_mobile: string;
    total_payable: number;
    previous_received: number;
    current_payment: number;
    remaining_balance: number;
    payment_method: PaymentMethod;
    transaction_reference: string;
  };
  created_at: string;
}

export interface RefundRecord {
  id: string;
  refund_number: string;
  booking_id: string;
  booking_number?: string;
  customer_id: string;
  customer_name?: string;
  refund_date: string;
  amount: number;
  refund_method: PaymentMethod;
  account_id: string;
  account_name?: string;
  reason: string;
  reference_number: string;
  authorized_by: string | null;
  created_at: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
}

export interface ExpenseRecord {
  id: string;
  expense_number: string;
  expense_date: string;
  category_id: string;
  category_name?: string;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  account_id: string;
  account_name?: string;
  vendor_name: string;
  reference_number: string;
  notes: string;
  recorded_by: string | null;
  created_at: string;
}

export interface BookingDocument {
  id: string;
  booking_id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  document_type: DocumentType;
  notes: string;
  uploaded_by: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  user_id: string | null;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'urgent';
  related_entity_type: string | null;
  related_entity_id: string | null;
  due_date: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AvailabilityResult {
  is_available: boolean;
  conflict_type: string | null;
  conflict_reference: string | null;
  conflict_details: string | null;
}

export type DateFilterPreset = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';
