import { cookies } from 'next/headers';

export interface FamilySession {
  supabaseUrl: string;
  supabaseAnonKey: string | null;
  accessToken: string;
  elderId: string | null;
  elderName: string;
}

export async function getFamilySession(): Promise<{ session: FamilySession | null; error: string | null }> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? null;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? null;
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get('sb-access-token')?.value ?? null;
  const accessToken = cookieToken ?? process.env.HAVEN_FAMILY_ACCESS_TOKEN ?? null;
  const elderId = cookieStore.get('haven-elder-id')?.value ?? process.env.HAVEN_FAMILY_ELDER_ID ?? null;
  const elderName = process.env.HAVEN_FAMILY_ELDER_NAME ?? 'Elder';

  if (!supabaseUrl || !accessToken) {
    return {
      session: null,
      error: 'Family dashboard requires a signed-in session or HAVEN_FAMILY_ACCESS_TOKEN plus NEXT_PUBLIC_SUPABASE_URL.',
    };
  }

  return {
    session: {
      supabaseUrl,
      supabaseAnonKey,
      accessToken,
      elderId,
      elderName,
    },
    error: null,
  };
}

export async function familyRest<T>(session: FamilySession, path: string): Promise<T> {
  const response = await fetch(`${session.supabaseUrl}/rest/v1/${path}`, {
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      apikey: session.supabaseAnonKey ?? session.accessToken,
      accept: 'application/json',
    },
    cache: 'no-store',
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((json as { message?: string }).message ?? 'Family data request failed');
  return json as T;
}

export async function familyInvoke<T>(session: FamilySession, fn: string, body: unknown): Promise<T> {
  const response = await fetch(`${session.supabaseUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      apikey: session.supabaseAnonKey ?? session.accessToken,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body ?? {}),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((json as { error?: string }).error ?? `${fn} failed`);
  return json as T;
}

export async function resolveElderId(session: FamilySession): Promise<string | null> {
  if (session.elderId) return session.elderId;
  const rows = await familyRest<Array<{ elder_id: string }>>(
    session,
    'family_relationships?select=elder_id,is_primary,is_active&is_active=eq.true&order=is_primary.desc&limit=1',
  );
  return rows[0]?.elder_id ?? null;
}
