# Security Architecture — Chaudhary की हवेली

## Core Security Controls

1. **Authentication & Disabled Public Registration**
   - Staff sign in via Supabase Auth email + password.
   - Disable "Enable email signups" in Supabase Dashboard → Authentication → Providers → Email.
   - First `super_admin` is provisioned manually via SQL Editor (`supabase/seed.sql`).
   - Additional staff accounts are created exclusively by `super_admin` via the `manage-staff` Edge Function (`supabase/functions/manage-staff/index.ts`), which holds `SUPABASE_SERVICE_ROLE_KEY` strictly on the server side.

2. **Row Level Security (RLS)**
   - RLS is enabled on all 20 tables (`supabase/migrations/0002_rls_policies.sql`).
   - Inactive profiles (`is_active = false`) are immediately denied by `public.is_active_staff()`.
   - `payments`, `refunds`, `account_transactions`, `account_transfers`, and `audit_logs` have no client-side `UPDATE` or `DELETE` policies — all financial mutations go through validated `SECURITY DEFINER` RPCs.

3. **Private Document Storage**
   - Bucket `booking-documents` is private (`public = false`).
   - Access requires active staff authentication and uses short-lived signed URLs (`120s`).

4. **Frontend Safety**
   - Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are used in the frontend.
   - Input validation is enforced client-side with Zod and server-side with PostgreSQL constraints and RPC checks.
