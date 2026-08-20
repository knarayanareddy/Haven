// ─── Vision Family Dashboard: Care Tab ───
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { colors } from '@haven/ui/src/tokens';
import { StatusBadge } from '@haven/ui/src/visionComponents';
import { useAuth } from '../../auth/AuthProvider';

interface CareTabProps {
  locale: string;
  elderId?: string;
}

export function CareTab({ locale, elderId }: CareTabProps) {
  const nl = locale.startsWith('nl');
  const { session } = useAuth();
  const [visits, setVisits] = useState<Array<{ id: string; date: string; note: string }>>([]);

  useEffect(() => {
    if (!session || !elderId) return;
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    if (!url) return;
    fetch(`${url}/rest/v1/carer_visit_logs?elder_id=eq.${elderId}&select=id,visit_date,observations_nl&order=visit_date.desc&limit=10`, {
      headers: {
        authorization: `Bearer ${session.access_token}`,
        apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? session.access_token,
      },
    })
      .then((r) => r.json())
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        setVisits(rows.map((v: Record<string, unknown>) => ({
          id: String(v.id),
          date: String(v.visit_date ?? ''),
          note: String(v.observations_nl ?? ''),
        })));
      })
      .catch(() => undefined);
  }, [session, elderId]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.linen }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ fontSize: 16, fontWeight: '900', fontFamily: 'Nunito-Black', color: colors.ink }}>
        🩺 WACHT — {nl ? 'Zorg Overdracht' : 'Care Handover'}
      </Text>
      {visits.length === 0 && (
        <Text style={{ fontSize: 14, color: colors.graphite, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>
          {nl ? 'Nog geen zorgbezoeken zichtbaar.' : 'No care visits visible yet.'}
        </Text>
      )}
      {visits.map((visit) => (
        <View key={visit.id} style={{
          borderRadius: 18, padding: 16, backgroundColor: colors.paper,
          borderWidth: 1, borderColor: colors.mist, gap: 10,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 15, fontWeight: '900', fontFamily: 'Nunito-Black', color: colors.ink }}>{visit.date}</Text>
            <StatusBadge status="green" label={nl ? 'bezoek' : 'visit'} />
          </View>
          <View style={{ backgroundColor: colors.mist, borderRadius: 14, padding: 10 }}>
            <Text style={{ fontSize: 14, color: colors.ink, fontWeight: '600', fontFamily: 'Nunito-SemiBold' }}>{visit.note || '—'}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
