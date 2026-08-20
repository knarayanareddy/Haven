import { DashboardCard } from '../../../components/DashboardCard';
import { MedicationList } from '../../../components/MedicationList';
import { familyRest, getFamilySession, resolveElderId } from '../../../lib/familySession';
import type { ReminderStatus } from '@haven/contracts/src/haven';

export default async function MedicationsPage() {
  const { session, error } = await getFamilySession();
  if (!session) {
    return <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}><DashboardCard title="Medicines" subtitle="Visible with elder medication consent"><p>{error}</p></DashboardCard></main>;
  }
  const elderId = await resolveElderId(session);
  if (!elderId) {
    return <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}><DashboardCard title="Medicines" subtitle="Visible with elder medication consent"><p>No consented elder relationship.</p></DashboardCard></main>;
  }
  const today = new Date().toISOString().slice(0, 10);
  const reminders = await familyRest<Array<Record<string, unknown>>>(session, `medication_reminders?elder_id=eq.${elderId}&scheduled_time=gte.${today}T00:00:00&select=id,status,scheduled_time,medication_id&order=scheduled_time.asc`).catch(() => []);
  return (
    <main style={{ padding: 32, background: '#F5F3EE', minHeight: '100vh' }}>
      <DashboardCard title="Medicines" subtitle="Visible with elder medication consent">
        <MedicationList medications={reminders.map((r) => ({
          id: String(r.id),
          status: r.status as ReminderStatus,
          scheduled_time: String(r.scheduled_time),
          medication_name_nl: String(r.medication_id),
        }))} />
      </DashboardCard>
    </main>
  );
}
