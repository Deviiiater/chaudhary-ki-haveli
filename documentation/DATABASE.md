# Database Architecture — Chaudhary की हवेली

## Overview

The PostgreSQL database (hosted on Supabase) enforces referential integrity, atomic financial transactions, derived balances, and Row Level Security across all modules.

## Tables

| Table | Purpose |
| --- | --- |
| `profiles` | Staff identities linked to `auth.users`, role (`super_admin`, `admin`, `manager`, `operator`), and `is_active` |
| `venue_settings` | Venue branding, ID prefixes (`CHV`, `RCP`), availability rules, and receipt terms |
| `customers` | Customer directory with unique `mobile` constraint and masked optional ID fields |
| `event_types` | Configurable event categories (Marriage, Reception, Engagement, etc.) |
| `venue_areas` | Configurable spaces (`Complete Venue`, `Main Hall`, `Lawn`, `Dining Area`) |
| `bookings` | Event schedule, guest count, status, pricing, and generated `total_payable` |
| `booking_areas` | Many-to-many mapping between bookings and reserved venue areas |
| `booking_status_history` | Immutable log of booking status transitions |
| `blocked_dates` | Management / maintenance blocked slots per venue area |
| `financial_accounts` | Cash, Bank, and UPI receiving accounts with opening balances |
| `account_transfers` | Internal movements between accounts (never counted as income) |
| `account_transactions` | Append-only credit/debit ledger per account |
| `payments` | Installment receipts and negative reversal entries (with `idempotency_key`) |
| `receipts` | Point-in-time receipt snapshots generated upon payment confirmation |
| `refunds` | Customer refund records (separate from payment deletions) |
| `expense_categories` | Configurable operating expense categories |
| `expenses` | Business expenditure records linked to paid-from accounts |
| `booking_documents` | Metadata for private files stored in Supabase Storage (`booking-documents`) |
| `audit_logs` | Immutable activity trail written by `SECURITY DEFINER` RPCs |
| `notifications` | System notifications |

## Views & Atomic RPCs

- `booking_financial_summary`: Derives `total_received`, `total_refunded`, `net_received`, `remaining_balance`, and `payment_status` directly from `payments` and `refunds`.
- `account_balances_view`: Derives `current_balance` directly from `opening_balance + SUM(account_transactions)`.
- `check_booking_availability`: Prevents overlapping confirmed/tentative bookings, enforces Complete Venue mutual exclusion, and checks `blocked_dates`.
- `create_booking_atomic`, `update_booking_atomic`, `record_payment_atomic`, `reverse_payment_atomic`, `create_refund_atomic`, `create_account_transfer_atomic`, `record_expense_atomic`: Execute all multi-table financial and audit writes inside single PostgreSQL transactions.
