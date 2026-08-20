import { NextRequest, NextResponse } from 'next/server';
import { generatePkcePair, PKCE_COOKIE, pkceCookieOptions } from '../../../../lib/pkce';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({})) as { email?: string };
  const email = String(body.email ?? '').trim();
  if (!email.includes('@')) {
    return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 500 });
  }

  const { verifier, challenge } = generatePkcePair();
  const redirectTo = new URL('/auth/callback', request.url).toString();
  const response = await fetch(`${supabaseUrl}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      email,
      create_user: true,
      code_challenge: challenge,
      code_challenge_method: 's256',
      gotrue_meta_security: {},
      options: { emailRedirectTo: redirectTo },
    }),
  });
  if (!response.ok) {
    const json = await response.json().catch(() => ({}));
    return NextResponse.json({ error: (json as { msg?: string; error_description?: string }).msg ?? 'Could not send magic link' }, { status: 400 });
  }

  const result = NextResponse.json({ ok: true });
  result.cookies.set(PKCE_COOKIE, verifier, pkceCookieOptions(process.env.NODE_ENV === 'production'));
  return result;
}
