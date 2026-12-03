// Database response helper types matching supabase/migrations/0001_initial_schema.sql
import type {
  AccountTransactionType,
  AccountType,
  BookingStatus,
  DocumentType,
  PaymentMethod,
  UserRole,
} from '@/types/domain';

export interface Database {
  public: {
    Enums: {
      user_role: UserRole;
      booking_status: BookingStatus;
      payment_method: PaymentMethod;
      account_type: AccountType;
      account_txn_type: AccountTransactionType;
      document_type: DocumentType;
    };
  };
}
