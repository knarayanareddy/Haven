import { DashboardCard } from '../../../components/DashboardCard';
import { familyRest, getFamilySession, resolveElderId } from '../../../lib/familySession';

export default async function BuurtPage() {
  const { session, error } = await getFamilySession();
  if (!session) {
    return <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}><DashboardCard title="Neighbourhood" subtitle="Counts only"><p>{error}</p></DashboardCard></main>;
  }
  const elderId = await resolveElderId(session);
  const profile = elderId
    ? await familyRest<Array<{ is_active?: boolean; postcode_pc4?: string }>>(session, `neighbourhood_profiles?elder_id=eq.${elderId}&select=is_active,postcode_pc4`).catch(() => [])
    : [];
  const connections = elderId
    ? await familyRest<Array<{ status?: string }>>(session, `neighbourhood_connections?or=(initiator_elder_id.eq.${elderId},recipient_elder_id.eq.${elderId})&select=status`).catch(() => [])
    : [];
  const accepted = connections.filter((c) => c.status === 'accepted').length;
  return (
    <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}>
      <DashboardCard title="Neighbourhood" subtitle="Third-party identities stay hidden">
        <p>Active: {profile[0]?.is_active ? 'yes' : 'no'}</p>
        <p>PC4: {profile[0]?.postcode_pc4 ?? '—'}</p>
        <p>Accepted connections (counts only): {accepted}</p>
      </DashboardCard>
    </main>
  );
}
