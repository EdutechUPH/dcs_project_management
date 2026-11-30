// src/middleware.ts
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/middleware';

function sanitizeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Public external feedback API — no Supabase auth session needed, skip middleware auth overhead.
  if (pathname.startsWith('/api/feedback/')) {
    return NextResponse.next();
  }

  const { supabase, getResponse } = createClient(request);
  const { data: { user } } = await supabase.auth.getUser();

  // Helper that preserves any refreshed Supabase session cookies on redirect responses.
  const redirectWithCookies = (target: URL) => {
    const redirectResponse = NextResponse.redirect(target);
    getResponse().cookies.getAll().forEach(cookie => {
      redirectResponse.cookies.set(cookie);
    });
    redirectResponse.headers.set('Cache-Control', 'private, no-store');
    return redirectResponse;
  };

  const publicRoutes = ['/login', '/auth/callback', '/auth/confirm', '/feedback'];
  const isOnPublicRoute = publicRoutes.some(route => pathname.startsWith(route));
  const isOnLogin = pathname === '/login';
  const isPasswordUpdate = isOnLogin && request.nextUrl.searchParams.get('mode') === 'update-password';
  const isOnOnboarding = pathname.startsWith('/onboarding');
  const isPendingPage = pathname === '/pending-approval';
  const isDisabledPage = pathname === '/account-disabled';

  // If user is not logged in and is trying to access a protected route, redirect to login
  if (!user && !isOnPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return redirectWithCookies(url);
  }

  if (user) {
    // Allow auth callback & password-update form to run without redirecting away mid-flow.
    if (pathname.startsWith('/auth/') || isPasswordUpdate) {
      const res = getResponse();
      res.headers.set('Cache-Control', 'private, no-store');
      return res;
    }

    // Fetch profile for the logged-in user (graceful fallback if `is_active` migration isn't applied yet)
    const profileRes = await supabase
      .from('profiles')
      .select('full_name, role, is_active')
      .eq('id', user.id)
      .single();

    const profile =
      profileRes.error?.code === '42703'
        ? {
            ...(
              await supabase
                .from('profiles')
                .select('full_name, role')
                .eq('id', user.id)
                .single()
            ).data,
            is_active: true,
          }
        : profileRes.data;

    const role = profile?.role;
    const hasName = Boolean(profile?.full_name?.trim());
    const isActive = profile?.is_active !== false;

    // 0. DEACTIVATED ACCOUNT CHECK
    if (!isActive) {
      if (!isDisabledPage && !pathname.startsWith('/feedback')) {
        return redirectWithCookies(new URL('/account-disabled', request.url));
      }
      const res = getResponse();
      res.headers.set('Cache-Control', 'private, no-store');
      return res;
    }

    if (isActive && isDisabledPage) {
      return redirectWithCookies(new URL('/', request.url));
    }

    // 1. ONBOARDING CHECK (no name yet -> collect full name)
    if (!hasName && !isOnOnboarding && !pathname.startsWith('/feedback')) {
      return redirectWithCookies(new URL('/onboarding', request.url));
    }

    // 2. PENDING APPROVAL CHECK (has name, awaiting admin role assignment)
    if (!role && hasName && !isPendingPage && !pathname.startsWith('/feedback')) {
      return redirectWithCookies(new URL('/pending-approval', request.url));
    }

    // 3. ALREADY APPROVED USER ON AUTH/HOLDING PAGES -> send straight into the app
    if (role && hasName && (isOnLogin || isOnOnboarding || isPendingPage)) {
      const next = sanitizeNext(request.nextUrl.searchParams.get('next'));
      return redirectWithCookies(new URL(next, request.url));
    }

    // 4. ADMIN ROUTE PROTECTION
    const isAdminRoute = pathname.startsWith('/admin');
    const isManageUsers = pathname.startsWith('/admin/users');

    if (isAdminRoute && isManageUsers && role !== 'Admin') {
      return redirectWithCookies(new URL('/admin', request.url));
    }
  }

  const res = getResponse();
  if (user) {
    res.headers.set('Cache-Control', 'private, no-store');
  }
  return res;
}

export const config = {
  matcher: [
    /*
     * Runs on PAGE requests only (excludes _next and static assets).
     */
    '/((?!_next|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|otf|css|js|map)$).*)',
  ],
};
