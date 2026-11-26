import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { BrandLogo, GlassCard, NetworkBackground, ThemeToggle } from '@/components';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { authApi } from '@/services/phishguardApi';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z
  .object({
    full_name: z.string().min(2, 'Full name must be at least 2 characters'),
    email: z.string().email('Enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm_password: z.string().min(8, 'Confirm your password'),
    accept_terms: z.boolean().refine((v) => v, 'You must accept the terms and privacy notice'),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

const resetSchema = z
  .object({
    token: z.string().min(10, 'Enter the single-use recovery token'),
    new_password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm_password: z.string().min(8, 'Confirm your new password'),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <NetworkBackground />
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandLogo showTagline />
        </div>
        <GlassCard accent="cyan" padding="lg">
          <h1 className="text-xl font-bold text-text-primary">{title}</h1>
          <p className="mt-1 text-xs text-text-muted">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </GlassCard>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPw, setShowPw] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from || '/dashboard';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      showToast({ variant: 'success', title: 'Signed in', description: 'Welcome back to PhishGuard.' });
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  return (
    <AuthShell title="Sign In to PhishGuard" subtitle="Access your security dashboard, URL scanner, and blockchain verification logs.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 p-3 text-xs text-status-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}
        <div>
          <label className="text-xs font-semibold text-text-secondary">Email Address</label>
          <div className="relative mt-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="email"
              {...register('email')}
              placeholder="researcher@university.edu"
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2.5 pl-9 pr-3 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-status-danger">{errors.email.message}</p>}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-text-secondary">Password</label>
            <Link to="/forgot-password" className="text-xs font-medium text-accent-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type={showPw ? 'text' : 'password'}
              {...register('password')}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2.5 pl-9 pr-10 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPw((p) => !p)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-status-danger">{errors.password.message}</p>}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-primary py-2.5 text-sm font-bold text-white dark:text-slate-950 disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
        </button>

        <p className="text-center text-xs text-text-muted">
          New to PhishGuard?{' '}
          <Link to="/register" className="font-semibold text-accent-primary hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [showPw, setShowPw] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { accept_terms: false },
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setServerError(null);
    try {
      await registerAccount(values);
      showToast({ variant: 'success', title: 'Account created', description: 'Welcome to PhishGuard.' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  return (
    <AuthShell title="Create Your PhishGuard Account" subtitle="Standard user accounts use Argon2 password hashing and JWT HttpOnly sessions.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 p-3 text-xs text-status-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-text-secondary">Full Name</label>
          <div className="relative mt-1">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              {...register('full_name')}
              placeholder="Alex Mercer"
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2.5 pl-9 pr-3 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>
          {errors.full_name && <p className="mt-1 text-xs text-status-danger">{errors.full_name.message}</p>}
        </div>

        <div>
          <label className="text-xs font-semibold text-text-secondary">Email Address</label>
          <div className="relative mt-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="email"
              {...register('email')}
              placeholder="alex@university.edu"
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2.5 pl-9 pr-3 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-status-danger">{errors.email.message}</p>}
        </div>

        <div>
          <label className="text-xs font-semibold text-text-secondary">Password</label>
          <div className="relative mt-1">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type={showPw ? 'text' : 'password'}
              {...register('password')}
              placeholder="Minimum 8 characters"
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2.5 pl-9 pr-10 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPw((p) => !p)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-status-danger">{errors.password.message}</p>}
        </div>

        <div>
          <label className="text-xs font-semibold text-text-secondary">Confirm Password</label>
          <input
            type={showPw ? 'text' : 'password'}
            {...register('confirm_password')}
            placeholder="Re-enter password"
            className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
          />
          {errors.confirm_password && (
            <p className="mt-1 text-xs text-status-danger">{errors.confirm_password.message}</p>
          )}
        </div>

        <label className="flex items-start gap-2 text-xs text-text-secondary">
          <input type="checkbox" {...register('accept_terms')} className="mt-0.5 rounded" />
          <span>
            I agree to use PhishGuard responsibly for phishing detection research and understand that
            hashes recorded on Ethereum are immutable.
          </span>
        </label>
        {errors.accept_terms && <p className="text-xs text-status-danger">{errors.accept_terms.message}</p>}

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-primary py-2.5 text-sm font-bold text-white dark:text-slate-950 disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isSubmitting ? 'Creating Account...' : 'Create Account'}</span>
        </button>

        <p className="text-center text-xs text-text-muted">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-accent-primary hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async (values: z.infer<typeof forgotSchema>) => {
    setErrorMsg(null);
    setResultMsg(null);
    setDevToken(null);
    try {
      const res = await authApi.forgotPassword(values.email);
      setResultMsg(res.message);
      if (res.developmentResetToken) setDevToken(res.developmentResetToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process recovery request.');
    }
  };

  return (
    <AuthShell title="Password Recovery" subtitle="Request a single-use, time-limited password reset token.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-status-danger/35 bg-status-danger/10 p-3 text-xs text-status-danger">
            {errorMsg}
          </div>
        )}
        {resultMsg && (
          <div className="space-y-2 rounded-xl border border-status-warning/35 bg-status-warning/10 p-3 text-xs text-text-primary">
            <p>{resultMsg}</p>
            {devToken && (
              <div className="rounded-lg bg-bg-main p-2 font-mono text-[11px] break-all text-accent-primary">
                Dev Reset Token: {devToken}
              </div>
            )}
            <Link to="/reset-password" className="inline-block font-semibold text-accent-primary hover:underline">
              Proceed to Reset Password →
            </Link>
          </div>
        )}
        <div>
          <label className="text-xs font-semibold text-text-secondary">Account Email</label>
          <input
            type="email"
            {...register('email')}
            placeholder="you@university.edu"
            className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
          />
          {errors.email && <p className="mt-1 text-xs text-status-danger">{errors.email.message}</p>}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-accent-primary py-2.5 text-sm font-bold text-white dark:text-slate-950"
        >
          {isSubmitting ? 'Processing...' : 'Request Recovery Token'}
        </button>
        <p className="text-center text-xs text-text-muted">
          <Link to="/login" className="text-accent-primary hover:underline">
            Back to Login
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });

  const onSubmit = async (values: z.infer<typeof resetSchema>) => {
    setErrorMsg(null);
    try {
      await authApi.resetPassword(values);
      setDone(true);
      showToast({ variant: 'success', title: 'Password updated', description: 'You may now sign in.' });
      window.setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
    }
  };

  return (
    <AuthShell title="Reset Password" subtitle="Enter your recovery token and choose a strong new password.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-status-danger/35 bg-status-danger/10 p-3 text-xs text-status-danger">
            {errorMsg}
          </div>
        )}
        {done && (
          <div className="flex items-center gap-2 rounded-xl border border-status-success/35 bg-status-success/10 p-3 text-xs text-status-success">
            <CheckCircle2 className="h-4 w-4" />
            <span>Password reset complete. Redirecting to sign in...</span>
          </div>
        )}
        <div>
          <label className="text-xs font-semibold text-text-secondary">Recovery Token</label>
          <input
            type="text"
            {...register('token')}
            className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5 font-mono text-xs text-text-primary focus:border-accent-primary focus:outline-none"
          />
          {errors.token && <p className="mt-1 text-xs text-status-danger">{errors.token.message}</p>}
        </div>
        <div>
          <label className="text-xs font-semibold text-text-secondary">New Password</label>
          <input
            type="password"
            {...register('new_password')}
            className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
          />
          {errors.new_password && <p className="mt-1 text-xs text-status-danger">{errors.new_password.message}</p>}
        </div>
        <div>
          <label className="text-xs font-semibold text-text-secondary">Confirm Password</label>
          <input
            type="password"
            {...register('confirm_password')}
            className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
          />
          {errors.confirm_password && <p className="mt-1 text-xs text-status-danger">{errors.confirm_password.message}</p>}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-accent-primary py-2.5 text-sm font-bold text-white dark:text-slate-950"
        >
          {isSubmitting ? 'Resetting...' : 'Reset Password'}
        </button>
      </form>
    </AuthShell>
  );
}
