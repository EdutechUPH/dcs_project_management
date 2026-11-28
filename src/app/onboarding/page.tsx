// src/app/onboarding/page.tsx
'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { completeProfile } from './actions';
import SubmitButton from '@/components/SubmitButton';
import { createClient } from '@/lib/supabase/client';

const initialState = { message: '' };

export default function OnboardingPage() {
  const supabase = useMemo(() => createClient(), []);
  const [state, formAction] = useActionState(completeProfile, initialState);
  const [fullName, setFullName] = useState('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      const metaName =
        typeof user?.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name.trim()
          : '';
      if (metaName) {
        setFullName(prev => prev || metaName);
      }
    });
  }, [supabase]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-4 py-10">
      <div className="w-full max-w-[420px] rounded-2xl border border-slate-200/90 bg-white p-7 shadow-[0_2px_12px_rgba(15,23,42,0.06)]">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-blue-200/80 bg-blue-50 text-[color:var(--brand)]">
          <UserCheck className="h-5 w-5" />
        </div>

        <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-slate-900">
          Complete your profile
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">
          Enter your full name as it should appear on projects and reports. An administrator will
          approve your account and assign your team role right after.
        </p>

        <form action={formAction} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="full_name"
              className="block text-[13px] font-medium text-slate-700"
            >
              Full name
            </label>
            <input
              type="text"
              name="full_name"
              id="full_name"
              required
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              placeholder="e.g. Clarita Santoso"
              className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
            />
          </div>

          <div className="space-y-2.5">
            <SubmitButton
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-[var(--brand)] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:opacity-60"
              pendingText="Saving…"
            >
              Continue
            </SubmitButton>
            {state?.message && (
              <p className="text-center text-[13px] text-rose-600">{state.message}</p>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
