// src/app/auth/callback/route.ts
//
// Handles BOTH Supabase email verification flows so confirmation & password-reset links work
// reliably across any device, browser, or email client:
//   1. Token hash (`?token_hash=...&type=email|signup|recovery|magiclink`) -> verifyOtp()
//   2. PKCE code (`?code=...`) -> exchangeCodeForSession()
import { type EmailOtpType } from '@supabase/supabase-js';
import { type NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

function getOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') ?? 'https';
  if (forwardedHost && process.env.NODE_ENV !== 'development') {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

function sanitizeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = getOrigin(request);

  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const code = searchParams.get('code');
  const errorDescription = searchParams.get('error_description');
  const rawNext = searchParams.get('next');
  const next = sanitizeNext(
    rawNext ?? (type === 'recovery' ? '/login?mode=update-password' : '/'),
  );

  if (errorDescription) {
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('error', errorDescription);
    return NextResponse.redirect(loginUrl);
  }

  const supabase = await createClient();

  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set(
      'error',
      'This email link has expired or was already used. Sign in below or request a new link.',
    );
    return NextResponse.redirect(loginUrl);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set(
      'error',
      'Could not verify your link (it may have expired or been opened in a different browser). Try signing in directly below.',
    );
    return NextResponse.redirect(loginUrl);
  }

  const loginUrl = new URL('/login', origin);
  loginUrl.searchParams.set(
    'error',
    'Invalid authentication link. Please sign in or request a new email.',
  );
  return NextResponse.redirect(loginUrl);
}
