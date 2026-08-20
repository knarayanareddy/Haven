import { useCallback } from 'react';
import { Alert, Linking, Share } from 'react-native';
import { useTranslation } from '@haven/i18n';
import { useAuth } from '../auth/AuthProvider';
import { useHavenClient } from './useHavenClient';
import { enqueueOfflineAction } from '../services/sqliteOfflineQueue';
import type { OfflineActionType } from '../services/offlineQueue';
import { classifyNetworkError } from '../state/networkResilience';
import { translateElderError } from '../services/errorMapper';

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

const CONSENT_TYPE_MAP: Record<string, string> = {
  medicationView: 'medication_data',
  locationView: 'location_data',
  companionMemory: 'companion_memory',
  buurtIdentity: 'buurt_connector',
  weeklyDigest: 'weekly_digest',
  voiceRecording: 'voice_recordings',
  familiarVoice: 'familiar_voice',
};

const RELATIONSHIP_PERMISSION_MAP: Record<string, string> = {
  medicationView: 'can_view_medications',
  locationView: 'can_view_location_events',
};

export function useHavenActions(screenId: string) {
  const { session, supabase, signOut } = useAuth();
  const { locale, setLocale, t } = useTranslation();
  const client = useHavenClient();
  const elderId = sessionUserId(session);

  const runLive = useCallback(async (
    type: OfflineActionType,
    payload: Record<string, unknown>,
    online: () => Promise<unknown>,
    successMsg?: string,
  ) => {
    if (!client || !elderId) {
      try { enqueueOfflineAction(type, { ...payload, elder_id: elderId }); } catch { /* sqlite unavailable */ }
      Alert.alert('HAVEN', t('actions.take_offline.alert'));
      return;
    }
    try {
      await online();
      if (successMsg) Alert.alert('HAVEN', successMsg);
    } catch (error) {
      if (classifyNetworkError(error) === 'offline') {
        try { enqueueOfflineAction(type, { ...payload, elder_id: elderId }); } catch { /* sqlite unavailable */ }
        Alert.alert('HAVEN', t('actions.take_offline_fallback.alert'));
        return;
      }
      Alert.alert(t('haven_explanation_title'), translateElderError(error));
    }
  }, [client, elderId, t]);

  const handlePrimaryAction = useCallback(async (actionId: string) => {
    if (actionId === 'EMERGENCY') {
      Alert.alert(
        'HAVEN',
        t('actions.emergency.alert'),
        [
          {
            text: 'Bel 112',
            onPress: () => Linking.openURL('tel:112').catch(() => undefined),
            style: 'destructive',
          },
          { text: 'Annuleren', style: 'cancel' },
        ],
      );
      return;
    }

    if (actionId === 'CALL_FAMILY' || actionId.startsWith('CALL_FAMILY:')) {
      const familyId = actionId.includes(':') ? actionId.split(':')[1] : null;
      if (client && elderId) {
        await runLive('SEND_MESSAGE', { elder_id: elderId }, async () => {
          await client.videoCallCreate({ elder_id: elderId, callee_id: familyId, provider: 'daily' });
        }, t('actions.call_family.alert'));
        return;
      }
      Alert.alert('HAVEN', t('actions.call_family.alert'));
      return;
    }

    if (actionId === 'LANG_TOGGLE' || actionId === 'TOGGLE_LANG') {
      const next = locale === 'nl-NL' ? 'en-GB' : 'nl-NL';
      setLocale(next);
      if (elderId) {
        await supabase.from('profiles').update({ locale: next }).eq('id', elderId);
      }
      Alert.alert('HAVEN', next === 'nl-NL' ? 'Taal ingesteld op Nederlands.' : 'Language set to English.');
      return;
    }

    if (actionId === 'CONTRAST_TOGGLE' || actionId === 'TOGGLE_CONTRAST') {
      if (!elderId) {
        Alert.alert('HAVEN', t('actions.live_signin_required.alert'));
        return;
      }
      const { data } = await supabase.from('profiles').select('high_contrast').eq('id', elderId).maybeSingle();
      const next = !(data?.high_contrast ?? false);
      await supabase.from('profiles').update({ high_contrast: next }).eq('id', elderId);
      Alert.alert('HAVEN', next
        ? (locale === 'nl-NL' ? 'Hoog contrast is aangezet.' : 'High contrast is on.')
        : (locale === 'nl-NL' ? 'Hoog contrast is uitgezet.' : 'High contrast is off.'));
      return;
    }

    if (actionId === 'FONT_BIGGER' || actionId === 'TOGGLE_FONTSIZE') {
      if (!elderId) {
        Alert.alert('HAVEN', t('actions.live_signin_required.alert'));
        return;
      }
      const { data } = await supabase.from('profiles').select('font_size_multiplier').eq('id', elderId).maybeSingle();
      const current = Number(data?.font_size_multiplier ?? 1);
      const next = current > 1 ? 1 : 1.3;
      await supabase.from('profiles').update({ font_size_multiplier: next }).eq('id', elderId);
      Alert.alert('HAVEN', next > 1
        ? (locale === 'nl-NL' ? 'Grotere tekst is aangezet.' : 'Larger text is on.')
        : (locale === 'nl-NL' ? 'Standaard tekstgrootte hersteld.' : 'Standard text size restored.'));
      return;
    }

    if (actionId === 'TELL_PILLS') {
      if (client && elderId) {
        await runLive('CONFIRM_MEDICATION', { elder_id: elderId, screen_id: 'PILLS' }, async () => {
          const result = await client.voice({
            elder_id: elderId,
            screen_id: 'PILLS',
            transcript_text: locale === 'nl-NL' ? 'Vertel over mijn pillen' : 'Tell me about my pills',
            locale,
          });
          Alert.alert('HAVEN', result.response_text ?? t('actions.tell_pills.alert'));
        });
        return;
      }
      Alert.alert('HAVEN', t('actions.tell_pills.alert'));
      return;
    }

    if (actionId === 'REVIEW_ALERTS') {
      Alert.alert('HAVEN', t('actions.review_alerts.alert'));
      return;
    }

    if (actionId === 'SEND_HEART' || actionId === 'SEND_OK') {
      const kind = actionId === 'SEND_HEART' ? 'heart' : 'ok';
      const content = kind === 'heart' ? '❤️' : '👍';
      await runLive('SEND_MESSAGE', { message_type: 'tekst', content_nl: content }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.sendFamilyMessage({
          elder_id: elderId,
          sender_id: elderId,
          sender_role: 'elder',
          message_type: 'tekst',
          content_nl: content,
          content_en: content,
        });
      }, kind === 'heart' ? t('actions.send_heart.alert') : t('actions.send_ok.alert'));
      return;
    }

    if (actionId.startsWith('SEND_MESSAGE:')) {
      const content = actionId.slice('SEND_MESSAGE:'.length);
      await runLive('SEND_MESSAGE', { message_type: 'tekst', content_nl: content }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.sendFamilyMessage({
          elder_id: elderId,
          sender_id: elderId,
          sender_role: 'elder',
          message_type: 'tekst',
          content_nl: content,
          content_en: content,
        });
      }, t('actions.send_message.alert'));
      return;
    }

    if (actionId === 'RECORD_STORY' || actionId === 'TALK') {
      if (client && elderId) {
        await runLive('SEND_MESSAGE', { elder_id: elderId, screen_id: 'STEM' }, async () => {
          await client.voice({
            elder_id: elderId,
            screen_id: 'STEM',
            transcript_text: locale === 'nl-NL' ? 'Ik wil een verhaal vertellen' : 'I want to tell a story',
            locale,
          });
        }, t('actions.talk.alert'));
        return;
      }
      Alert.alert('HAVEN', t('actions.talk.alert'));
      return;
    }

    if (actionId === 'BUURT_MATCH' || actionId === 'BUURT_INTRO' || actionId.startsWith('BUURT_CONNECT:')) {
      const connectionId = actionId.startsWith('BUURT_CONNECT:') ? actionId.split(':')[1] : undefined;
      await runLive('BUURT_MATCH', { elder_id: elderId, action: connectionId ? 'accept_request' : 'request_connection', connection_id: connectionId }, async () => {
        if (!client || !elderId) throw new Error('offline');
        const result = await client.buurtMatch({
          elder_id: elderId,
          action: connectionId ? 'accept_request' : 'request_connection',
          connection_id: connectionId,
        }) as { message_nl?: string; message_en?: string };
        Alert.alert('HAVEN', locale === 'nl-NL' ? (result.message_nl ?? t('actions.buurt_privacy.alert')) : (result.message_en ?? t('actions.buurt_privacy.alert')));
      });
      return;
    }

    if (actionId === 'OPT_IN_BUURT' || actionId.startsWith('OPT_IN_BUURT:')) {
      const pc4 = actionId.includes(':') ? actionId.split(':')[1] : '';
      if (!/^\d{4}$/.test(pc4)) {
        Alert.alert('HAVEN', locale === 'nl-NL'
          ? 'Vul uw 4-cijferige postcode (PC4) in om Buurt te activeren.'
          : 'Enter your 4-digit postcode (PC4) to activate Neighbourhood.');
        return;
      }
      await runLive('OPT_IN_BUURT', { elder_id: elderId, postcode_pc4: pc4, is_active: true }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.restWrite('neighbourhood_profiles?on_conflict=elder_id', 'POST', {
          elder_id: elderId,
          postcode_pc4: pc4,
          is_active: true,
          opted_in_at: new Date().toISOString(),
        });
      }, locale === 'nl-NL' ? 'Buurtverbinder is geactiveerd. Uw naam blijft privé tot u ja zegt.' : 'Neighbourhood is on. Your name stays private until you say yes.');
      return;
    }

    if (actionId.startsWith('BUURT_INTEREST:')) {
      const tagKey = actionId.split(':')[1]?.toLowerCase();
      if (!client || !elderId || !tagKey) return;
      const tags = await client.rest<Array<{ id: string; tag_key: string }>>(`interest_tags?tag_key=eq.${encodeURIComponent(tagKey)}&select=id,tag_key`);
      const tag = tags[0];
      if (!tag) {
        Alert.alert('HAVEN', locale === 'nl-NL' ? 'Deze interesse is niet beschikbaar.' : 'This interest is not available.');
        return;
      }
      await client.restWrite('elder_interest_tags', 'POST', { elder_id: elderId, tag_id: tag.id });
      Alert.alert('HAVEN', locale === 'nl-NL' ? 'Interesse opgeslagen.' : 'Interest saved.');
      return;
    }

    if (actionId === 'CRISIS') {
      Alert.alert('HAVEN', t('actions.crisis.alert'), [
        { text: 'Bel 112', style: 'destructive', onPress: () => Linking.openURL('tel:112').catch(() => undefined) },
        {
          text: locale === 'nl-NL' ? 'Waarschuw familie' : 'Alert family',
          onPress: async () => {
            if (!client || !elderId) return;
            await client.voice({
              elder_id: elderId,
              screen_id: screenId,
              transcript_text: locale === 'nl-NL' ? 'Help, ik heb hulp nodig' : 'Help, I need assistance',
              locale,
            });
          },
        },
        { text: 'Annuleren', style: 'cancel' },
      ]);
      return;
    }

    if (actionId === 'SCAN_DOC' || actionId === 'SCAN_MED') {
      Alert.alert('HAVEN', t('actions.scan_doc.alert'));
      return;
    }

    if (actionId === 'IS_THIS_REAL' || actionId.startsWith('IS_THIS_REAL:')) {
      const prompt = actionId.startsWith('IS_THIS_REAL:') ? actionId.slice('IS_THIS_REAL:'.length) : '';
      if (!prompt.trim()) {
        Alert.alert('HAVEN', locale === 'nl-NL'
          ? 'Beschrijf kort wat u hoorde of las. Tik daarna opnieuw op Is dit echt?'
          : 'Briefly describe what you heard or read, then tap Is this real? again.');
        return;
      }
      await runLive('SCAM_COACHING', { elder_id: elderId, channel: 'in_person', elder_prompt: prompt }, async () => {
        if (!client || !elderId) throw new Error('offline');
        const result = await client.scamCoaching({
          elder_id: elderId,
          channel: 'in_person',
          elder_prompt: prompt,
          locale,
        }) as { summary?: string; recommended_actions?: { next_step?: string; safe_script?: string } };
        Alert.alert('HAVEN', result.summary ?? result.recommended_actions?.next_step ?? t('actions.is_this_real.alert'));
      });
      return;
    }

    if (actionId.startsWith('RESOLVE_SCAM:')) {
      const eventId = actionId.split(':')[1];
      await runLive('RESOLVE_SCAM', { event_id: eventId }, async () => {
        if (!client) throw new Error('offline');
        await client.restWrite(`scam_events?id=eq.${eventId}`, 'PATCH', {
          elder_dismissed: true,
          elder_dismissed_at: new Date().toISOString(),
        });
      }, t('actions.resolve_scam.alert'));
      return;
    }

    if (actionId.startsWith('TOGGLE_TASK:')) {
      const taskId = actionId.split(':')[1];
      await runLive('TOGGLE_TASK', { task_id: taskId, completed: true }, async () => {
        if (!client) throw new Error('offline');
        await client.restWrite(`tasks?id=eq.${taskId}`, 'PATCH', {
          completed: true,
          completed_at: new Date().toISOString(),
        });
      }, t('actions.toggle_task.alert'));
      return;
    }

    if (actionId === 'TOGGLE_NIGHT') {
      await runLive('TOGGLE_NIGHT', { elder_id: elderId }, async () => {
        if (!client || !elderId) throw new Error('offline');
        const rows = await client.rest<Array<{ night_mode_active: boolean }>>(`elder_profiles?elder_id=eq.${elderId}&select=night_mode_active`);
        const next = !(rows[0]?.night_mode_active ?? false);
        await client.restWrite(`elder_profiles?elder_id=eq.${elderId}`, 'PATCH', { night_mode_active: next });
        Alert.alert('HAVEN', next
          ? (locale === 'nl-NL' ? 'Nachtmodus is aan.' : 'Night mode is on.')
          : (locale === 'nl-NL' ? 'Nachtmodus is uit.' : 'Night mode is off.'));
      });
      return;
    }

    if (actionId === 'WELLNESS_GOOD' || actionId === 'WELLNESS_OK' || actionId.startsWith('CHECKIN:')) {
      let period = 'morning';
      let mood = actionId === 'WELLNESS_GOOD' ? 5 : 3;
      if (actionId.startsWith('CHECKIN:')) {
        const parts = actionId.split(':');
        period = parts[1] ?? 'morning';
        if (period.startsWith('checkin')) period = period.replace('checkin', '').toLowerCase() || 'morning';
        mood = Number(parts[2] ?? mood);
      }
      const checkinType = period.includes('midday') ? 'midday' : period.includes('evening') ? 'evening' : period.includes('morning') ? 'morning' : 'ad_hoc';
      await runLive('WELLNESS_CHECKIN', { elder_id: elderId, checkin_type: checkinType, mood_score: mood }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.wellnessCheckin({
          elder_id: elderId,
          checkin_type: checkinType,
          mood_score: mood,
          captured_via: 'elder_app',
        });
      }, actionId === 'WELLNESS_GOOD' ? t('actions.wellness_good.alert') : t('actions.checkin_received.alert', { period: checkinType }));
      return;
    }

    if (actionId === 'COGNITIVE') {
      Alert.alert('HAVEN', t('actions.cognitive.alert'), [
        {
          text: locale === 'nl-NL' ? 'Opslaan' : 'Save',
          onPress: async () => {
            if (!client || !elderId) return;
            const weekday = new Date().toLocaleDateString(locale, { weekday: 'long' });
            await client.restWrite('cognitive_checkins', 'POST', {
              elder_id: elderId,
              question_nl: 'Welke dag van de week is het vandaag?',
              question_en: 'What day of the week is it today?',
              expected_answer_nl: weekday,
              answer_nl: weekday,
              correct: true,
            });
          },
        },
        { text: 'OK' },
      ]);
      return;
    }

    if (actionId === 'MODE_ELDER' || actionId === 'MODE_FAMILY' || actionId === 'MODE_CARER') {
      Alert.alert('HAVEN', t('actions.mode_switch.alert'));
      return;
    }

    if (actionId.startsWith('CONSENT_TOGGLE:')) {
      const key = actionId.split(':')[1];
      const consentType = CONSENT_TYPE_MAP[key] ?? key;
      await runLive('CONSENT_TOGGLE', { elder_id: elderId, consent_type: consentType, granted: true }, async () => {
        if (!client || !elderId) throw new Error('offline');
        const existing = await client.rest<Array<{ granted: boolean }>>(`consent_records?elder_id=eq.${elderId}&consent_type=eq.${consentType}&select=granted&order=created_at.desc&limit=1`);
        const nextGranted = !(existing[0]?.granted ?? false);
        await client.updateConsent({
          elder_id: elderId,
          consent_type: consentType,
          granted: nextGranted,
          channel: 'elder_app',
        });
        const perm = RELATIONSHIP_PERMISSION_MAP[key];
        if (perm) {
          await client.restWrite(`family_relationships?elder_id=eq.${elderId}`, 'PATCH', { [perm]: nextGranted });
        }
      }, t('actions.consent_accept.alert', { packKey: key }));
      return;
    }

    if (actionId.startsWith('CONSENT_ACCEPT:') || actionId.startsWith('CONSENT_DECLINE:') || actionId.startsWith('CONSENT_DEFER:')) {
      const [kind, packKey] = actionId.split(':');
      const decision = kind === 'CONSENT_ACCEPT' ? 'accepted' : kind === 'CONSENT_DECLINE' ? 'declined' : 'deferred';
      await runLive('CONSENT_PACK_DECIDE', { pack_key: packKey, decision }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.consentPackDecide({ elder_id: elderId, pack_key: packKey, decision });
      }, decision === 'accepted' ? t('actions.consent_accept.alert', { packKey }) : decision === 'declined' ? t('actions.consent_decline.alert') : t('actions.consent_defer.alert'));
      return;
    }

    if (actionId.startsWith('CALL_ANSWER:')) {
      const sessionId = actionId.split(':')[1];
      if (!client || !elderId) {
        Alert.alert('HAVEN', t('actions.signin_required.alert'));
        return;
      }
      try {
        await client.videoCallJoinToken({ session_id: sessionId, elder_id: elderId });
        Alert.alert('HAVEN', t('actions.call_answered.alert', { sessionId }));
      } catch (error) {
        Alert.alert(t('haven_explanation_title'), translateElderError(error));
      }
      return;
    }

    if (actionId.startsWith('CALL_DECLINE:')) {
      const sessionId = actionId.split(':')[1];
      if (client) {
        try { await client.videoCallEnd({ session_id: sessionId }); } catch { /* best-effort */ }
      }
      Alert.alert('HAVEN', t('actions.call_declined.alert', { sessionId }));
      return;
    }

    if (actionId === 'START_DAILY_RHYTHM') {
      await runLive('DAILY_CHECKIN', { elder_id: elderId, checkin_type: 'morning', mood_score: 4 }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.wellnessCheckin({ elder_id: elderId, checkin_type: 'morning', mood_score: 4, captured_via: 'elder_app' });
      }, t('actions.daily_rhythm.start'));
      return;
    }

    if (actionId === 'MEMORY_RECAP_YESTERDAY') {
      if (client && elderId) {
        const memories = await client.rest<Array<{ content_nl: string; content_en?: string }>>(`companion_memory?elder_id=eq.${elderId}&select=content_nl,content_en&order=created_at.desc&limit=3`);
        const text = memories.map((m) => locale === 'nl-NL' ? m.content_nl : (m.content_en ?? m.content_nl)).filter(Boolean).join('\n')
          || t('actions.memory_recap.alert');
        Alert.alert('HAVEN', text);
        return;
      }
      Alert.alert('HAVEN', t('actions.memory_recap.alert'));
      return;
    }

    if (actionId.startsWith('CONFIRM_MED:') || actionId.startsWith('DENY_MED:') || actionId.startsWith('FALL_OK') || actionId.startsWith('FALL_HELP')) {
      const isYes = actionId.startsWith('CONFIRM_MED:') || actionId.startsWith('FALL_OK');
      const confirmationId = actionId.split(':')[1];
      await runLive('PENDING_CONFIRMATION', { confirmation_id: confirmationId, resolution: isYes }, async () => {
        if (!client || !elderId) throw new Error('offline');
        if (confirmationId) {
          await client.pendingConfirmationRespond({ confirmation_id: confirmationId, resolution: isYes });
        } else if (actionId.startsWith('CONFIRM_MED:') || actionId.startsWith('DENY_MED:')) {
          await client.voice({
            elder_id: elderId,
            screen_id: 'PILLS',
            transcript_text: isYes ? (locale === 'nl-NL' ? 'ja' : 'yes') : (locale === 'nl-NL' ? 'nee' : 'no'),
            locale,
          });
        }
      }, isYes
        ? (actionId.startsWith('FALL') ? t('actions.fall_ok.alert') : t('actions.confirm_med.alert'))
        : (actionId.startsWith('FALL') ? t('actions.fall_help.alert') : t('actions.deny_med.alert')));
      return;
    }

    if (actionId.startsWith('TAKE:')) {
      const medicationId = actionId.split(':')[1];
      await runLive('CONFIRM_MEDICATION', { medication_id: medicationId, screen_id: screenId, elder_id: elderId }, async () => {
        if (!client || !elderId) throw new Error('offline');
        await client.voice({ elder_id: elderId, screen_id: 'PILLS', transcript_text: locale === 'nl-NL' ? 'Ik heb het ingenomen' : 'I took it', locale });
      }, t('actions.take_success.alert'));
      return;
    }

    if (actionId.startsWith('SNOOZE:')) {
      const medicationId = actionId.split(':')[1];
      await runLive('SNOOZE_MEDICATION', { medication_id: medicationId, delay_minutes: 15 }, async () => {
        if (!client) throw new Error('offline');
        await client.restWrite(
          `medication_reminders?medication_id=eq.${medicationId}&status=in.(gepland,herinnerd,gesnoozed_1)`,
          'PATCH',
          { status: 'gesnoozed_1' },
        );
      }, t('actions.snooze.alert'));
      return;
    }

    if (actionId === 'DATA_EXPORT') {
      if (!client || !elderId) {
        Alert.alert('HAVEN', t('actions.live_signin_required.alert'));
        return;
      }
      try {
        const bundle = await client.dataExport({ elder_id: elderId });
        await Share.share({
          message: JSON.stringify(bundle).slice(0, 8000),
          title: 'HAVEN AVG export',
        });
      } catch (error) {
        Alert.alert(t('haven_explanation_title'), translateElderError(error));
      }
      return;
    }

    if (actionId === 'DATA_DELETE') {
      Alert.alert(
        'HAVEN',
        locale === 'nl-NL' ? 'Wilt u uw account en gegevens definitief laten verwijderen?' : 'Do you want to permanently delete your account and data?',
        [
          { text: locale === 'nl-NL' ? 'Annuleren' : 'Cancel', style: 'cancel' },
          {
            text: locale === 'nl-NL' ? 'Verwijder alles' : 'Delete all',
            style: 'destructive',
            onPress: async () => {
              if (!client || !elderId) return;
              try {
                await client.updateConsent({
                  elder_id: elderId,
                  consent_type: 'gdpr_complete_erasure',
                  granted: false,
                });
                await signOut();
              } catch (error) {
                Alert.alert(t('haven_explanation_title'), translateElderError(error));
              }
            },
          },
        ],
      );
      return;
    }

    if (actionId === 'SIGN_OUT') {
      await signOut();
      return;
    }

    if (actionId === 'SETUP_FAMILIAR_VOICE') {
      Alert.alert('HAVEN', locale === 'nl-NL'
        ? 'Een familielid neemt de vertrouwde stem op in hun app. Vraag hen om Vertrouwde stem te openen.'
        : 'A family member records the familiar voice in their app. Ask them to open Familiar voice.');
      return;
    }

    if (!client || !elderId) {
      Alert.alert('HAVEN', t('actions.live_signin_required.alert'));
      return;
    }
    try {
      if (screenId === 'PILLS') await client.voice({ elder_id: elderId, screen_id: 'PILLS', transcript_text: locale === 'nl-NL' ? 'Ik heb het ingenomen' : 'I took it', locale });
      else await client.screenData({ elder_id: elderId, screen_id: screenId, locale });
      Alert.alert('HAVEN', t('actions.action_completed.alert', { actionId }));
    } catch (error) {
      Alert.alert(t('haven_explanation_title'), translateElderError(error));
    }
  }, [client, elderId, screenId, t, locale, setLocale, supabase, signOut, runLive]);

  return { handlePrimaryAction };
}
