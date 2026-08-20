import { DashboardCard } from '../../../components/DashboardCard';
import { familyRest, getFamilySession, resolveElderId } from '../../../lib/familySession';

export default async function CarePage() {
  const { session, error } = await getFamilySession();
  if (!session) {
    return <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}><DashboardCard title="Care" subtitle="WACHT"><p>{error}</p></DashboardCard></main>;
  }
  const elderId = await resolveElderId(session);
  const visits = elderId
    ? await familyRest<Array<{ visit_date?: string; observations_nl?: string }>>(session, `carer_visit_logs?elder_id=eq.${elderId}&select=visit_date,observations_nl&order=visit_date.desc&limit=10`).catch(() => [])
    : [];
  return (
    <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}>
      <DashboardCard title="Care" subtitle="Visit notes visible with consent">
        {visits.length === 0 ? <p>No visit notes yet.</p> : (
          <ul>
            {visits.map((v, i) => (
              <li key={i}><strong>{v.visit_date}</strong> — {v.observations_nl || '—'}</li>
            ))}
          </ul>
        )}
      </DashboardCard>
    </main>
  );
}
