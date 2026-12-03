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
-- Chaudhary की हवेली — Venue Booking & Business Management System
-- Migration 0002: Role Helpers and Row Level Security (RLS) Policies

-- Helper functions for RLS (SECURITY DEFINER so they safely inspect profiles)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(allowed_roles user_role[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
      AND role = ANY(allowed_roles)
  );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- PROFILES
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Staff can view active profiles or self" ON public.profiles;
CREATE POLICY "Staff can view active profiles or self"
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

DROP POLICY IF EXISTS "Only super_admin can update profiles" ON public.profiles;
CREATE POLICY "Only super_admin can update profiles"
  ON public.profiles FOR UPDATE
  USING (public.has_any_role(ARRAY['super_admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin']::user_role[]));

-- ---------------------------------------------------------------------------
-- VENUE SETTINGS, EVENT TYPES, VENUE AREAS
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read venue_settings" ON public.venue_settings;
CREATE POLICY "Active staff can read venue_settings"
  ON public.venue_settings FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can manage venue_settings" ON public.venue_settings;
CREATE POLICY "Admins can manage venue_settings"
  ON public.venue_settings FOR ALL
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

DROP POLICY IF EXISTS "Active staff can read event_types" ON public.event_types;
CREATE POLICY "Active staff can read event_types"
  ON public.event_types FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can manage event_types" ON public.event_types;
CREATE POLICY "Admins can manage event_types"
  ON public.event_types FOR ALL
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

DROP POLICY IF EXISTS "Active staff can read venue_areas" ON public.venue_areas;
CREATE POLICY "Active staff can read venue_areas"
  ON public.venue_areas FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can manage venue_areas" ON public.venue_areas;
CREATE POLICY "Admins can manage venue_areas"
  ON public.venue_areas FOR ALL
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

-- ---------------------------------------------------------------------------
-- CUSTOMERS
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read customers" ON public.customers;
CREATE POLICY "Active staff can read customers"
  ON public.customers FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "All staff can create customers" ON public.customers;
CREATE POLICY "All staff can create customers"
  ON public.customers FOR INSERT
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins and managers can update customers" ON public.customers;
CREATE POLICY "Admins and managers can update customers"
  ON public.customers FOR UPDATE
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

-- ---------------------------------------------------------------------------
-- BOOKINGS, BOOKING AREAS, STATUS HISTORY, BLOCKED DATES
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read bookings" ON public.bookings;
CREATE POLICY "Active staff can read bookings"
  ON public.bookings FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Active staff can insert bookings" ON public.bookings;
CREATE POLICY "Active staff can insert bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins and managers can update bookings" ON public.bookings;
CREATE POLICY "Admins and managers can update bookings"
  ON public.bookings FOR UPDATE
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

DROP POLICY IF EXISTS "Active staff can read booking_areas" ON public.booking_areas;
CREATE POLICY "Active staff can read booking_areas"
  ON public.booking_areas FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Active staff can read status history" ON public.booking_status_history;
CREATE POLICY "Active staff can read status history"
  ON public.booking_status_history FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Active staff can read blocked_dates" ON public.blocked_dates;
CREATE POLICY "Active staff can read blocked_dates"
  ON public.blocked_dates FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can manage blocked_dates" ON public.blocked_dates;
CREATE POLICY "Admins can manage blocked_dates"
  ON public.blocked_dates FOR ALL
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

-- ---------------------------------------------------------------------------
-- FINANCIAL ACCOUNTS, TRANSFERS, TRANSACTIONS (Writes via Atomic RPCs!)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read financial_accounts" ON public.financial_accounts;
CREATE POLICY "Active staff can read financial_accounts"
  ON public.financial_accounts FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can manage financial_accounts" ON public.financial_accounts;
CREATE POLICY "Admins can manage financial_accounts"
  ON public.financial_accounts FOR ALL
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

DROP POLICY IF EXISTS "Authorized staff can read account_transfers" ON public.account_transfers;
CREATE POLICY "Authorized staff can read account_transfers"
  ON public.account_transfers FOR SELECT
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

DROP POLICY IF EXISTS "Authorized staff can read account_transactions" ON public.account_transactions;
CREATE POLICY "Authorized staff can read account_transactions"
  ON public.account_transactions FOR SELECT
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

-- ---------------------------------------------------------------------------
-- PAYMENTS, RECEIPTS, REFUNDS (Append-only; never direct UPDATE/DELETE)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read payments" ON public.payments;
CREATE POLICY "Active staff can read payments"
  ON public.payments FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Active staff can read receipts" ON public.receipts;
CREATE POLICY "Active staff can read receipts"
  ON public.receipts FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Authorized staff can read refunds" ON public.refunds;
CREATE POLICY "Authorized staff can read refunds"
  ON public.refunds FOR SELECT
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

-- ---------------------------------------------------------------------------
-- EXPENSE CATEGORIES & EXPENSES
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read expense_categories" ON public.expense_categories;
CREATE POLICY "Active staff can read expense_categories"
  ON public.expense_categories FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can manage expense_categories" ON public.expense_categories;
CREATE POLICY "Admins can manage expense_categories"
  ON public.expense_categories FOR ALL
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

DROP POLICY IF EXISTS "Admins and managers can read expenses" ON public.expenses;
CREATE POLICY "Admins and managers can read expenses"
  ON public.expenses FOR SELECT
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

DROP POLICY IF EXISTS "Admins can update expenses" ON public.expenses;
CREATE POLICY "Admins can update expenses"
  ON public.expenses FOR UPDATE
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

-- ---------------------------------------------------------------------------
-- BOOKING DOCUMENTS
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read booking_documents" ON public.booking_documents;
CREATE POLICY "Active staff can read booking_documents"
  ON public.booking_documents FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Authorized staff can insert booking_documents" ON public.booking_documents;
CREATE POLICY "Authorized staff can insert booking_documents"
  ON public.booking_documents FOR INSERT
  WITH CHECK (public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete booking_documents" ON public.booking_documents;
CREATE POLICY "Admins can delete booking_documents"
  ON public.booking_documents FOR DELETE
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

-- ---------------------------------------------------------------------------
-- AUDIT LOGS (Read-only for admins/managers; no client UPDATE or DELETE!)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins and managers can view audit_logs" ON public.audit_logs;
CREATE POLICY "Admins and managers can view audit_logs"
  ON public.audit_logs FOR SELECT
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]));

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Active staff can read notifications" ON public.notifications;
CREATE POLICY "Active staff can read notifications"
  ON public.notifications FOR SELECT
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "Active staff can mark notifications read" ON public.notifications;
CREATE POLICY "Active staff can mark notifications read"
  ON public.notifications FOR UPDATE
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());
-- Chaudhary की हवेली — Venue Booking & Business Management System
-- Migration 0003: Atomic Business Functions, Triggers, Availability & Audit Logging

-- ---------------------------------------------------------------------------
-- 1. GENERIC UPDATED_AT TRIGGER
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'venue_settings', 'customers', 'event_types',
    'venue_areas', 'bookings', 'financial_accounts',
    'expense_categories', 'expenses'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      t, t
    );
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. SAFE AUDIT LOG WRITER
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT,
  p_old_data JSONB DEFAULT NULL,
  p_new_data JSONB DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_email TEXT;
BEGIN
  SELECT email INTO v_email FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.audit_logs (
    user_id, user_email, action, entity_type, entity_id, old_data, new_data, metadata
  )
  VALUES (
    auth.uid(), COALESCE(v_email, 'system'), p_action, p_entity_type, p_entity_id,
    p_old_data, p_new_data, p_metadata
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- Allow authenticated active staff to record login audit event
CREATE OR REPLACE FUNCTION public.record_login_audit()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_staff() THEN
    RETURN;
  END IF;
  PERFORM public.write_audit_log(
    'USER_LOGIN',
    'profile',
    auth.uid()::TEXT,
    NULL,
    jsonb_build_object('logged_in_at', NOW()),
    '{}'::jsonb
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. NUMBER GENERATORS (Sequential, race-safe with advisory lock)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.next_booking_number(p_year INTEGER DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_max_seq INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('booking_seq_' || p_year::TEXT));
  SELECT COALESCE(booking_id_prefix, 'CHV') INTO v_prefix FROM public.venue_settings LIMIT 1;
  v_prefix := COALESCE(v_prefix, 'CHV');

  SELECT COALESCE(
    MAX((regexp_match(booking_number, '(\d+)$'))[1]::INTEGER),
    0
  )
  INTO v_max_seq
  FROM public.bookings
  WHERE booking_number LIKE v_prefix || '-' || p_year::TEXT || '-%';

  RETURN v_prefix || '-' || p_year::TEXT || '-' || LPAD((v_max_seq + 1)::TEXT, 4, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.next_sequence_number(p_prefix TEXT, p_table TEXT, p_column TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year TEXT := TO_CHAR(CURRENT_DATE, 'YYYY');
  v_max_seq INTEGER;
  v_sql TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_prefix || '_' || v_year));
  v_sql := format(
    'SELECT COALESCE(MAX((regexp_match(%I, ''(\d+)$''))[1]::INTEGER), 0) FROM public.%I WHERE %I LIKE $1',
    p_column, p_table, p_column
  );
  EXECUTE v_sql INTO v_max_seq USING p_prefix || '-' || v_year || '-%';
  RETURN p_prefix || '-' || v_year || '-' || LPAD((v_max_seq + 1)::TEXT, 4, '0');
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. BOOKING AVAILABILITY CHECK (Handles Complete Venue + Tentative Rules)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_booking_availability(
  p_event_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_venue_area_ids UUID[],
  p_exclude_booking_id UUID DEFAULT NULL
)
RETURNS TABLE (
  is_available BOOLEAN,
  conflict_type TEXT,
  conflict_reference TEXT,
  conflict_details TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tentative_blocks BOOLEAN := TRUE;
  v_includes_complete BOOLEAN := FALSE;
  v_blocking_statuses booking_status[];
BEGIN
  SELECT COALESCE(tentative_blocks_availability, TRUE)
  INTO v_tentative_blocks
  FROM public.venue_settings
  LIMIT 1;

  IF v_tentative_blocks THEN
    v_blocking_statuses := ARRAY['confirmed', 'tentative', 'on_hold']::booking_status[];
  ELSE
    v_blocking_statuses := ARRAY['confirmed']::booking_status[];
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.venue_areas
    WHERE id = ANY(p_venue_area_ids) AND is_complete_venue = TRUE
  ) INTO v_includes_complete;

  -- Check blocked dates
  RETURN QUERY
  SELECT
    FALSE AS is_available,
    'blocked_date'::TEXT AS conflict_type,
    va.name AS conflict_reference,
    'Area blocked on ' || bd.block_date::TEXT || ' (' || bd.reason || ')' AS conflict_details
  FROM public.blocked_dates bd
  JOIN public.venue_areas va ON va.id = bd.venue_area_id
  WHERE bd.block_date = p_event_date
    AND (bd.start_time < p_end_time AND bd.end_time > p_start_time)
    AND (
      v_includes_complete
      OR va.is_complete_venue = TRUE
      OR bd.venue_area_id = ANY(p_venue_area_ids)
    )
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  -- Check overlapping bookings (including complete venue mutual exclusion)
  RETURN QUERY
  SELECT
    FALSE AS is_available,
    'booking'::TEXT AS conflict_type,
    b.booking_number AS conflict_reference,
    b.booking_number || ' (' || b.event_name || ' - ' || va.name || ', ' ||
      TO_CHAR(b.start_time, 'HH24:MI') || '-' || TO_CHAR(b.end_time, 'HH24:MI') || ', status: ' || b.status::TEXT || ')' AS conflict_details
  FROM public.bookings b
  JOIN public.booking_areas ba ON ba.booking_id = b.id
  JOIN public.venue_areas va ON va.id = ba.venue_area_id
  WHERE b.event_date = p_event_date
    AND b.status = ANY(v_blocking_statuses)
    AND (p_exclude_booking_id IS NULL OR b.id <> p_exclude_booking_id)
    AND (b.start_time < p_end_time AND b.end_time > p_start_time)
    AND (
      v_includes_complete
      OR va.is_complete_venue = TRUE
      OR ba.venue_area_id = ANY(p_venue_area_ids)
    )
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT TRUE, NULL::TEXT, NULL::TEXT, NULL::TEXT;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. ATOMIC BOOKING CREATION & UPDATE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_customer_id UUID,
  p_event_type_id UUID,
  p_event_name TEXT,
  p_event_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_expected_guests INTEGER,
  p_status booking_status,
  p_booking_amount NUMERIC,
  p_discount_amount NUMERIC,
  p_additional_charges NUMERIC,
  p_venue_area_ids UUID[],
  p_registration_date DATE DEFAULT CURRENT_DATE,
  p_additional_requirements TEXT DEFAULT '',
  p_internal_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking_id UUID;
  v_booking_number TEXT;
  v_avail RECORD;
  v_area_id UUID;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Unauthorized: inactive or unauthenticated user';
  END IF;

  IF p_venue_area_ids IS NULL OR array_length(p_venue_area_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'At least one venue area must be selected';
  END IF;

  -- Serialize availability checks per date
  PERFORM pg_advisory_xact_lock(hashtext('booking_date_' || p_event_date::TEXT));

  IF p_status IN ('confirmed', 'tentative', 'on_hold') THEN
    SELECT * INTO v_avail
    FROM public.check_booking_availability(p_event_date, p_start_time, p_end_time, p_venue_area_ids, NULL);

    IF NOT COALESCE(v_avail.is_available, TRUE) THEN
      RAISE EXCEPTION 'Booking conflict detected: %', v_avail.conflict_details;
    END IF;
  END IF;

  v_booking_number := public.next_booking_number(EXTRACT(YEAR FROM p_event_date)::INTEGER);

  INSERT INTO public.bookings (
    booking_number, customer_id, registration_date, event_type_id,
    event_name, event_date, start_time, end_time, expected_guests,
    status, booking_amount, discount_amount, additional_charges,
    additional_requirements, internal_notes, created_by, updated_by
  )
  VALUES (
    v_booking_number, p_customer_id, p_registration_date, p_event_type_id,
    p_event_name, p_event_date, p_start_time, p_end_time, p_expected_guests,
    p_status, p_booking_amount, p_discount_amount, p_additional_charges,
    COALESCE(p_additional_requirements, ''), COALESCE(p_internal_notes, ''),
    auth.uid(), auth.uid()
  )
  RETURNING id INTO v_booking_id;

  FOREACH v_area_id IN ARRAY p_venue_area_ids LOOP
    INSERT INTO public.booking_areas (booking_id, venue_area_id)
    VALUES (v_booking_id, v_area_id);
  END LOOP;

  INSERT INTO public.booking_status_history (booking_id, old_status, new_status, reason, changed_by)
  VALUES (v_booking_id, NULL, p_status, 'Initial booking created', auth.uid());

  PERFORM public.write_audit_log(
    'BOOKING_CREATED',
    'booking',
    v_booking_id::TEXT,
    NULL,
    jsonb_build_object('booking_number', v_booking_number, 'status', p_status, 'event_date', p_event_date, 'booking_amount', p_booking_amount),
    '{}'::jsonb
  );

  RETURN jsonb_build_object('id', v_booking_id, 'booking_number', v_booking_number);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_booking_atomic(
  p_booking_id UUID,
  p_event_type_id UUID,
  p_event_name TEXT,
  p_event_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_expected_guests INTEGER,
  p_status booking_status,
  p_booking_amount NUMERIC,
  p_discount_amount NUMERIC,
  p_additional_charges NUMERIC,
  p_venue_area_ids UUID[],
  p_additional_requirements TEXT DEFAULT '',
  p_internal_notes TEXT DEFAULT '',
  p_status_reason TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old public.bookings%ROWTYPE;
  v_avail RECORD;
  v_area_id UUID;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'admin', 'manager']::user_role[]) THEN
    RAISE EXCEPTION 'Unauthorized: only Admin or Manager can update bookings';
  END IF;

  SELECT * INTO v_old FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('booking_date_' || p_event_date::TEXT));

  IF p_status IN ('confirmed', 'tentative', 'on_hold') THEN
    SELECT * INTO v_avail
    FROM public.check_booking_availability(p_event_date, p_start_time, p_end_time, p_venue_area_ids, p_booking_id);

    IF NOT COALESCE(v_avail.is_available, TRUE) THEN
      RAISE EXCEPTION 'Booking conflict detected: %', v_avail.conflict_details;
    END IF;
  END IF;

  UPDATE public.bookings
  SET
    event_type_id = p_event_type_id,
    event_name = p_event_name,
    event_date = p_event_date,
    start_time = p_start_time,
    end_time = p_end_time,
    expected_guests = p_expected_guests,
    status = p_status,
    booking_amount = p_booking_amount,
    discount_amount = p_discount_amount,
    additional_charges = p_additional_charges,
    additional_requirements = COALESCE(p_additional_requirements, ''),
    internal_notes = COALESCE(p_internal_notes, ''),
    updated_by = auth.uid()
  WHERE id = p_booking_id;

  DELETE FROM public.booking_areas WHERE booking_id = p_booking_id;
  FOREACH v_area_id IN ARRAY p_venue_area_ids LOOP
    INSERT INTO public.booking_areas (booking_id, venue_area_id)
    VALUES (p_booking_id, v_area_id);
  END LOOP;

  IF v_old.status <> p_status THEN
    INSERT INTO public.booking_status_history (booking_id, old_status, new_status, reason, changed_by)
    VALUES (p_booking_id, v_old.status, p_status, COALESCE(NULLIF(p_status_reason, ''), 'Status updated'), auth.uid());
  END IF;

  PERFORM public.write_audit_log(
    CASE WHEN p_status = 'cancelled' AND v_old.status <> 'cancelled' THEN 'BOOKING_CANCELLED' ELSE 'BOOKING_UPDATED' END,
    'booking',
    p_booking_id::TEXT,
    jsonb_build_object('status', v_old.status, 'event_date', v_old.event_date, 'booking_amount', v_old.booking_amount),
    jsonb_build_object('status', p_status, 'event_date', p_event_date, 'booking_amount', p_booking_amount, 'reason', p_status_reason),
    '{}'::jsonb
  );

  RETURN jsonb_build_object('id', p_booking_id, 'booking_number', v_old.booking_number);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. ATOMIC PAYMENT RECORDING & REVERSAL
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_payment_atomic(
  p_booking_id UUID,
  p_payment_date DATE,
  p_amount NUMERIC,
  p_payment_method payment_method,
  p_account_id UUID,
  p_transaction_reference TEXT DEFAULT '',
  p_notes TEXT DEFAULT '',
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.payments%ROWTYPE;
  v_booking RECORD;
  v_customer RECORD;
  v_venue RECORD;
  v_prev_received NUMERIC(12, 2);
  v_receipt_prefix TEXT;
  v_receipt_number TEXT;
  v_payment_id UUID;
  v_snapshot JSONB;
BEGIN
  IF NOT public.is_active_staff() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  -- Idempotency check to prevent duplicate submissions
  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    SELECT * INTO v_existing FROM public.payments WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'payment_id', v_existing.id,
        'receipt_number', v_existing.receipt_number,
        'duplicate', TRUE
      );
    END IF;
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.financial_accounts WHERE id = p_account_id AND is_active = TRUE) THEN
    RAISE EXCEPTION 'Receiving account is inactive or missing';
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_prev_received
  FROM public.payments WHERE booking_id = p_booking_id;

  SELECT * INTO v_customer FROM public.customers WHERE id = v_booking.customer_id;
  SELECT * INTO v_venue FROM public.venue_settings LIMIT 1;

  v_receipt_prefix := COALESCE(v_venue.receipt_prefix, 'RCP');
  v_receipt_number := public.next_sequence_number(v_receipt_prefix, 'payments', 'receipt_number');

  INSERT INTO public.payments (
    receipt_number, booking_id, customer_id, payment_date, amount,
    payment_method, account_id, transaction_reference, notes,
    is_reversal, idempotency_key, recorded_by
  )
  VALUES (
    v_receipt_number, p_booking_id, v_booking.customer_id, p_payment_date, p_amount,
    p_payment_method, p_account_id, COALESCE(p_transaction_reference, ''), COALESCE(p_notes, ''),
    FALSE, NULLIF(p_idempotency_key, ''), auth.uid()
  )
  RETURNING id INTO v_payment_id;

  INSERT INTO public.account_transactions (
    account_id, transaction_date, transaction_type, direction,
    amount, reference_id, description, created_by
  )
  VALUES (
    p_account_id, p_payment_date, 'payment_in', 'credit',
    p_amount, v_payment_id,
    'Payment ' || v_receipt_number || ' for ' || v_booking.booking_number,
    auth.uid()
  );

  v_snapshot := jsonb_build_object(
    'receipt_number', v_receipt_number,
    'receipt_date', p_payment_date,
    'venue_name', COALESCE(v_venue.venue_name, 'Chaudhary की हवेली'),
    'venue_address', COALESCE(v_venue.address, ''),
    'venue_phone', COALESCE(v_venue.phone, ''),
    'booking_number', v_booking.booking_number,
    'event_name', v_booking.event_name,
    'event_date', v_booking.event_date,
    'customer_name', v_customer.full_name,
    'customer_mobile', v_customer.mobile,
    'total_payable', v_booking.total_payable,
    'previous_received', v_prev_received,
    'current_payment', p_amount,
    'remaining_balance', v_booking.total_payable - (v_prev_received + p_amount),
    'payment_method', p_payment_method,
    'transaction_reference', COALESCE(p_transaction_reference, '')
  );

  INSERT INTO public.receipts (
    receipt_number, payment_id, booking_id, receipt_date, snapshot_json, generated_by
  )
  VALUES (
    v_receipt_number, v_payment_id, p_booking_id, p_payment_date, v_snapshot, auth.uid()
  );

  PERFORM public.write_audit_log(
    'PAYMENT_CREATED',
    'payment',
    v_payment_id::TEXT,
    NULL,
    jsonb_build_object('receipt_number', v_receipt_number, 'booking_number', v_booking.booking_number, 'amount', p_amount, 'method', p_payment_method),
    '{}'::jsonb
  );

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'receipt_number', v_receipt_number,
    'duplicate', FALSE
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reverse_payment_atomic(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orig public.payments%ROWTYPE;
  v_rev_number TEXT;
  v_rev_id UUID;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]) THEN
    RAISE EXCEPTION 'Unauthorized: only Super Admin or Admin can reverse payments';
  END IF;

  IF p_reason IS NULL OR LENGTH(TRIM(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A reversal reason is required';
  END IF;

  SELECT * INTO v_orig FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original payment not found';
  END IF;

  IF v_orig.is_reversal THEN
    RAISE EXCEPTION 'Cannot reverse a reversal entry';
  END IF;

  IF EXISTS (SELECT 1 FROM public.payments WHERE reversed_payment_id = p_payment_id AND is_reversal = TRUE) THEN
    RAISE EXCEPTION 'This payment has already been reversed';
  END IF;

  v_rev_number := public.next_sequence_number('REV', 'payments', 'receipt_number');

  INSERT INTO public.payments (
    receipt_number, booking_id, customer_id, payment_date, amount,
    payment_method, account_id, transaction_reference, notes,
    is_reversal, reversed_payment_id, reversal_reason, recorded_by
  )
  VALUES (
    v_rev_number, v_orig.booking_id, v_orig.customer_id, CURRENT_DATE, -v_orig.amount,
    v_orig.payment_method, v_orig.account_id, v_orig.transaction_reference,
    'Reversal of ' || v_orig.receipt_number,
    TRUE, v_orig.id, TRIM(p_reason), auth.uid()
  )
  RETURNING id INTO v_rev_id;

  INSERT INTO public.account_transactions (
    account_id, transaction_date, transaction_type, direction,
    amount, reference_id, description, created_by
  )
  VALUES (
    v_orig.account_id, CURRENT_DATE, 'payment_reversal', 'debit',
    v_orig.amount, v_rev_id,
    'Payment reversal ' || v_rev_number || ' for ' || v_orig.receipt_number || ': ' || TRIM(p_reason),
    auth.uid()
  );

  PERFORM public.write_audit_log(
    'PAYMENT_REVERSED',
    'payment',
    v_orig.id::TEXT,
    jsonb_build_object('receipt_number', v_orig.receipt_number, 'amount', v_orig.amount),
    jsonb_build_object('reversal_id', v_rev_id, 'reversal_number', v_rev_number, 'reason', TRIM(p_reason)),
    '{}'::jsonb
  );

  RETURN jsonb_build_object('reversal_id', v_rev_id, 'reversal_number', v_rev_number);
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. ATOMIC REFUND, ACCOUNT TRANSFER, AND EXPENSE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_refund_atomic(
  p_booking_id UUID,
  p_refund_date DATE,
  p_amount NUMERIC,
  p_refund_method payment_method,
  p_account_id UUID,
  p_reason TEXT,
  p_reference_number TEXT DEFAULT '',
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_net_received NUMERIC(12, 2);
  v_refund_number TEXT;
  v_refund_id UUID;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]) THEN
    RAISE EXCEPTION 'Unauthorized: only Super Admin or Admin can authorize refunds';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be positive';
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  SELECT COALESCE(net_received, 0) INTO v_net_received
  FROM public.booking_financial_summary WHERE booking_id = p_booking_id;

  IF p_amount > v_net_received THEN
    RAISE EXCEPTION 'Refund amount (%) exceeds net collected amount (%)', p_amount, v_net_received;
  END IF;

  v_refund_number := public.next_sequence_number('RFD', 'refunds', 'refund_number');

  INSERT INTO public.refunds (
    refund_number, booking_id, customer_id, refund_date, amount,
    refund_method, account_id, reason, reference_number, idempotency_key, authorized_by
  )
  VALUES (
    v_refund_number, p_booking_id, v_booking.customer_id, p_refund_date, p_amount,
    p_refund_method, p_account_id, TRIM(p_reason), COALESCE(p_reference_number, ''),
    NULLIF(p_idempotency_key, ''), auth.uid()
  )
  RETURNING id INTO v_refund_id;

  INSERT INTO public.account_transactions (
    account_id, transaction_date, transaction_type, direction,
    amount, reference_id, description, created_by
  )
  VALUES (
    p_account_id, p_refund_date, 'refund_out', 'debit',
    p_amount, v_refund_id,
    'Refund ' || v_refund_number || ' for ' || v_booking.booking_number,
    auth.uid()
  );

  PERFORM public.write_audit_log(
    'REFUND_CREATED',
    'refund',
    v_refund_id::TEXT,
    NULL,
    jsonb_build_object('refund_number', v_refund_number, 'booking_number', v_booking.booking_number, 'amount', p_amount, 'reason', p_reason),
    '{}'::jsonb
  );

  RETURN jsonb_build_object('refund_id', v_refund_id, 'refund_number', v_refund_number);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_account_transfer_atomic(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount NUMERIC,
  p_transfer_date DATE,
  p_reference_number TEXT DEFAULT '',
  p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transfer_number TEXT;
  v_transfer_id UUID;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]) THEN
    RAISE EXCEPTION 'Unauthorized: only Super Admin or Admin can transfer funds';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Source and destination accounts must differ';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be positive';
  END IF;

  v_transfer_number := public.next_sequence_number('TRF', 'account_transfers', 'transfer_number');

  INSERT INTO public.account_transfers (
    transfer_number, from_account_id, to_account_id, amount,
    transfer_date, reference_number, notes, created_by
  )
  VALUES (
    v_transfer_number, p_from_account_id, p_to_account_id, p_amount,
    p_transfer_date, COALESCE(p_reference_number, ''), COALESCE(p_notes, ''), auth.uid()
  )
  RETURNING id INTO v_transfer_id;

  -- Paired debit + credit so internal transfers never create artificial income
  INSERT INTO public.account_transactions (
    account_id, transaction_date, transaction_type, direction,
    amount, reference_id, transfer_group_id, description, created_by
  )
  VALUES
    (p_from_account_id, p_transfer_date, 'transfer_out', 'debit', p_amount, v_transfer_id, v_transfer_id, 'Internal transfer out ' || v_transfer_number, auth.uid()),
    (p_to_account_id, p_transfer_date, 'transfer_in', 'credit', p_amount, v_transfer_id, v_transfer_id, 'Internal transfer in ' || v_transfer_number, auth.uid());

  PERFORM public.write_audit_log(
    'ACCOUNT_TRANSFER',
    'account_transfer',
    v_transfer_id::TEXT,
    NULL,
    jsonb_build_object('transfer_number', v_transfer_number, 'from', p_from_account_id, 'to', p_to_account_id, 'amount', p_amount),
    '{}'::jsonb
  );

  RETURN jsonb_build_object('transfer_id', v_transfer_id, 'transfer_number', v_transfer_number);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_expense_atomic(
  p_expense_date DATE,
  p_category_id UUID,
  p_description TEXT,
  p_amount NUMERIC,
  p_payment_method payment_method,
  p_account_id UUID,
  p_vendor_name TEXT DEFAULT '',
  p_reference_number TEXT DEFAULT '',
  p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expense_number TEXT;
  v_expense_id UUID;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]) THEN
    RAISE EXCEPTION 'Unauthorized: only Super Admin or Admin can record expenses';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Expense amount must be positive';
  END IF;

  v_expense_number := public.next_sequence_number('EXP', 'expenses', 'expense_number');

  INSERT INTO public.expenses (
    expense_number, expense_date, category_id, description, amount,
    payment_method, account_id, vendor_name, reference_number, notes,
    recorded_by, updated_by
  )
  VALUES (
    v_expense_number, p_expense_date, p_category_id, TRIM(p_description), p_amount,
    p_payment_method, p_account_id, COALESCE(p_vendor_name, ''), COALESCE(p_reference_number, ''), COALESCE(p_notes, ''),
    auth.uid(), auth.uid()
  )
  RETURNING id INTO v_expense_id;

  INSERT INTO public.account_transactions (
    account_id, transaction_date, transaction_type, direction,
    amount, reference_id, description, created_by
  )
  VALUES (
    p_account_id, p_expense_date, 'expense_out', 'debit',
    p_amount, v_expense_id,
    'Expense ' || v_expense_number || ': ' || TRIM(p_description),
    auth.uid()
  );

  PERFORM public.write_audit_log(
    'EXPENSE_CREATED',
    'expense',
    v_expense_id::TEXT,
    NULL,
    jsonb_build_object('expense_number', v_expense_number, 'amount', p_amount, 'description', p_description),
    '{}'::jsonb
  );

  RETURN jsonb_build_object('expense_id', v_expense_id, 'expense_number', v_expense_number);
END;
$$;
-- Chaudhary की हवेली — Venue Booking & Business Management System
-- Migration 0004: Private Storage Bucket & Realtime Publication

-- Create private bucket for booking documents (agreements, payment proofs, IDs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'booking-documents',
  'booking-documents',
  FALSE,
  10485760, -- 10 MB per document
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies for private booking-documents bucket
DROP POLICY IF EXISTS "Active staff can view booking documents" ON storage.objects;
CREATE POLICY "Active staff can view booking documents"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'booking-documents' AND public.is_active_staff());

DROP POLICY IF EXISTS "Active staff can upload booking documents" ON storage.objects;
CREATE POLICY "Active staff can upload booking documents"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'booking-documents' AND public.is_active_staff());

DROP POLICY IF EXISTS "Admins can delete booking documents" ON storage.objects;
CREATE POLICY "Admins can delete booking documents"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'booking-documents' AND public.has_any_role(ARRAY['super_admin', 'admin']::user_role[]));

-- Enable Realtime on operational tables for cross-device synchronization
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE
    public.bookings,
    public.payments,
    public.refunds,
    public.expenses,
    public.account_transactions,
    public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
-- Chaudhary की हवेली — Venue Booking & Business Management System
-- Initial Seed Data: Default Event Types, Venue Areas, Financial Accounts, Expense Categories, Venue Settings

INSERT INTO public.venue_settings (
  venue_name,
  tagline,
  address,
  city,
  state,
  pin_code,
  phone,
  email,
  booking_id_prefix,
  receipt_prefix,
  default_currency,
  tentative_blocks_availability
)
SELECT
  'Chaudhary की हवेली',
  'Marriage Hall, Banquet & Grand Celebration Venue',
  'Main Highway Road, Near Bus Stand',
  'Jaipur',
  'Rajasthan',
  '302001',
  '+91 98290 00001',
  'management@chaudharykihaveli.in',
  'CHV',
  'RCP',
  'INR',
  TRUE
WHERE NOT EXISTS (SELECT 1 FROM public.venue_settings);

-- Default Event Categories
INSERT INTO public.event_types (name, description, sort_order) VALUES
  ('Marriage', 'Full wedding ceremony and celebrations', 1),
  ('Reception', 'Wedding reception dinner and celebration', 2),
  ('Engagement', 'Sagai / Engagement ceremony', 3),
  ('Ring Ceremony', 'Ring exchange and family gathering', 4),
  ('Birthday', 'Birthday party celebration', 5),
  ('Anniversary', 'Wedding anniversary celebration', 6),
  ('Corporate Event', 'Conferences, seminars, and corporate meets', 7),
  ('Religious Function', 'Katha, Bhajan Sandhya, Satsang, or Puja', 8),
  ('Other', 'Other social or private event', 99)
ON CONFLICT (name) DO NOTHING;

-- Default Venue Areas
INSERT INTO public.venue_areas (name, code, is_complete_venue, capacity, base_rate, description) VALUES
  ('Complete Venue', 'COMPLETE', TRUE, 1500, 250000, 'Entire Chaudhary की हवेली property including Main Hall, Lawn, and Dining Area'),
  ('Main Hall', 'HALL', FALSE, 600, 120000, 'Air-conditioned grand banquet hall with stage'),
  ('Lawn', 'LAWN', FALSE, 800, 110000, 'Open-air landscaped wedding lawn with lighting setup'),
  ('Dining Area', 'DINING', FALSE, 400, 50000, 'Dedicated covered catering and dining pavilion')
ON CONFLICT (code) DO NOTHING;

-- Default Financial Accounts
INSERT INTO public.financial_accounts (account_name, account_type, bank_name, account_number_last4, upi_id, opening_balance, notes) VALUES
  ('Cash in Hand', 'cash', '', '', '', 0, 'Primary physical cash drawer at venue office'),
  ('Bank Account 1', 'bank', 'State Bank of India', '4321', '', 0, 'Primary current business bank account'),
  ('UPI Account 1', 'upi', 'HDFC Bank', '8876', 'chaudharyhaveli@hdfcbank', 0, 'Primary venue UPI QR receiving account')
ON CONFLICT (account_name) DO NOTHING;

-- Default Expense Categories
INSERT INTO public.expense_categories (name, description) VALUES
  ('Staff Salary', 'Permanent and event-based staff wages'),
  ('Electricity', 'Grid power bills and DG diesel fuel'),
  ('Water Supply', 'Water tankers and municipal supply'),
  ('Cleaning', 'Housekeeping, sanitation, and waste disposal'),
  ('Decoration', 'Flowers, pandal, stage, and lighting supplies'),
  ('Maintenance', 'Routine property upkeep and gardening'),
  ('Repairs', 'Electrical, plumbing, and AC repairs'),
  ('Marketing', 'Banners, printing, and local promotions'),
  ('Transportation', 'Logistics, loading, and local transport'),
  ('Other Expenses', 'Miscellaneous operational expenses')
ON CONFLICT (name) DO NOTHING;

-- ===========================================================================
-- FIRST SUPER ADMIN PROVISIONING (Run in Supabase SQL Editor after creating
-- your first user in Authentication -> Users -> Add user with email/password)
-- Replace 'owner@chaudharykihaveli.in' with the email you created:
--
-- INSERT INTO public.profiles (id, full_name, email, phone, role, is_active)
-- SELECT id, 'Chaudhary Owner', email, '+91 98290 00001', 'super_admin', TRUE
-- FROM auth.users
-- WHERE email = 'owner@chaudharykihaveli.in'
-- ON CONFLICT (id) DO UPDATE SET role = 'super_admin', is_active = TRUE;
-- ===========================================================================
