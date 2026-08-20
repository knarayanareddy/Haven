import { HavenClient } from '../services/havenClient';
import { claimNextOfflineAction, completeOfflineAction, markOfflineActionFailed } from '../services/sqliteOfflineQueue';
import { resilientCall } from './networkResilience';

export type SyncState = 'idle' | 'syncing' | 'paused_offline' | 'failed';

export class OfflineSyncMachine {
  private state: SyncState = 'idle';
  get current() { return this.state; }

  async sync(client: HavenClient) {
    this.state = 'syncing';
    let action = claimNextOfflineAction();

    while (action !== null) {
      const currentAction = action;
      try {
        const payloadWithIdem = { ...(currentAction.payload as Record<string, unknown>), idempotency_key: currentAction.idempotencyKey };
        await resilientCall(async () => dispatchOfflineAction(client, currentAction.type, payloadWithIdem));
        completeOfflineAction(currentAction.idempotencyKey);
        action = claimNextOfflineAction();
      } catch (_) {
        markOfflineActionFailed(currentAction.idempotencyKey);
        this.state = 'failed';
        return;
      }
    }
    this.state = 'idle';
  }

  pauseOffline() { this.state = 'paused_offline'; }
  reset() { this.state = 'idle'; }
}

async function dispatchOfflineAction(client: HavenClient, type: string, payload: Record<string, unknown>) {
  switch (type) {
    case 'CONFIRM_MEDICATION':
      return client.voice({ ...payload, transcript_text: String(payload.transcript_text ?? 'I took it'), elder_id: String(payload.elder_id ?? ''), screen_id: String(payload.screen_id ?? 'PILLS') } as never);
    case 'SEND_MESSAGE':
      return client.sendFamilyMessage(payload);
    case 'WELLNESS_CHECKIN':
    case 'DAILY_CHECKIN':
      return client.wellnessCheckin({
        elder_id: payload.elder_id,
        checkin_type: payload.checkin_type ?? payload.period ?? 'ad_hoc',
        mood_score: payload.mood_score ?? payload.mood,
        captured_via: 'offline_sync',
        idempotency_key: payload.idempotency_key,
      });
    case 'CONSENT_TOGGLE':
    case 'CONSENT_PACK_DECIDE':
      return client.updateConsent(payload);
    case 'OPT_IN_BUURT':
      return client.restWrite('neighbourhood_profiles', 'POST', payload);
    case 'BUURT_MATCH':
      return client.buurtMatch(payload);
    case 'SCAM_COACHING':
      return client.scamCoaching(payload);
    case 'PENDING_CONFIRMATION':
    case 'DENY_MEDICATION':
    case 'FALL_RESPONSE':
      if (payload.confirmation_id) return client.pendingConfirmationRespond(payload);
      return client.screenData(payload);
    case 'RESOLVE_SCAM':
      return client.restWrite(`scam_events?id=eq.${payload.event_id}`, 'PATCH', { elder_dismissed: true, elder_dismissed_at: new Date().toISOString() });
    case 'TOGGLE_TASK':
      return client.restWrite(`tasks?id=eq.${payload.task_id}`, 'PATCH', {
        completed: payload.completed ?? true,
        completed_at: payload.completed === false ? null : new Date().toISOString(),
      });
    case 'SNOOZE_MEDICATION':
      return client.restWrite(`medication_reminders?medication_id=eq.${payload.medication_id}&status=in.(gepland,herinnerd,gesnoozed_1)`, 'PATCH', { status: 'gesnoozed_1' });
    case 'TOGGLE_NIGHT':
      return client.restWrite(`elder_profiles?elder_id=eq.${payload.elder_id}`, 'PATCH', { night_mode_active: payload.night_mode_active });
    case 'LOCATION_INGEST':
      return client.locationIngest(payload);
    default:
      return client.screenData(payload);
  }
}
