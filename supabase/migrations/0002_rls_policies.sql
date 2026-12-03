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
