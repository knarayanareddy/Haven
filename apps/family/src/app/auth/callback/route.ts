import { NextRequest, NextResponse } from 'next/server';
import { PKCE_COOKIE } from '../../../lib/pkce';

function redirectToLogin(request: NextRequest, reason: string) {
  const url = new URL('/inloggen', request.url);
  url.searchParams.set('error', reason);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const inbound = new URL(request.url);
  if (inbound.searchParams.get('error')) {
    return redirectToLogin(request, inbound.searchParams.get('error_description') ?? 'auth_error');
  }

  const code = inbound.searchParams.get('code');
  const verifier = request.cookies.get(PKCE_COOKIE)?.value;
  if (!code || !verifier) {
    return redirectToLogin(request, 'missing_pkce');
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return redirectToLogin(request, 'not_configured');
  }

  const tokenResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=pkce`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  });
  const tokens = await tokenResponse.json().catch(() => ({})) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
  };
  if (!tokenResponse.ok || !tokens.access_token) {
    return redirectToLogin(request, tokens.error_description ?? 'pkce_exchange_failed');
  }

  const destination = new URL('/dashboard', request.url);
  const response = NextResponse.redirect(destination);
  const secure = process.env.NODE_ENV === 'production';
  response.cookies.set('sb-access-token', tokens.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  if (tokens.refresh_token) {
    response.cookies.set('sb-refresh-token', tokens.refresh_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  response.cookies.set(PKCE_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 0 });
  return response;
}
