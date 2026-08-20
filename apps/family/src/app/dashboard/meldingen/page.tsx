import { DashboardCard } from '../../../components/DashboardCard';
import { AlertList, AlertRow } from '../../../components/AlertList';
import { familyRest, getFamilySession, resolveElderId } from '../../../lib/familySession';

export default async function AlertsPage() {
  const { session, error } = await getFamilySession();
  if (!session) {
    return <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}><DashboardCard title="Alerts" subtitle="SCHILD"><p>{error}</p></DashboardCard></main>;
  }
  const elderId = await resolveElderId(session);
  const rows = elderId
    ? await familyRest<Array<Record<string, unknown>>>(session, `scam_events?elder_id=eq.${elderId}&select=id,alert_level,explanation_nl,channel,created_at,score_composite&order=created_at.desc&limit=20`).catch(() => [])
    : [];
  const alerts: AlertRow[] = rows.map((a) => ({
    id: String(a.id),
    level: (['amber', 'rood', 'zwart'].includes(String(a.alert_level)) ? String(a.alert_level) : 'none') as AlertRow['level'],
    channel: String(a.channel ?? 'onbekend'),
    score: Number(a.score_composite ?? 0),
    explanation_nl: String(a.explanation_nl ?? ''),
    explanation_en: '',
    created_at: String(a.created_at ?? new Date().toISOString()),
    family_notified: true,
  }));
  return (
    <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}>
      <DashboardCard title="Alerts" subtitle="SCHILD — explanation instead of panic">
        <AlertList alerts={alerts} />
      </DashboardCard>
    </main>
  );
}
