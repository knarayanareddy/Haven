import { DashboardCard } from '../../../components/DashboardCard';
import { familyRest, getFamilySession, resolveElderId } from '../../../lib/familySession';

export default async function LocationPage() {
  const { session, error } = await getFamilySession();
  if (!session) {
    return <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}><DashboardCard title="Location" subtitle="Fuzzed privacy model"><p>{error}</p></DashboardCard></main>;
  }
  const elderId = await resolveElderId(session);
  const events = elderId
    ? await familyRest<Array<{ event_type?: string; created_at?: string }>>(session, `location_events?elder_id=eq.${elderId}&select=event_type,created_at&order=created_at.desc&limit=10`).catch(() => [])
    : [];
  return (
    <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}>
      <DashboardCard title="Location" subtitle="Fuzzed privacy model">
        <p>Only approximate safe-zone events are shown. Precise coordinates are blocked at column level and nulled after 24 hours.</p>
        {events.length === 0 ? <p>No recent safe-zone events.</p> : (
          <ul>
            {events.map((e, i) => (
              <li key={i}>{e.event_type} · {e.created_at ? new Date(e.created_at).toLocaleString('nl-NL') : ''}</li>
            ))}
          </ul>
        )}
      </DashboardCard>
    </main>
  );
}
