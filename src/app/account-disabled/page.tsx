'use client';

import { useState } from 'react';
import { ShieldOff } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';

export default function AccountDisabledPage() {
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign('/login');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-4 py-10">
      <div className="w-full max-w-[420px] rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-[0_2px_12px_rgba(15,23,42,0.06)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50 text-slate-600">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h1 className="font-display mt-5 text-[22px] font-bold tracking-[-0.02em] text-slate-900">
          Account deactivated
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
          Your DCS Project Management account has been deactivated by an administrator. If you think
          this is a mistake, please contact the CTL team admin.
        </p>
        <div className="mt-6 border-t border-slate-100 pt-5">
          <Button
            type="button"
            variant="outline"
            disabled={signingOut}
            onClick={handleSignOut}
            className="h-10 w-full cursor-pointer border-slate-200 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </div>
    </div>
  );
}
