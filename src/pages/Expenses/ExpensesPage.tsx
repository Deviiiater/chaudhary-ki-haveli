import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { expenseSchema, type ExpenseInput } from '@/schemas/validation';
import { addLookupItem, recordExpense } from '@/services/dataService';
import type { PaymentMethod } from '@/types/domain';
import { formatDate, formatINR, PAYMENT_METHOD_LABELS, todayISO } from '@/utils/formatters';
import { canPerform } from '@/utils/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

export function ExpensesPage() {
  const { user, isDemoMode } = useAuth();
  const { expenses, expenseCategories, accounts, refresh } = useAppData();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const form = useForm({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      expense_date: todayISO(),
      category_id: expenseCategories[0]?.id || '',
      description: '',
      amount: 0,
      payment_method: 'cash' as PaymentMethod,
      account_id: accounts[0]?.id || '',
      vendor_name: '',
      reference_number: '',
      notes: '',
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category_id !== categoryFilter) return false;
      if (fromDate && e.expense_date < fromDate) return false;
      if (toDate && e.expense_date > toDate) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.expense_number.toLowerCase().includes(q) ||
        e.vendor_name.toLowerCase().includes(q)
      );
    });
  }, [expenses, search, categoryFilter, fromDate, toDate]);

  const totalFiltered = filtered.reduce((s, e) => s + e.amount, 0);

  const onSubmit = async (vals: ExpenseInput) => {
    if (!user) return;
    try {
      await recordExpense(isDemoMode, user, vals);
      await refresh();
      toast.success('Expense recorded & account balance updated');
      setAddOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record expense');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await addLookupItem(isDemoMode, 'expense_categories', { name: newCatName.trim(), description: '' });
      await refresh();
      toast.success('Expense category added');
      setNewCatName('');
      setCatOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add category');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Business Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Track operating expenses; every entry automatically deducts from the paid-from account
          </p>
        </div>

        {canPerform(user?.role, 'manage_expenses') && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setCatOpen(true)}>
              <Tag className="h-4 w-4" /> New Category
            </Button>
            <Button
              onClick={() => {
                form.reset({
                  expense_date: todayISO(),
                  category_id: expenseCategories[0]?.id || '',
                  description: '',
                  amount: 0,
                  payment_method: 'cash',
                  account_id: accounts[0]?.id || '',
                  vendor_name: '',
                  reference_number: '',
                  notes: '',
                });
                setAddOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Expense
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search expense #, description, vendor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-44"
            >
              <option value="all">All Categories</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-36"
              aria-label="From date"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-36"
              aria-label="To date"
            />
          </div>
          <div className="text-right">
            <span className="text-xs text-muted-foreground">Filtered Total: </span>
            <span className="tabular-nums text-base font-bold text-rose-700">
              {formatINR(totalFiltered)}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-3 pr-4">Expense #</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Description & Vendor</th>
                  <th className="py-3 pr-4">Paid From</th>
                  <th className="py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-muted/30">
                    <td className="py-3 pr-4 font-semibold">{e.expense_number}</td>
                    <td className="py-3 pr-4">{formatDate(e.expense_date)}</td>
                    <td className="py-3 pr-4">{e.category_name}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{e.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.vendor_name || '—'} {e.reference_number ? `• Ref: ${e.reference_number}` : ''}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      {PAYMENT_METHOD_LABELS[e.payment_method]} • {e.account_name}
                    </td>
                    <td className="py-3 text-right tabular-nums font-bold text-rose-700">
                      {formatINR(e.amount)}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-muted-foreground">
                      No expenses found for selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Business Expense</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Date *</Label>
                <Input type="date" {...form.register('expense_date')} />
              </div>
              <div>
                <Label>Category *</Label>
                <Select {...form.register('category_id')}>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Label>Description *</Label>
              <Input {...form.register('description')} placeholder="e.g., Lawn lighting maintenance" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Amount (₹) *</Label>
                <Input type="number" step="0.01" {...form.register('amount')} />
              </div>
              <div>
                <Label>Method *</Label>
                <Select {...form.register('payment_method')}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </Select>
              </div>
            </div>
            <div>
              <Label>Paid From Account *</Label>
              <Select {...form.register('account_id')}>
                {accounts
                  .filter((a) => a.is_active)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name} ({formatINR(a.current_balance)})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Vendor Name</Label>
                <Input {...form.register('vendor_name')} />
              </div>
              <div>
                <Label>Bill / Reference No.</Label>
                <Input {...form.register('reference_number')} />
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea {...form.register('notes')} rows={2} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Record Expense</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Expense Category</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddCategory} className="space-y-3">
            <div>
              <Label>Category Name *</Label>
              <Input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCatOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Category</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
