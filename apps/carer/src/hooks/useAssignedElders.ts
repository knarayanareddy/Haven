import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';

export interface AssignedElder {
  id: string;
  name: string;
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

export function useAssignedElders() {
  const { supabase, session } = useAuth();
  const [elders, setElders] = useState<AssignedElder[]>([]);
  const [loading, setLoading] = useState(!!session);

  const refresh = useCallback(async () => {
    const carerId = sessionUserId(session);
    if (!session || !carerId) {
      setElders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data: rels } = await supabase
      .from('carer_relationships')
      .select('elder_id')
      .eq('carer_member_id', carerId)
      .eq('is_active', true)
      .eq('elder_consented', true);

    const ids = (rels ?? []).map((r: { elder_id: string }) => r.elder_id).filter(Boolean);
    if (ids.length === 0) {
      setElders([]);
      setLoading(false);
      return;
    }
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, preferred_name, full_name')
      .in('id', ids);

    setElders((profiles ?? []).map((p: { id: string; preferred_name?: string; full_name?: string }) => ({
      id: p.id,
      name: p.preferred_name ?? p.full_name ?? 'Cliënt',
    })));
    setLoading(false);
  }, [session, supabase]);

  useEffect(() => { refresh().catch(() => setLoading(false)); }, [refresh]);

  return { elders, loading, refresh, carerId: sessionUserId(session) };
}
