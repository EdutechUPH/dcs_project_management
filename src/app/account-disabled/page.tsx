'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldOff } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';

export default function AccountDisabledPage() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100/90 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-300/80 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-slate-600">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
          Account Deactivated
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Your DCS Project Tracker account has been deactivated by an administrator. If you think
          this is a mistake, please contact the CTL team admin.
        </p>
        <div className="mt-6">
          <Button
            type="button"
            variant="outline"
            disabled={signingOut}
            onClick={handleSignOut}
            className="w-full"
          >
            {signingOut ? 'Signing out…' : 'Sign Out'}
          </Button>
        </div>
      </div>
    </div>
  );
}
