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
