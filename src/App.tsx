import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { AppDataProvider } from '@/contexts/AppDataContext';
import { AppLayout } from '@/layouts/AppLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { LoginPage } from '@/pages/Login/LoginPage';
import { DashboardPage } from '@/pages/Dashboard/DashboardPage';
import { BookingsListPage } from '@/pages/Bookings/BookingsListPage';
import { BookingFormPage } from '@/pages/Bookings/BookingFormPage';
import { BookingDetailsPage } from '@/pages/Bookings/BookingDetailsPage';
import { CustomersPage } from '@/pages/Customers/CustomersPage';
import { CalendarPage } from '@/pages/Calendar/CalendarPage';
import { PaymentsPage } from '@/pages/Payments/PaymentsPage';
import { AccountsPage } from '@/pages/Accounts/AccountsPage';
import { ExpensesPage } from '@/pages/Expenses/ExpensesPage';
import { ReportsPage } from '@/pages/Reports/ReportsPage';
import { AuditLogsPage } from '@/pages/AuditLogs/AuditLogsPage';
import { UsersPage } from '@/pages/Users/UsersPage';
import { SettingsPage } from '@/pages/Settings/SettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <AppDataProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/bookings" element={<BookingsListPage />} />
              <Route path="/bookings/new" element={<BookingFormPage />} />
              <Route path="/bookings/:id" element={<BookingDetailsPage />} />
              <Route
                path="/bookings/:id/edit"
                element={
                  <ProtectedRoute requiredPermission="edit_booking">
                    <BookingFormPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/payments" element={<PaymentsPage />} />
              <Route
                path="/accounts"
                element={
                  <ProtectedRoute requiredPermission="view_expenses">
                    <AccountsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/expenses"
                element={
                  <ProtectedRoute requiredPermission="view_expenses">
                    <ExpensesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute requiredPermission="view_reports">
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/audit-logs"
                element={
                  <ProtectedRoute requiredPermission="view_audit_logs">
                    <AuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute requiredPermission="manage_users">
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute requiredPermission="manage_settings">
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster richColors position="top-right" />
      </AppDataProvider>
    </AuthProvider>
  );
}
