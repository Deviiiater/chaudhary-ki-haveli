import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, Banknote, Landmark, Plus, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { accountSchema, accountTransferSchema, type AccountInput, type AccountTransferInput } from '@/schemas/validation';
import { createAccountTransfer, saveFinancialAccount } from '@/services/dataService';
import type { AccountType, FinancialAccount } from '@/types/domain';
import { formatDate, formatINR, todayISO } from '@/utils/formatters';
import { canPerform } from '@/utils/permissions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

export function AccountsPage() {
  const { user, isDemoMode } = useAuth();
  const { accounts, transfers, accountTransactions, refresh } = useAppData();
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<FinancialAccount | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const accForm = useForm({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      account_name: '',
      account_type: 'bank' as AccountType,
      bank_name: '',
      account_number_last4: '',
      upi_id: '',
      opening_balance: 0,
      is_active: true,
      notes: '',
    },
  });

  const trfForm = useForm({
    resolver: zodResolver(accountTransferSchema),
    defaultValues: {
      from_account_id: accounts[0]?.id || '',
      to_account_id: accounts[1]?.id || '',
      amount: 0,
      transfer_date: todayISO(),
      reference_number: '',
      notes: '',
    },
  });

  const handleSaveAccount = async (vals: AccountInput) => {
    try {
      await saveFinancialAccount(isDemoMode, vals, editingAcc?.id);
      await refresh();
      toast.success(editingAcc ? 'Account updated' : 'Financial account created');
      setAccModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save account');
    }
  };

  const handleTransfer = async (vals: AccountTransferInput) => {
    if (!user) return;
    try {
      await createAccountTransfer(isDemoMode, user, vals);
      await refresh();
      toast.success('Internal account transfer recorded (excluded from business income)');
      setTransferOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Transfer failed');
    }
  };

  const iconForType = (type: AccountType) => {
    if (type === 'cash') return <Banknote className="h-5 w-5 text-emerald-700" />;
    if (type === 'upi') return <Smartphone className="h-5 w-5 text-amber-700" />;
    return <Landmark className="h-5 w-5 text-primary" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Cash, Bank & UPI Accounts</h1>
          <p className="text-sm text-muted-foreground">
            Track where collected funds sit and transfer balances internally without inflating income
          </p>
        </div>

        <div className="flex gap-2">
          {canPerform(user?.role, 'transfer_funds') && accounts.length >= 2 && (
            <Button
              variant="outline"
              onClick={() => {
                trfForm.reset({
                  from_account_id: accounts[0]?.id || '',
                  to_account_id: accounts[1]?.id || '',
                  amount: 0,
                  transfer_date: todayISO(),
                  reference_number: '',
                  notes: '',
                });
                setTransferOpen(true);
              }}
            >
              <ArrowLeftRight className="h-4 w-4" /> Internal Transfer
            </Button>
          )}
          {canPerform(user?.role, 'manage_accounts') && (
            <Button
              onClick={() => {
                setEditingAcc(null);
                accForm.reset({
                  account_name: '',
                  account_type: 'bank',
                  bank_name: '',
                  account_number_last4: '',
                  upi_id: '',
                  opening_balance: 0,
                  is_active: true,
                  notes: '',
                });
                setAccModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Account
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {accounts.map((acc) => (
          <Card key={acc.id}>
            <CardHeader className="flex flex-row items-start justify-between pb-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-muted p-2">{iconForType(acc.account_type)}</div>
                <div>
                  <CardTitle className="text-base">{acc.account_name}</CardTitle>
                  <CardDescription className="uppercase">{acc.account_type}</CardDescription>
                </div>
              </div>
              <Badge variant={acc.is_active ? 'success' : 'outline'}>
                {acc.is_active ? 'Active' : 'Inactive'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="tabular-nums text-2xl font-bold text-foreground">
                {formatINR(acc.current_balance)}
              </p>
              <p className="text-xs text-muted-foreground">
                Opening: {formatINR(acc.opening_balance)}
                {acc.upi_id ? ` • UPI: ${acc.upi_id}` : ''}
                {acc.account_number_last4 ? ` • A/C: ****${acc.account_number_last4}` : ''}
              </p>
              {canPerform(user?.role, 'manage_accounts') && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-0 text-xs text-primary"
                  onClick={() => {
                    setEditingAcc(acc);
                    accForm.reset(acc);
                    setAccModalOpen(true);
                  }}
                >
                  Edit Account Settings
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Internal Account Transfers</CardTitle>
            <CardDescription>Cash deposits & bank-to-bank movements</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {transfers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No internal transfers recorded.</p>
            ) : (
              transfers.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-semibold">
                      {t.from_account_name} → {t.to_account_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t.transfer_number} • {formatDate(t.transfer_date)} {t.notes ? `• ${t.notes}` : ''}
                    </p>
                  </div>
                  <span className="tabular-nums font-bold">{formatINR(t.amount)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Account Ledger Transactions</CardTitle>
            <CardDescription>Latest credits and debits across all accounts</CardDescription>
          </CardHeader>
          <CardContent className="max-h-96 space-y-2 overflow-y-auto">
            {accountTransactions.slice(0, 25).map((tx) => (
              <div key={tx.id} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                <div>
                  <p className="font-semibold">{tx.description}</p>
                  <p className="text-muted-foreground">
                    {formatDate(tx.transaction_date)} • {tx.account_name} • {tx.transaction_type.replace('_', ' ')}
                  </p>
                </div>
                <span
                  className={`tabular-nums font-bold ${
                    tx.direction === 'credit' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {tx.direction === 'credit' ? `+${formatINR(tx.amount)}` : `-${formatINR(tx.amount)}`}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Add/Edit Account Dialog */}
      <Dialog open={accModalOpen} onOpenChange={setAccModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingAcc ? 'Edit Financial Account' : 'Add Financial Account'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={accForm.handleSubmit(handleSaveAccount)} className="space-y-3">
            <div>
              <Label>Account Name *</Label>
              <Input {...accForm.register('account_name')} placeholder="e.g., Bank Account 2 (ICICI)" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Account Type *</Label>
                <Select {...accForm.register('account_type')}>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="upi">UPI</option>
                </Select>
              </div>
              <div>
                <Label>Opening Balance (₹)</Label>
                <Input type="number" step="0.01" {...accForm.register('opening_balance')} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Bank Name</Label>
                <Input {...accForm.register('bank_name')} />
              </div>
              <div>
                <Label>Last 4 Digits</Label>
                <Input {...accForm.register('account_number_last4')} maxLength={4} />
              </div>
            </div>
            <div>
              <Label>UPI ID (if UPI account)</Label>
              <Input {...accForm.register('upi_id')} />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea {...accForm.register('notes')} rows={2} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAccModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Account</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Transfer Dialog */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Internal Account Transfer</DialogTitle>
            <DialogDescription>
              Moves funds between accounts (for example Cash in Hand → Bank Account) without counting as income.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={trfForm.handleSubmit(handleTransfer)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>From Account *</Label>
                <Select {...trfForm.register('from_account_id')}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name} ({formatINR(a.current_balance)})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>To Account *</Label>
                <Select {...trfForm.register('to_account_id')}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Transfer Date *</Label>
                <Input type="date" {...trfForm.register('transfer_date')} />
              </div>
              <div>
                <Label>Amount (₹) *</Label>
                <Input type="number" step="0.01" {...trfForm.register('amount')} />
              </div>
            </div>
            <div>
              <Label>Reference Number</Label>
              <Input {...trfForm.register('reference_number')} />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea {...trfForm.register('notes')} rows={2} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Confirm Transfer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
