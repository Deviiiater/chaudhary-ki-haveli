# Deployment & Backup Guide — Chaudhary की हवेली

## 1. Supabase Setup (Free Tier)

1. Create a new Supabase project at https://supabase.com.
2. In **Authentication → Providers → Email**, turn **OFF** "Allow new users to sign up" so public registration is disabled.
3. Run the migrations in order in the Supabase **SQL Editor** (or via Supabase CLI `supabase db push`):
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
   - `supabase/migrations/0003_functions_and_triggers.sql`
   - `supabase/migrations/0004_storage_and_realtime.sql`
   - `supabase/seed.sql`
4. Create your first owner account under **Authentication → Users → Add user**, copy the User UUID, and insert their `super_admin` row into `public.profiles` (template at the bottom of `supabase/seed.sql`).
5. Deploy the staff management Edge Function:
   ```bash
   supabase functions deploy manage-staff
   ```

## 2. Vercel Frontend Deployment (Free Tier)

1. Push the repository to a private GitHub repository.
2. Import the repository into Vercel (Framework Preset: **Vite**).
3. Add Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. Add your Vercel URL under Supabase **Authentication → URL Configuration → Redirect URLs** (e.g., `https://your-app.vercel.app/**`) for password reset links.

## 3. PWA Installation

- **Windows Laptop (Edge/Chrome):** Open the deployed URL and click the **Install App** icon in the address bar.
- **Android Mobile (Chrome):** Tap **Menu (⋮) → Install app / Add to Home screen**.

## 4. Backup & Recovery Strategy

Free-tier Supabase does not include automated daily PITR backups. Follow this operational policy:
1. Every Sunday, the Super Admin opens **Settings & Backup** and downloads both:
   - **Full JSON Snapshot Backup**
   - **Multi-Sheet Excel Workbook**
2. Store backups in two independent locations (e.g., owner's Google Drive + external USB/laptop folder).
3. Periodically export raw PostgreSQL dumps using `pg_dump` against the Supabase direct connection string if needed.
