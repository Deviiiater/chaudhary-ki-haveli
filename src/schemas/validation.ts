import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid registered email address'),
});

export const customerSchema = z.object({
  full_name: z.string().trim().min(2, 'Customer name is required'),
  guardian_name: z.string().trim().optional().default(''),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  alternate_mobile: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number')
    .optional()
    .default(''),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Invalid email address')
    .optional()
    .default(''),
  address: z.string().trim().min(3, 'Complete address is required'),
  city: z.string().trim().optional().default(''),
  state: z.string().trim().optional().default(''),
  pin_code: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{6}$/.test(v), 'PIN code must be 6 digits')
    .optional()
    .default(''),
  id_type: z.string().trim().optional().default(''),
  id_number_masked: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export const bookingSchema = z
  .object({
    customer_id: z.string().min(1, 'Please select or create a customer'),
    registration_date: z.string().min(1, 'Registration date is required'),
    event_type_id: z.string().min(1, 'Event category is required'),
    event_name: z.string().trim().min(2, 'Event title is required'),
    event_date: z.string().min(1, 'Event date is required'),
    start_time: z.string().min(1, 'Start time is required'),
    end_time: z.string().min(1, 'End time is required'),
    expected_guests: z.coerce.number().int().min(1, 'At least 1 guest required'),
    venue_area_ids: z.array(z.string()).min(1, 'Select at least one venue area'),
    status: z.enum(['enquiry', 'tentative', 'confirmed', 'on_hold', 'completed', 'cancelled']),
    booking_amount: z.coerce.number().min(0, 'Booking amount cannot be negative'),
    discount_amount: z.coerce.number().min(0, 'Discount cannot be negative'),
    additional_charges: z.coerce.number().min(0, 'Additional charges cannot be negative'),
    additional_requirements: z.string().optional().default(''),
    internal_notes: z.string().optional().default(''),
    status_reason: z.string().optional().default(''),
  })
  .refine((data) => data.end_time > data.start_time, {
    message: 'End time must be after start time',
    path: ['end_time'],
  });

export const paymentSchema = z.object({
  booking_id: z.string().min(1, 'Booking is required'),
  payment_date: z.string().min(1, 'Payment date is required'),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  payment_method: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']),
  account_id: z.string().min(1, 'Receiving account is required'),
  transaction_reference: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export const paymentReversalSchema = z.object({
  reason: z.string().trim().min(5, 'Provide a clear reason (at least 5 characters)'),
});

export const refundSchema = z.object({
  booking_id: z.string().min(1, 'Booking is required'),
  refund_date: z.string().min(1, 'Refund date is required'),
  amount: z.coerce.number().positive('Refund amount must be positive'),
  refund_method: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']),
  account_id: z.string().min(1, 'Source account is required'),
  reason: z.string().trim().min(3, 'Refund reason is required'),
  reference_number: z.string().trim().optional().default(''),
});

export const accountSchema = z.object({
  account_name: z.string().trim().min(2, 'Account name is required'),
  account_type: z.enum(['cash', 'bank', 'upi']),
  bank_name: z.string().trim().optional().default(''),
  account_number_last4: z.string().trim().max(4, 'Only last 4 digits').optional().default(''),
  upi_id: z.string().trim().optional().default(''),
  opening_balance: z.coerce.number().min(0, 'Opening balance cannot be negative'),
  is_active: z.boolean().default(true),
  notes: z.string().trim().optional().default(''),
});

export const accountTransferSchema = z
  .object({
    from_account_id: z.string().min(1, 'Source account is required'),
    to_account_id: z.string().min(1, 'Destination account is required'),
    amount: z.coerce.number().positive('Transfer amount must be positive'),
    transfer_date: z.string().min(1, 'Transfer date is required'),
    reference_number: z.string().trim().optional().default(''),
    notes: z.string().trim().optional().default(''),
  })
  .refine((data) => data.from_account_id !== data.to_account_id, {
    message: 'Source and destination accounts must be different',
    path: ['to_account_id'],
  });

export const expenseSchema = z.object({
  expense_date: z.string().min(1, 'Expense date is required'),
  category_id: z.string().min(1, 'Category is required'),
  description: z.string().trim().min(2, 'Description is required'),
  amount: z.coerce.number().positive('Expense amount must be positive'),
  payment_method: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']),
  account_id: z.string().min(1, 'Paid-from account is required'),
  vendor_name: z.string().trim().optional().default(''),
  reference_number: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export const blockedDateSchema = z
  .object({
    venue_area_id: z.string().min(1, 'Select a venue area'),
    block_date: z.string().min(1, 'Date is required'),
    start_time: z.string().min(1, 'Start time is required'),
    end_time: z.string().min(1, 'End time is required'),
    reason: z.string().trim().min(3, 'Reason is required'),
  })
  .refine((d) => d.end_time > d.start_time, {
    message: 'End time must be after start time',
    path: ['end_time'],
  });

export const staffUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().optional().default(''),
  role: z.enum(['super_admin', 'admin', 'manager', 'operator']),
  password: z.string().min(8, 'Temporary password must be at least 8 characters').optional(),
  is_active: z.boolean().default(true),
});

export const venueSettingsSchema = z.object({
  venue_name: z.string().trim().min(2, 'Venue name is required'),
  tagline: z.string().trim().optional().default(''),
  address: z.string().trim().min(3, 'Address is required'),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  pin_code: z.string().trim().min(4, 'PIN code is required'),
  phone: z.string().trim().min(6, 'Phone is required'),
  alternate_phone: z.string().trim().optional().default(''),
  email: z.string().trim().optional().default(''),
  gst_number: z.string().trim().optional().default(''),
  booking_id_prefix: z.string().trim().min(2).max(6),
  receipt_prefix: z.string().trim().min(2).max(6),
  tentative_blocks_availability: z.boolean(),
  terms_and_conditions: z.string().trim().min(5),
});

export type CustomerInput = z.infer<typeof customerSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
export type RefundInput = z.infer<typeof refundSchema>;
export type AccountInput = z.infer<typeof accountSchema>;
export type AccountTransferInput = z.infer<typeof accountTransferSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type BlockedDateInput = z.infer<typeof blockedDateSchema>;
export type StaffUserInput = z.infer<typeof staffUserSchema>;
export type VenueSettingsInput = z.infer<typeof venueSettingsSchema>;

