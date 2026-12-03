-- Chaudhary की हवेली — Venue Booking & Business Management System
-- Migration 0001: Initial Schema, Tables, Indexes, and Constraints

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------------
-- 1. ENUM TYPES
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('super_admin', 'admin', 'manager', 'operator');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE booking_status AS ENUM (
    'enquiry',
    'tentative',
    'confirmed',
    'on_hold',
    'completed',
    'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('cash', 'upi', 'bank_transfer', 'cheque', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE account_type AS ENUM ('cash', 'bank', 'upi');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE account_txn_type AS ENUM (
    'payment_in',
    'payment_reversal',
    'refund_out',
    'expense_out',
    'transfer_in',
    'transfer_out'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE txn_direction AS ENUM ('credit', 'debit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE document_type AS ENUM ('agreement', 'payment_proof', 'id_proof', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 2. PROFILES (Users & Roles)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'operator',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles(is_active);

-- ---------------------------------------------------------------------------
-- 3. VENUE SETTINGS (Singleton configuration table)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.venue_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_name TEXT NOT NULL DEFAULT 'Chaudhary की हवेली',
  tagline TEXT DEFAULT 'Marriage Hall, Banquet & Celebration Venue',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  pin_code TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  alternate_phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  booking_id_prefix TEXT NOT NULL DEFAULT 'CHV',
  receipt_prefix TEXT NOT NULL DEFAULT 'RCP',
  default_currency TEXT NOT NULL DEFAULT 'INR',
  tentative_blocks_availability BOOLEAN NOT NULL DEFAULT TRUE,
  terms_and_conditions TEXT NOT NULL DEFAULT E'1. 50% advance is required at the time of booking confirmation.\n2. Full balance must be cleared at least 7 days prior to the event date.\n3. Cancellation and refund terms are governed by management agreement.\n4. Outside DJ/fireworks require prior written approval and local permissions.',
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 4. CUSTOMERS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  guardian_name TEXT DEFAULT '',
  mobile TEXT NOT NULL,
  alternate_mobile TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  pin_code TEXT DEFAULT '',
  id_type TEXT DEFAULT '',
  id_number_masked TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_mobile_unique ON public.customers(mobile);
CREATE INDEX IF NOT EXISTS idx_customers_name ON public.customers USING gin (to_tsvector('simple', full_name || ' ' || mobile));

-- ---------------------------------------------------------------------------
-- 5. EVENT TYPES & VENUE AREAS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.event_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.venue_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  is_complete_venue BOOLEAN NOT NULL DEFAULT FALSE,
  capacity INTEGER NOT NULL DEFAULT 0 CHECK (capacity >= 0),
  base_rate NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (base_rate >= 0),
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 6. BOOKINGS & BOOKING AREAS & STATUS HISTORY & BLOCKED DATES
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
  event_type_id UUID NOT NULL REFERENCES public.event_types(id) ON DELETE RESTRICT,
  event_name TEXT NOT NULL,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  expected_guests INTEGER NOT NULL DEFAULT 100 CHECK (expected_guests > 0),
  status booking_status NOT NULL DEFAULT 'enquiry',
  booking_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (booking_amount >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  additional_charges NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
  total_payable NUMERIC(12, 2) GENERATED ALWAYS AS (GREATEST(0, booking_amount - discount_amount + additional_charges)) STORED,
  additional_requirements TEXT DEFAULT '',
  internal_notes TEXT DEFAULT '',
  created_by UUID REFERENCES public.profiles(id),
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_booking_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_bookings_event_date ON public.bookings(event_date);
CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_registration_date ON public.bookings(registration_date);

CREATE TABLE IF NOT EXISTS public.booking_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  venue_area_id UUID NOT NULL REFERENCES public.venue_areas(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (booking_id, venue_area_id)
);

CREATE INDEX IF NOT EXISTS idx_booking_areas_booking ON public.booking_areas(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_areas_area ON public.booking_areas(venue_area_id);

CREATE TABLE IF NOT EXISTS public.booking_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  old_status booking_status,
  new_status booking_status NOT NULL,
  reason TEXT DEFAULT '',
  changed_by UUID REFERENCES public.profiles(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_status_history_booking ON public.booking_status_history(booking_id);

CREATE TABLE IF NOT EXISTS public.blocked_dates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_area_id UUID NOT NULL REFERENCES public.venue_areas(id) ON DELETE CASCADE,
  block_date DATE NOT NULL,
  start_time TIME NOT NULL DEFAULT '00:00:00',
  end_time TIME NOT NULL DEFAULT '23:59:00',
  reason TEXT NOT NULL DEFAULT 'Maintenance / Management Hold',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_blocked_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_blocked_dates_date ON public.blocked_dates(block_date);

-- ---------------------------------------------------------------------------
-- 7. FINANCIAL ACCOUNTS, TRANSFERS & ACCOUNT TRANSACTIONS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.financial_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_name TEXT NOT NULL UNIQUE,
  account_type account_type NOT NULL,
  bank_name TEXT DEFAULT '',
  account_number_last4 TEXT DEFAULT '',
  upi_id TEXT DEFAULT '',
  opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.account_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_number TEXT NOT NULL UNIQUE,
  from_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  to_account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  transfer_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_number TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_transfer_diff_accounts CHECK (from_account_id <> to_account_id)
);

CREATE TABLE IF NOT EXISTS public.account_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  transaction_type account_txn_type NOT NULL,
  direction txn_direction NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reference_id UUID,
  transfer_group_id UUID,
  description TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_txns_account_id ON public.account_transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_account_txns_date ON public.account_transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_account_txns_type ON public.account_transactions(transaction_type);

-- ---------------------------------------------------------------------------
-- 8. PAYMENTS & REVERSALS & RECEIPTS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT NOT NULL UNIQUE,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount <> 0),
  payment_method payment_method NOT NULL,
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  transaction_reference TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  is_reversal BOOLEAN NOT NULL DEFAULT FALSE,
  reversed_payment_id UUID REFERENCES public.payments(id) ON DELETE RESTRICT,
  reversal_reason TEXT DEFAULT '',
  idempotency_key TEXT UNIQUE,
  recorded_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_payment_sign CHECK (
    (is_reversal = FALSE AND amount > 0) OR
    (is_reversal = TRUE AND amount < 0 AND reversed_payment_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_payments_booking ON public.payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON public.payments(payment_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_single_reversal ON public.payments(reversed_payment_id) WHERE is_reversal = TRUE;

CREATE TABLE IF NOT EXISTS public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT NOT NULL UNIQUE,
  payment_id UUID NOT NULL UNIQUE REFERENCES public.payments(id) ON DELETE RESTRICT,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  snapshot_json JSONB NOT NULL,
  generated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 9. REFUNDS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_number TEXT NOT NULL UNIQUE,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  refund_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  refund_method payment_method NOT NULL,
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  reference_number TEXT DEFAULT '',
  idempotency_key TEXT UNIQUE,
  authorized_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refunds_booking ON public.refunds(booking_id);
CREATE INDEX IF NOT EXISTS idx_refunds_date ON public.refunds(refund_date);

-- ---------------------------------------------------------------------------
-- 10. EXPENSE CATEGORIES & EXPENSES
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_number TEXT NOT NULL UNIQUE,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  description TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_method payment_method NOT NULL,
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  vendor_name TEXT DEFAULT '',
  reference_number TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  recorded_by UUID REFERENCES public.profiles(id),
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category_id);
CREATE INDEX IF NOT EXISTS idx_expenses_account ON public.expenses(account_id);

-- ---------------------------------------------------------------------------
-- 11. BOOKING DOCUMENTS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL UNIQUE,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  document_type document_type NOT NULL DEFAULT 'other',
  notes TEXT DEFAULT '',
  uploaded_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_documents_booking ON public.booking_documents(booking_id);

-- ---------------------------------------------------------------------------
-- 12. AUDIT LOGS (Append-only) & NOTIFICATIONS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id),
  user_email TEXT DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  old_data JSONB,
  new_data JSONB,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'urgent')),
  related_entity_type TEXT,
  related_entity_id UUID,
  due_date DATE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications(is_read, created_at DESC);

-- ---------------------------------------------------------------------------
-- 13. DERIVED FINANCIAL VIEWS (Never trust manual totals!)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.booking_financial_summary AS
SELECT
  b.id AS booking_id,
  b.booking_number,
  b.total_payable,
  COALESCE(p.gross_received, 0) AS total_received,
  COALESCE(r.total_refunded, 0) AS total_refunded,
  COALESCE(p.gross_received, 0) - COALESCE(r.total_refunded, 0) AS net_received,
  b.total_payable - COALESCE(p.gross_received, 0) AS remaining_balance,
  CASE
    WHEN COALESCE(p.gross_received, 0) <= 0 THEN 'pending'
    WHEN COALESCE(p.gross_received, 0) < b.total_payable THEN 'partially_paid'
    WHEN COALESCE(p.gross_received, 0) = b.total_payable THEN 'paid'
    ELSE 'overpaid'
  END AS payment_status
FROM public.bookings b
LEFT JOIN (
  SELECT booking_id, SUM(amount) AS gross_received
  FROM public.payments
  GROUP BY booking_id
) p ON p.booking_id = b.id
LEFT JOIN (
  SELECT booking_id, SUM(amount) AS total_refunded
  FROM public.refunds
  GROUP BY booking_id
) r ON r.booking_id = b.id;

CREATE OR REPLACE VIEW public.account_balances_view AS
SELECT
  fa.id,
  fa.account_name,
  fa.account_type,
  fa.bank_name,
  fa.account_number_last4,
  fa.upi_id,
  fa.opening_balance,
  fa.is_active,
  fa.notes,
  fa.created_at,
  fa.updated_at,
  fa.opening_balance + COALESCE(SUM(
    CASE
      WHEN at.direction = 'credit' THEN at.amount
      WHEN at.direction = 'debit' THEN -at.amount
      ELSE 0
    END
  ), 0) AS current_balance
FROM public.financial_accounts fa
LEFT JOIN public.account_transactions at ON at.account_id = fa.id
GROUP BY fa.id;
