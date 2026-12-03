import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Edit2, Plus, UserCog } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { staffUserSchema, type StaffUserInput } from '@/schemas/validation';
import { manageStaffUser } from '@/services/dataService';
import type { Profile, UserRole } from '@/types/domain';
import { ROLE_LABELS } from '@/utils/permissions';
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
import { Input, Label, Select } from '@/components/ui/input';

export function UsersPage() {
  const { user, isDemoMode } = useAuth();
  const { profiles, refresh } = useAppData();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  const form = useForm({
    resolver: zodResolver(staffUserSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      role: 'operator' as UserRole,
      password: '',
      is_active: true,
    },
  });

  const openNew = () => {
    setEditing(null);
    form.reset({
      full_name: '',
      email: '',
      phone: '',
      role: 'operator',
      password: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Profile) => {
    setEditing(p);
    form.reset({
      full_name: p.full_name,
      email: p.email,
      phone: p.phone || '',
      role: p.role,
      password: '',
      is_active: p.is_active,
    });
    setModalOpen(true);
  };

  const onSubmit = async (vals: StaffUserInput) => {
    if (!user) return;
    setSaving(true);
    try {
      if (editing) {
        await manageStaffUser(isDemoMode, user, {
          action: 'update_user',
          user_id: editing.id,
          full_name: vals.full_name,
          phone: vals.phone,
          role: vals.role,
          is_active: vals.is_active,
        });
        toast.success('Staff permissions updated');
      } else {
        if (!vals.password || vals.password.length < 8) {
          toast.error('Temporary password must be at least 8 characters');
          setSaving(false);
          return;
        }
        await manageStaffUser(isDemoMode, user, {
          action: 'create_user',
          email: vals.email,
          password: vals.password,
          full_name: vals.full_name,
          phone: vals.phone,
          role: vals.role,
        });
        toast.success('Staff account created');
      }
      await refresh();
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Staff action failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <UserCog className="h-7 w-7 text-primary" />
          <div>
            <h1 className="font-display text-2xl font-bold">Staff & Role Management</h1>
            <p className="text-sm text-muted-foreground">
              Manage authorized staff accounts, roles, and access status (enforced via Supabase RLS)
            </p>
          </div>
        </div>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" /> Create Staff Account
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Authorized Personnel ({profiles.length})</CardTitle>
          <CardDescription>
            Public registration is disabled. Only Super Admin can provision or disable staff accounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="py-3 pr-4">Name</th>
                <th className="py-3 pr-4">Email</th>
                <th className="py-3 pr-4">Phone</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {profiles.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4 font-semibold">{p.full_name}</td>
                  <td className="py-3 pr-4">{p.email}</td>
                  <td className="py-3 pr-4">{p.phone || '—'}</td>
                  <td className="py-3 pr-4">
                    <Badge variant="secondary">{ROLE_LABELS[p.role]}</Badge>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant={p.is_active ? 'success' : 'danger'}>
                      {p.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                      <Edit2 className="h-4 w-4" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.full_name}` : 'Create Staff Account'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update staff role or disable login access.'
                : 'Creates an authenticated Supabase user via the secure manage-staff Edge Function.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
            <div>
              <Label>Full Name *</Label>
              <Input {...form.register('full_name')} />
            </div>
            <div>
              <Label>Email *</Label>
              <Input type="email" {...form.register('email')} disabled={Boolean(editing)} />
            </div>
            {!editing && (
              <div>
                <Label>Temporary Password (min 8 chars) *</Label>
                <Input type="password" {...form.register('password')} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Phone</Label>
                <Input {...form.register('phone')} />
              </div>
              <div>
                <Label>Role *</Label>
                <Select {...form.register('role')}>
                  <option value="super_admin">Super Admin</option>
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="operator">Operator</option>
                </Select>
              </div>
            </div>
            {editing && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...form.register('is_active')} className="h-4 w-4 accent-primary" />
                Account Active (uncheck to disable access)
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create User'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
