import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';

export interface LinkedElder {
  id: string;
  name: string;
  familyName: string;
}

function sessionUserId(session: { access_token?: string } | null): string | null {
  const directUser = (session as unknown as { user?: { id?: string } } | null)?.user?.id;
  if (directUser) return directUser;
  const token = session?.access_token;
  if (!token) return null;
  try {
    const [, payload] = token.split('.');
    return JSON.parse(atob(payload))?.sub ?? null;
  } catch {
    return null;
  }
}

export function useLinkedElder() {
  const { supabase, session } = useAuth();
  const [elder, setElder] = useState<LinkedElder | null>(null);
  const [familyName, setFamilyName] = useState('Familie');
  const [loading, setLoading] = useState(!!session);

  useEffect(() => {
    const userId = sessionUserId(session);
    if (!session || !userId) {
      setElder(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: me } = await supabase.from('profiles').select('preferred_name, full_name').eq('id', userId).maybeSingle();
      if (me && !cancelled) setFamilyName(me.preferred_name ?? me.full_name ?? 'Familie');
      const { data: rels } = await supabase
        .from('family_relationships')
        .select('elder_id, is_primary')
        .eq('family_member_id', userId)
        .eq('is_active', true)
        .eq('elder_consented', true)
        .order('is_primary', { ascending: false })
        .limit(1);
      const elderId = rels?.[0]?.elder_id as string | undefined;
      if (!elderId) {
        if (!cancelled) { setElder(null); setLoading(false); }
        return;
      }
      const { data: profile } = await supabase.from('profiles').select('preferred_name, full_name').eq('id', elderId).maybeSingle();
      if (!cancelled) {
        setElder({
          id: elderId,
          name: profile?.preferred_name ?? profile?.full_name ?? 'Elder',
          familyName: me?.preferred_name ?? me?.full_name ?? 'Familie',
        });
        setLoading(false);
      }
    })().catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [session, supabase]);

  return { elder, familyName: elder?.familyName ?? familyName, loading, session };
}
