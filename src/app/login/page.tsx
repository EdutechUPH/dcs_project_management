// src/app/login/page.tsx
'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn, getURL } from '@/lib/utils';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'update-password';

function sanitizeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

function BrandLogo() {
  return (
    <div className="flex items-center justify-center gap-2.5">
      <span
        aria-hidden
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b1220] shadow-sm ring-1 ring-slate-900/10"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="2.25"
            y="3.5"
            width="15.5"
            height="13"
            rx="3"
            stroke="#60a5fa"
            strokeWidth="1.75"
          />
          <path d="M8.5 7.4L13.1 10L8.5 12.6V7.4Z" fill="white" />
        </svg>
      </span>
      <div className="text-left leading-tight">
        <span className="font-display block text-[18px] font-bold tracking-[-0.025em] text-slate-900">
          DCS Project Management
        </span>
        <span className="block text-[11.5px] font-medium text-slate-500">
          UPH Production Workspace
        </span>
      </div>
    </div>
  );
}

function LoginForm() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();

  const initialMode: AuthMode =
    searchParams.get('mode') === 'update-password'
      ? 'update-password'
      : searchParams.get('mode') === 'signup'
        ? 'signup'
        : 'signin';

  const nextPath = sanitizeNext(searchParams.get('next'));
  const urlError = searchParams.get('error');

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(urlError);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  // Sync if URL error changes (e.g. arriving from /auth/callback)
  useEffect(() => {
    if (urlError) setErrorMsg(urlError);
  }, [urlError]);

  // If already signed in (and not resetting password), move straight into the app via full
  // navigation so SSR middleware and cookies resolve cleanly.
  useEffect(() => {
    if (mode === 'update-password') return;
    let active = true;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (active && user) {
        window.location.assign(nextPath);
      }
    });
    return () => {
      active = false;
    };
  }, [supabase, mode, nextPath]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
    setConfirmationEmail(null);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setSubmitting(false);
      if (error.message.toLowerCase().includes('email not confirmed')) {
        setErrorMsg(
          'Your email is not confirmed yet. Check your inbox for the confirmation link, or click "Create account" to resend.',
        );
      } else {
        setErrorMsg(error.message);
      }
      return;
    }

    // Full page navigation guarantees Next.js Server Components & middleware see the new
    // Supabase auth cookies immediately without stale router cache.
    window.location.assign(nextPath);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanName = fullName.trim();
    if (!cleanName) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    const cleanEmail = email.trim();

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: cleanName },
        emailRedirectTo: `${getURL()}auth/callback`,
      },
    });

    setSubmitting(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    // If email confirmation is disabled, Supabase returns an active session immediately.
    if (data.session) {
      window.location.assign('/');
      return;
    }

    setConfirmationEmail(cleanEmail);
  };

  const handleResendConfirmation = async () => {
    if (!confirmationEmail) return;
    setResending(true);
    setErrorMsg(null);
    setInfoMsg(null);

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: confirmationEmail,
      options: {
        emailRedirectTo: `${getURL()}auth/callback`,
      },
    });

    setResending(false);
    if (error) {
      setErrorMsg(error.message);
    } else {
      setInfoMsg('Confirmation email resent. Check your inbox and spam folder.');
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${getURL()}auth/callback?next=/login?mode=update-password`,
    });

    setSubmitting(false);
    if (error) {
      setErrorMsg(error.message);
    } else {
      setInfoMsg(
        `Password reset link sent to ${email.trim()}. Open the email on any device to set a new password.`,
      );
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (password.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    window.location.assign('/');
  };

  const inputClass =
    'mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f6f8fb] px-4 py-10">
      <div className="w-full max-w-[420px] space-y-6">
        <BrandLogo />

        <div className="rounded-2xl border border-slate-200/90 bg-white p-7 shadow-[0_2px_12px_rgba(15,23,42,0.06)]">
          {/* Confirmation sent state */}
          {confirmationEmail ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-200/80 bg-blue-50 text-[color:var(--brand)]">
                <MailCheck className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-[20px] font-bold tracking-tight text-slate-900">
                  Check your email
                </h1>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  We sent a confirmation link to{' '}
                  <span className="font-semibold text-slate-900">{confirmationEmail}</span>.
                  Click the link in that email to verify your account and continue.
                </p>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-left text-[13px] text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {infoMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-left text-[13px] text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendConfirmation}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-[13.5px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
                >
                  {resending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {resending ? 'Sending…' : 'Resend confirmation email'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center text-[13px] font-medium text-[color:var(--brand-ink)] hover:underline"
                >
                  Back to sign in
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Segmented Sign In / Create Account tabs */}
              {(mode === 'signin' || mode === 'signup') && (
                <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className={cn(
                      'cursor-pointer rounded-lg py-2 text-[13.5px] font-semibold transition-colors duration-150',
                      mode === 'signin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className={cn(
                      'cursor-pointer rounded-lg py-2 text-[13.5px] font-semibold transition-colors duration-150',
                      mode === 'signup'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    Create account
                  </button>
                </div>
              )}

              {mode === 'forgot' && (
                <div className="mb-5 space-y-1">
                  <h1 className="font-display text-[20px] font-bold tracking-tight text-slate-900">
                    Reset your password
                  </h1>
                  <p className="text-[13.5px] text-slate-500">
                    Enter your email address and we’ll send you a reset link.
                  </p>
                </div>
              )}

              {mode === 'update-password' && (
                <div className="mb-5 space-y-1">
                  <h1 className="font-display text-[20px] font-bold tracking-tight text-slate-900">
                    Set a new password
                  </h1>
                  <p className="text-[13.5px] text-slate-500">
                    Choose a new password for your DCS Project Management account.
                  </p>
                </div>
              )}

              {errorMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {/* Sign in form */}
              {mode === 'signin' && (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label htmlFor="signin-email" className="block text-[13px] font-medium text-slate-700">
                      Email address
                    </label>
                    <input
                      id="signin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@uph.edu"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="signin-password" className="block text-[13px] font-medium text-slate-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="cursor-pointer text-[12px] font-medium text-[color:var(--brand-ink)] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className={cn(inputClass, 'pr-10')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {submitting ? 'Signing in…' : 'Sign in'}
                  </button>
                </form>
              )}

              {/* Create account form */}
              {mode === 'signup' && (
                <form onSubmit={handleSignUp} className="space-y-4">
                  <div>
                    <label htmlFor="signup-name" className="block text-[13px] font-medium text-slate-700">
                      Full name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="e.g. Clarita Santoso"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="signup-email" className="block text-[13px] font-medium text-slate-700">
                      Email address
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@uph.edu"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="signup-password" className="block text-[13px] font-medium text-slate-700">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className={cn(inputClass, 'pr-10')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <p className="text-[12px] leading-relaxed text-slate-500">
                    New accounts require administrator approval before accessing projects. An admin
                    will assign your team role once you confirm your email.
                  </p>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {submitting ? 'Creating account…' : 'Create account'}
                  </button>
                </form>
              )}

              {/* Forgot password form */}
              {mode === 'forgot' && (
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div>
                    <label htmlFor="forgot-email" className="block text-[13px] font-medium text-slate-700">
                      Email address
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@uph.edu"
                      className={inputClass}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {submitting ? 'Sending link…' : 'Send reset link'}
                  </button>

                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="inline-flex h-9 w-full cursor-pointer items-center justify-center text-[13px] font-medium text-slate-600 hover:text-slate-900"
                  >
                    Back to sign in
                  </button>
                </form>
              )}

              {/* Update password form */}
              {mode === 'update-password' && (
                <form onSubmit={handleUpdatePassword} className="space-y-4">
                  <div>
                    <label htmlFor="new-password" className="block text-[13px] font-medium text-slate-700">
                      New password
                    </label>
                    <input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="confirm-password" className="block text-[13px] font-medium text-slate-700">
                      Confirm new password
                    </label>
                    <input
                      id="confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className={inputClass}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {submitting ? 'Updating…' : 'Save new password'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb]">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
