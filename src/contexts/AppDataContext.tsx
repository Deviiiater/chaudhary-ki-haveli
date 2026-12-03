import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';
import { fetchWorkspaceData, type FullWorkspaceData } from '@/services/dataService';
import { createDemoStore } from '@/services/demoSeed';
import type { NotificationItem } from '@/types/domain';
import { formatINR, todayISO } from '@/utils/formatters';
import { useAuth } from './AuthContext';

interface AppDataContextValue extends FullWorkspaceData {
  loadingData: boolean;
  isOnline: boolean;
  lastSyncedAt: string | null;
  computedReminders: NotificationItem[];
  refresh: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const emptyFallback = createDemoStore();

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const { user, isDemoMode } = useAuth();
  const [data, setData] = useState<FullWorkspaceData>({
    venueSettings: emptyFallback.venueSettings,
    eventTypes: [],
    venueAreas: [],
    customers: [],
    bookings: [],
    blockedDates: [],
    accounts: [],
    transfers: [],
    accountTransactions: [],
    payments: [],
    receipts: [],
    refunds: [],
    expenseCategories: [],
    expenses: [],
    auditLogs: [],
    profiles: [],
    notifications: [],
  });
  const [loadingData, setLoadingData] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const result = await fetchWorkspaceData(isDemoMode, user.role);
      setData(result);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      console.error('Failed loading workspace data:', err);
    } finally {
      setLoadingData(false);
    }
  }, [user, isDemoMode]);

  useEffect(() => {
    if (user) {
      void refresh();
    }
  }, [user, refresh]);

  // Connectivity tracking & auto-sync when internet returns (PWA SRS 2.5)
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (user) void refresh();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [user, refresh]);

  // Real-time synchronization across devices via Supabase Realtime
  useEffect(() => {
    if (!user || isDemoMode || !isSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel('haveli-realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'refunds' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'account_transactions' }, () => void refresh())
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [user, isDemoMode, refresh]);

  // Derive live internal reminders (upcoming events, pending payments, overdue balances)
  const computedReminders = useMemo<NotificationItem[]>(() => {
    const today = todayISO();
    const inSevenDays = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const items: NotificationItem[] = [];

    for (const b of data.bookings) {
      if (b.status === 'cancelled' || b.status === 'completed') continue;

      if (b.event_date >= today && b.event_date <= inSevenDays) {
        items.push({
          id: `rem-evt-${b.id}`,
          type: 'upcoming_event',
          title: `Upcoming Event: ${b.event_name}`,
          message: `${b.booking_number} on ${b.event_date} (${b.customer?.full_name || 'Customer'})`,
          severity: b.event_date === today ? 'urgent' : 'info',
          related_entity_type: 'booking',
          related_entity_id: b.id,
          due_date: b.event_date,
          is_read: false,
          created_at: b.updated_at,
        });
      }

      if (b.financials.remaining_balance > 0) {
        const isPastOrSoon = b.event_date <= inSevenDays;
        items.push({
          id: `rem-bal-${b.id}`,
          type: b.event_date < today ? 'overdue_balance' : 'pending_payment',
          title:
            b.event_date < today
              ? `Overdue Balance: ${b.booking_number}`
              : `Pending Balance: ${b.booking_number}`,
          message: `${b.customer?.full_name || 'Customer'} owes ${formatINR(b.financials.remaining_balance)}`,
          severity: b.event_date < today ? 'urgent' : isPastOrSoon ? 'warning' : 'info',
          related_entity_type: 'booking',
          related_entity_id: b.id,
          due_date: b.event_date,
          is_read: false,
          created_at: b.updated_at,
        });
      }

      if (b.status === 'tentative' && b.event_date <= inSevenDays) {
        items.push({
          id: `rem-tent-${b.id}`,
          type: 'attention',
          title: `Tentative Booking Needs Confirmation`,
          message: `${b.booking_number} (${b.event_name}) is still tentative for ${b.event_date}`,
          severity: 'warning',
          related_entity_type: 'booking',
          related_entity_id: b.id,
          due_date: b.event_date,
          is_read: false,
          created_at: b.updated_at,
        });
      }
    }

    return items.sort((a, b) => {
      const rank = { urgent: 0, warning: 1, info: 2 };
      return rank[a.severity] - rank[b.severity];
    });
  }, [data.bookings]);

  return (
    <AppDataContext.Provider
      value={{
        ...data,
        loadingData,
        isOnline,
        lastSyncedAt,
        computedReminders,
        refresh,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
