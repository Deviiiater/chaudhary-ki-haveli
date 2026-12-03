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
