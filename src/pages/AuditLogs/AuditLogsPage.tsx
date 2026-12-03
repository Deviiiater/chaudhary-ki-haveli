import { useMemo, useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { useAppData } from '@/contexts/AppDataContext';
import { formatDateTime } from '@/utils/formatters';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';

export function AuditLogsPage() {
  const { auditLogs } = useAppData();
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (entityFilter !== 'all' && log.entity_type !== entityFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.user_email.toLowerCase().includes(q) ||
        log.entity_id.toLowerCase().includes(q) ||
        JSON.stringify(log.new_data ?? {}).toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, entityFilter]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-primary" />
        <div>
          <h1 className="font-display text-2xl font-bold">Immutable Audit Logs</h1>
          <p className="text-sm text-muted-foreground">
            Protected system activity trail for bookings, payments, reversals, refunds, expenses & permissions
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search action, user email, entity ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="w-48"
          >
            <option value="all">All Entities</option>
            <option value="booking">Bookings</option>
            <option value="payment">Payments</option>
            <option value="refund">Refunds</option>
            <option value="expense">Expenses</option>
            <option value="account_transfer">Account Transfers</option>
            <option value="profile">Users & Roles</option>
            <option value="venue_settings">Settings</option>
          </Select>
        </CardHeader>

        <CardContent>
          <CardTitle className="sr-only">Audit Log Table</CardTitle>
          <CardDescription className="mb-3">
            Showing {filtered.length} recorded audit event(s). Logs cannot be edited or deleted via client APIs.
          </CardDescription>
          <div className="space-y-2.5">
            {filtered.map((log) => (
              <div key={log.id} className="rounded-lg border p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{log.action}</Badge>
                    <span className="font-medium text-foreground">{log.user_email}</span>
                    <span className="text-muted-foreground">
                      • {log.entity_type} ({log.entity_id.slice(0, 12)})
                    </span>
                  </div>
                  <span className="text-muted-foreground">{formatDateTime(log.created_at)}</span>
                </div>
                {log.new_data && (
                  <pre className="mt-2 overflow-x-auto rounded bg-muted/40 p-2 text-[11px] text-muted-foreground">
                    {JSON.stringify(log.new_data)}
                  </pre>
                )}
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">No audit entries match.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
