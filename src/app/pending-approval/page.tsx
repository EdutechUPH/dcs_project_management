// src/app/pending-approval/page.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Loader2, LogOut, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export default function PendingApprovalPage() {
  const supabase = useMemo(() => createClient(), []);
  const [userName, setUserName] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [approved, setApproved] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const checkApproval = useCallback(
    async (manual = false) => {
      if (manual) {
        setChecking(true);
        setStatusNote(null);
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.assign("/login");
        return;
      }

      setUserEmail(user.email ?? null);

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, role, is_active")
        .eq("id", user.id)
        .single();

      if (profile?.full_name) {
        setUserName(profile.full_name);
      }

      if (profile?.is_active === false) {
        window.location.assign("/account-disabled");
        return;
      }

      if (profile?.role) {
        setApproved(true);
        setChecking(false);
        // Full reload so middleware + Sidebar + role-based home (/my-projects vs /) resolve cleanly
        window.location.assign("/");
        return;
      }

      if (manual) {
        setChecking(false);
        setStatusNote("Still waiting for administrator approval — we’ll also auto-check when you return here.");
      }
    },
    [supabase],
  );

  // Initial check + auto-check on tab focus & every 10s so the moment an Admin approves
  // the user in /admin/users, their page opens the workspace automatically.
  useEffect(() => {
    checkApproval(false);

    const onFocus = () => checkApproval(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") checkApproval(false);
    };
    const interval = window.setInterval(() => checkApproval(false), 10_000);

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkApproval]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.assign("/login");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-4 py-10">
      <div className="w-full max-w-[440px] rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-[0_2px_12px_rgba(15,23,42,0.06)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50 text-amber-600">
          {approved ? (
            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
          ) : (
            <Clock className="h-7 w-7" />
          )}
        </div>

        <h1 className="font-display mt-5 text-[22px] font-bold tracking-[-0.02em] text-slate-900">
          {approved ? "Account approved!" : "Account pending approval"}
        </h1>

        <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
          {approved
            ? "Taking you into DCS Project Management now…"
            : "Your account is ready, and an administrator just needs to approve it and assign your team role."}
        </p>

        {(userName || userEmail) && !approved && (
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5 text-[13px]">
            {userName && <p className="font-semibold text-slate-900">{userName}</p>}
            {userEmail && <p className="text-slate-500">{userEmail}</p>}
          </div>
        )}

        {!approved && (
          <p className="mt-4 text-[12.5px] leading-relaxed text-slate-500">
            This page checks automatically every few seconds — once approved, you’ll be taken
            straight into your workspace.
          </p>
        )}

        {statusNote && !approved && (
          <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
            {statusNote}
          </p>
        )}

        {!approved && (
          <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5">
            <Button
              type="button"
              disabled={checking}
              onClick={() => checkApproval(true)}
              className="h-10 w-full cursor-pointer bg-[var(--brand)] text-[13.5px] font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              {checking ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              {checking ? "Checking…" : "Check approval status"}
            </Button>

            <Button
              type="button"
              onClick={handleLogout}
              variant="outline"
              className="h-10 w-full cursor-pointer border-slate-200 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
