# Chaudhary की हवेली — Venue Booking & Business Management System

Internal Progressive Web Application (PWA) for managing offline venue bookings, event calendars, multi-installment payments, cash/bank/UPI accounts, refunds, operational expenses, printable PDF receipts, financial reports, and audit logs.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui primitives, React Router, React Hook Form, Zod, Recharts
- **Backend & DB:** Supabase (PostgreSQL, Auth, Row Level Security, Storage, Realtime, Edge Functions)
- **Exports & PWA:** `jspdf`, `jspdf-autotable`, `xlsx`, `vite-plugin-pwa`

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your Supabase project.
   *(If `.env` is omitted, the login screen offers an explicit **Demo Sandbox Mode** with local sample data to preview all screens.)*
3. Run development server:
   ```bash
   npm run dev
   ```
4. Run unit & integration tests:
   ```bash
   npm test
   ```
5. Build for production:
   ```bash
   npm run build
   ```

## Documentation

- [Database Schema & RPCs](documentation/DATABASE.md)
- [Security & RLS](documentation/SECURITY.md)
- [Deployment & Backup Guide](documentation/DEPLOYMENT.md)
