import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'Browser-supplied access tokens are not accepted. Complete sign-in via the PKCE callback.' },
    { status: 400 },
  );
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete('sb-access-token');
  response.cookies.delete('sb-refresh-token');
  response.cookies.delete('haven-elder-id');
  response.cookies.delete('haven-pkce-verifier');
  return response;
}
