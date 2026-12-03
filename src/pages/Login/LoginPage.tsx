import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Lock, Mail, PlayCircle, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { isSupabaseConfigured } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { forgotPasswordSchema, loginSchema } from '@/schemas/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import type { UserRole } from '@/types/domain';

type LoginFormValues = { email: string; password: string };
type ForgotFormValues = { email: string };

export function LoginPage() {
  const { signIn, sendPasswordReset, enterDemoMode } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [demoRole, setDemoRole] = useState<UserRole>('super_admin');
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const forgotForm = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onLogin = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      await signIn(values.email, values.password);
      toast.success('Welcome back to Chaudhary की हवेली');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const onForgot = async (values: ForgotFormValues) => {
    setSubmitting(true);
    try {
      await sendPasswordReset(values.email);
      toast.success('Password reset instructions sent to your email.');
      setMode('login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLaunchDemo = () => {
    enterDemoMode(demoRole);
    toast.info(`Entered Demo Sandbox as ${demoRole.replace('_', ' ')}`);
    navigate('/dashboard');
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-haveli-ivory via-amber-50/40 to-rose-50/40 p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-haveli-maroon text-haveli-gold shadow-lg">
            <Building2 className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-haveli-maroon sm:text-3xl">
            Chaudhary की हवेली
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Internal Venue Booking & Business Management System
          </p>
        </div>

        <Card className="border-haveli-gold/30 shadow-lg">
          <CardHeader>
            <CardTitle>{mode === 'login' ? 'Staff & Admin Sign In' : 'Reset Password'}</CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Authorized venue staff access only. Public registration is disabled.'
                : 'Enter your registered staff email to receive a password reset link.'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {!isSupabaseConfigured && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-semibold">Supabase Environment Not Configured</p>
                    <p className="mt-0.5 text-amber-900">
                      Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
                      <code>.env</code> for live multi-device database sync, or explore using Demo
                      Sandbox below.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="owner@chaudharykihaveli.in"
                      className="pl-9"
                      {...loginForm.register('email')}
                    />
                  </div>
                  {loginForm.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-xs text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      className="pl-9"
                      {...loginForm.register('password')}
                    />
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-destructive">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={submitting || !isSupabaseConfigured}
                >
                  {submitting ? 'Signing in...' : 'Sign In Securely'}
                </Button>
              </form>
            ) : (
              <form onSubmit={forgotForm.handleSubmit(onForgot)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-email">Registered Email</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="owner@chaudharykihaveli.in"
                    {...forgotForm.register('email')}
                  />
                  {forgotForm.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {forgotForm.formState.errors.email.message}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setMode('login')}
                  >
                    Back
                  </Button>
                  <Button type="submit" className="flex-1" disabled={submitting}>
                    Send Reset Link
                  </Button>
                </div>
              </form>
            )}

            {!isSupabaseConfigured && (
              <div className="mt-5 border-t pt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Local Preview / Demo Sandbox
                </p>
                <div className="flex gap-2">
                  <Select
                    value={demoRole}
                    onChange={(e) => setDemoRole(e.target.value as UserRole)}
                    aria-label="Demo role"
                  >
                    <option value="super_admin">Super Admin (Owner)</option>
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="operator">Operator</option>
                  </Select>
                  <Button type="button" variant="secondary" onClick={handleLaunchDemo} className="shrink-0">
                    <PlayCircle className="h-4 w-4" />
                    Launch Demo
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
