import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CreditCard,
  FileCheck2,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptIndianRupee,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  UserSquare2,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { canPerform, ROLE_LABELS, type PermissionAction } from '@/utils/permissions';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionAction;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Bookings', to: '/bookings', icon: FileCheck2 },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays },
  { label: 'Customers', to: '/customers', icon: UserSquare2 },
  { label: 'Payments & Refunds', to: '/payments', icon: CreditCard },
  { label: 'Cash & Accounts', to: '/accounts', icon: Landmark, permission: 'view_expenses' },
  { label: 'Expenses', to: '/expenses', icon: ReceiptIndianRupee, permission: 'view_expenses' },
  { label: 'Reports', to: '/reports', icon: BarChart3, permission: 'view_reports' },
  { label: 'Audit Logs', to: '/audit-logs', icon: ShieldCheck, permission: 'view_audit_logs' },
  { label: 'Staff & Roles', to: '/users', icon: Users, permission: 'manage_users' },
  { label: 'Settings & Backup', to: '/settings', icon: Settings, permission: 'manage_settings' },
];

export function AppLayout() {
  const { user, isDemoMode, signOut } = useAuth();
  const { venueSettings, isOnline, computedReminders, loadingData, refresh } = useAppData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.permission || canPerform(user?.role, item.permission)
  );

  const urgentCount = computedReminders.filter((r) => r.severity === 'urgent').length;

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-hidden bg-background">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r bg-haveli-maroon text-white lg:flex">
        <div className="flex items-center gap-3 border-b border-white/15 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-haveli-gold/60 bg-haveli-maroon-dark text-haveli-gold">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-base font-bold tracking-wide text-haveli-gold-light">
              {venueSettings.venue_name}
            </p>
            <p className="truncate text-[11px] text-white/70">Venue Business Suite</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-white/15 text-haveli-gold-light shadow-sm'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/15 p-4">
          <div className="mb-3 rounded-lg bg-white/10 p-3">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-xs text-white/70">{user?.email}</p>
            <Badge className="mt-2 bg-haveli-gold text-black hover:bg-haveli-gold">
              {user ? ROLE_LABELS[user.role] : ''}
            </Badge>
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start text-white/85 hover:bg-white/10 hover:text-white"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-haveli-maroon text-white">
            <div className="flex items-center justify-between border-b border-white/15 px-4 py-4">
              <div>
                <p className="font-display text-base font-bold text-haveli-gold-light">
                  {venueSettings.venue_name}
                </p>
                <p className="text-xs text-white/70">
                  {user?.full_name} ({user ? ROLE_LABELS[user.role] : ''})
                </p>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-white/80 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium',
                        isActive
                          ? 'bg-white/15 text-haveli-gold-light'
                          : 'text-white/80 hover:bg-white/10 hover:text-white'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-white/15 p-4">
              <Button
                variant="ghost"
                className="w-full justify-start text-white hover:bg-white/10"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {isDemoMode && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-1.5 text-xs font-medium text-amber-950 border-b border-amber-300">
            <span>
              DEMO SANDBOX MODE — Using local browser sample data (not connected to live Supabase).
            </span>
            <Link to="/settings" className="underline hover:text-amber-800">
              Setup Guide
            </Link>
          </div>
        )}

        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-foreground hover:bg-muted lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/dashboard" className="font-display text-base font-bold text-primary lg:hidden">
              {venueSettings.venue_name}
            </Link>
            <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
              {isOnline ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                  <Wifi className="h-3.5 w-3.5" /> Online
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">
                  <WifiOff className="h-3.5 w-3.5" /> Offline (Read-only fallback)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
              disabled={loadingData}
              title="Sync latest data"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loadingData && 'animate-spin')} />
              <span className="hidden sm:inline">Sync</span>
            </Button>

            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {computedReminders.length > 0 && (
                  <span
                    className={cn(
                      'ml-1 rounded-full px-1.5 py-0.2 text-[10px] font-bold text-white',
                      urgentCount > 0 ? 'bg-destructive' : 'bg-primary'
                    )}
                  >
                    {computedReminders.length}
                  </span>
                )}
              </Button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border bg-card p-3 shadow-xl z-50">
                  <div className="mb-2 flex items-center justify-between border-b pb-2">
                    <span className="text-sm font-semibold">Internal Reminders</span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {computedReminders.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        All clear — no pending reminders.
                      </p>
                    ) : (
                      computedReminders.slice(0, 10).map((rem) => (
                        <div
                          key={rem.id}
                          onClick={() => {
                            setNotifOpen(false);
                            if (rem.related_entity_type === 'booking' && rem.related_entity_id) {
                              navigate(`/bookings/${rem.related_entity_id}`);
                            }
                          }}
                          className="cursor-pointer rounded-lg border p-2.5 text-xs hover:bg-muted/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{rem.title}</span>
                            <Badge
                              variant={
                                rem.severity === 'urgent'
                                  ? 'danger'
                                  : rem.severity === 'warning'
                                  ? 'warning'
                                  : 'info'
                              }
                            >
                              {rem.severity}
                            </Badge>
                          </div>
                          <p className="mt-1 text-muted-foreground">{rem.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link to="/bookings/new">
              <Button size="sm" className="hidden sm:inline-flex">
                + New Booking
              </Button>
              <Button size="sm" className="sm:hidden" aria-label="New Booking">
                + Book
              </Button>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 pb-20 sm:p-6 lg:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Quick Bar */}
        <nav className="no-print fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t bg-card py-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] lg:hidden">
          {[
            { to: '/dashboard', icon: LayoutDashboard, label: 'Home' },
            { to: '/bookings', icon: FileCheck2, label: 'Bookings' },
            { to: '/calendar', icon: CalendarDays, label: 'Calendar' },
            { to: '/payments', icon: Wallet, label: 'Payments' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium',
                    isActive ? 'text-primary' : 'text-muted-foreground'
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
