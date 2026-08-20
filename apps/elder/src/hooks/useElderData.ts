import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '../auth/AuthProvider';
import type {
  MedicationRow, TaskRow, MessageRow, ScamEventRow, FamilyMember, BuurtRow, VisitLogRow,
  ConsentState, StoryRow, VitalRow, DeviceHealthRow, BuurtMatchRow, CompanionMemoryRow,
} from '../renderer/ScreenRenderer';

export interface ElderLiveData {
  family: FamilyMember[];
  medications: MedicationRow[];
  tasks: TaskRow[];
  messages: MessageRow[];
  scamEvents: ScamEventRow[];
  buurt: BuurtRow;
  visits: VisitLogRow[];
  preferredName: string | null;
  highContrast: boolean;
  fontSizeMultiplier: number;
  postCode4: string;
  safeZoneLabel: string;
  medicalSummary: string;
  huisartsName: string;
  huisartsPhone: string;
  allergies: string[];
  nightModeActive: boolean;
  nightModeStart: string;
  nightModeEnd: string;
  insideSafeZone: boolean;
  safeZoneRadiusM: number;
  consent: ConsentState;
  stories: StoryRow[];
  vitals: VitalRow[];
  deviceHealth: DeviceHealthRow;
  buurtMatches: BuurtMatchRow[];
  buurtEvents: Array<{ id: string; title: string; date: string; location: string; description?: string }>;
  companionMemories: CompanionMemoryRow[];
  familiarVoiceReady: boolean;
  pendingConfirmationId: string | null;
  documents: Array<{ id: string; label: string }>;
  loading: boolean;
  error: string | null;
}

const EMPTY_CONSENT: ConsentState = {
  medicationView: false,
  locationView: false,
  companionMemory: false,
  buurtIdentity: false,
  weeklyDigest: false,
  voiceRecording: false,
};

const EMPTY_DATA: ElderLiveData = {
  family: [],
  medications: [],
  tasks: [],
  messages: [],
  scamEvents: [],
  buurt: { active: false, nearbyCount: 0, tags: [], walkBuddyCount: 0, events: [] },
  visits: [],
  preferredName: null,
  highContrast: false,
  fontSizeMultiplier: 1,
  postCode4: '',
  safeZoneLabel: '',
  medicalSummary: '',
  huisartsName: '',
  huisartsPhone: '',
  allergies: [],
  nightModeActive: false,
  nightModeStart: '22:00',
  nightModeEnd: '08:00',
  insideSafeZone: true,
  safeZoneRadiusM: 500,
  consent: EMPTY_CONSENT,
  stories: [],
  vitals: [],
  deviceHealth: { lastSeenAt: null, batteryPct: null, networkType: null },
  buurtMatches: [],
  buurtEvents: [],
  companionMemories: [],
  familiarVoiceReady: false,
  pendingConfirmationId: null,
  documents: [],
  loading: true,
  error: null,
};

function scoreToLevel(score: number): 'none' | 'amber' | 'rood' | 'zwart' {
  if (score >= 80) return 'zwart';
  if (score >= 50) return 'rood';
  if (score >= 25) return 'amber';
  return 'none';
}

export function useElderData(elderId: string): ElderLiveData & { retry: () => void } {
  const { supabase, session } = useAuth();
  const [data, setData] = useState<ElderLiveData>(EMPTY_DATA);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchFamily = useCallback(async () => {
    const { data: familyRows } = await supabase
      .from('family_relationships')
      .select('id, family_member_id, relation_type, is_primary, profiles!family_relationships_family_member_id_fkey(preferred_name, full_name, phone_nl)')
      .eq('elder_id', elderId)
      .is('deleted_at', null);

    const family: FamilyMember[] = (familyRows ?? []).map((row: Record<string, unknown>) => {
      const profiles = row.profiles as { preferred_name?: string; full_name?: string; phone_nl?: string } | null;
      return {
        id: String(row.family_member_id),
        name: profiles?.preferred_name ?? profiles?.full_name ?? 'Familie',
        relation: (row.relation_type as FamilyMember['relation']) ?? 'kind',
        isPrimary: !!row.is_primary,
        phone: profiles?.phone_nl,
      };
    });
    setData((prev) => ({ ...prev, family }));
  }, [supabase, elderId]);

  const fetchMedications = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [{ data: medRows }, { data: reminderRows }] = await Promise.all([
      supabase
        .from('medications')
        .select('id, name_nl, name_en, dose_description_nl, dose_description_en, frequency, schedule_times, current_stock')
        .eq('elder_id', elderId)
        .is('deleted_at', null)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('medication_reminders')
        .select('id, medication_id, status, scheduled_time')
        .eq('elder_id', elderId)
        .gte('scheduled_time', `${today}T00:00:00`)
        .lte('scheduled_time', `${today}T23:59:59`),
    ]);

    const reminderByMed = new Map<string, { status: string; time: string }>();
    for (const row of reminderRows ?? []) {
      const rec = row as { medication_id: string; status: string; scheduled_time: string };
      if (!reminderByMed.has(rec.medication_id)) {
        reminderByMed.set(rec.medication_id, { status: rec.status, time: rec.scheduled_time });
      }
    }

    const medications: MedicationRow[] = (medRows ?? []).map((row: Record<string, unknown>) => {
      const times = row.schedule_times as string[] | null;
      const reminder = reminderByMed.get(String(row.id));
      const status = reminder?.status === 'ingenomen' || reminder?.status === 'laat_ingenomen'
        ? 'taken' as const
        : reminder?.status?.startsWith('gesnoozed') ? 'snoozed' as const : 'planned' as const;
      const nextTime = reminder?.time
        ? new Date(reminder.time).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
        : (times?.[0] ?? '').toString().slice(0, 5);
      return {
        id: String(row.id),
        name: String(row.name_nl ?? row.name_en ?? 'Medicijn'),
        dose: String(row.dose_description_nl ?? ''),
        descriptionNl: String(row.dose_description_nl ?? ''),
        descriptionEn: String(row.dose_description_en ?? row.dose_description_nl ?? ''),
        time: nextTime,
        status,
        stock: typeof row.current_stock === 'number' ? row.current_stock : undefined,
      };
    });
    setData((prev) => ({ ...prev, medications }));
  }, [supabase, elderId]);

  const fetchTasks = useCallback(async () => {
    const { data: taskRows } = await supabase
      .from('tasks')
      .select('id, title_nl, title_en, due_date, completed, completed_at')
      .eq('elder_id', elderId)
      .is('deleted_at', null)
      .order('due_date', { ascending: true })
      .limit(20);

    const tasks: TaskRow[] = (taskRows ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      icon: '📌',
      title: String(row.title_nl ?? row.title_en ?? 'Taak'),
      titleEn: String(row.title_en ?? row.title_nl ?? 'Task'),
      subtitle: row.due_date
        ? new Date(String(row.due_date)).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
        : '',
      done: !!(row.completed ?? row.completed_at),
    }));
    setData((prev) => ({ ...prev, tasks }));
  }, [supabase, elderId]);

  const fetchMessages = useCallback(async () => {
    const { data: msgRows } = await supabase
      .from('family_messages')
      .select('id, sender_id, sender_role, message_type, content_nl, content_en, created_at, read_at')
      .eq('elder_id', elderId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(20);

    const messages: MessageRow[] = (msgRows ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      from: row.sender_role === 'family' ? 'Familie' : row.sender_role === 'carer' ? 'Verzorger' : 'HAVEN',
      body: String(row.content_nl ?? row.content_en ?? ''),
      kind: (String(row.content_nl) === '❤️' || String(row.content_nl ?? '').includes('hartje')) ? 'heart' as const : 'text' as const,
      unread: !row.read_at,
    }));
    setData((prev) => ({ ...prev, messages }));
  }, [supabase, elderId]);

  const fetchScamEvents = useCallback(async () => {
    const { data: scamRows } = await supabase
      .from('scam_events')
      .select('id, channel, explanation_nl, explanation_en, score_composite, family_notified, elder_dismissed, created_at')
      .eq('elder_id', elderId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(10);

    const scamEvents: ScamEventRow[] = (scamRows ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      level: scoreToLevel(Number(row.score_composite ?? 0)),
      channel: String(row.channel ?? 'unknown'),
      score: Number(row.score_composite ?? 0),
      explanation: String(row.explanation_nl ?? row.explanation_en ?? ''),
      notified: !!(row.family_notified || row.elder_dismissed),
    }));
    setData((prev) => ({ ...prev, scamEvents }));
  }, [supabase, elderId]);

  const fetchBuurt = useCallback(async () => {
    const { data: buurtProfile } = await supabase
      .from('neighbourhood_profiles')
      .select('id, is_active, postcode_pc4')
      .eq('elder_id', elderId)
      .maybeSingle();

    const { data: connections } = await supabase
      .from('neighbourhood_connections')
      .select('id, status, initiator_elder_id, recipient_elder_id')
      .or(`initiator_elder_id.eq.${elderId},recipient_elder_id.eq.${elderId}`);

    const accepted = (connections ?? []).filter((c: { status: string }) => c.status === 'accepted');
    const { data: events } = buurtProfile?.postcode_pc4
      ? await supabase
        .from('neighbourhood_events')
        .select('id, title_nl, title_en, location_label_nl, event_date, event_time, description_nl')
        .eq('postcode_pc4', buurtProfile.postcode_pc4)
        .eq('is_active', true)
        .gte('event_date', new Date().toISOString().slice(0, 10))
        .order('event_date', { ascending: true })
        .limit(8)
      : { data: [] };

    const { data: myTags } = await supabase
      .from('elder_interest_tags')
      .select('interest_tags(label_nl, tag_key)')
      .eq('elder_id', elderId);

    const tags = (myTags ?? []).map((row: Record<string, unknown>) => {
      const tag = row.interest_tags as { label_nl?: string; tag_key?: string } | { label_nl?: string; tag_key?: string }[] | null;
      const t = Array.isArray(tag) ? tag[0] : tag;
      return t?.label_nl ?? t?.tag_key ?? '';
    }).filter(Boolean);

    const buurt: BuurtRow = {
      active: buurtProfile?.is_active ?? false,
      nearbyCount: accepted.length,
      tags,
      walkBuddyCount: accepted.length,
      events: (events ?? []).map((e: Record<string, unknown>) => ({
        id: String(e.id),
        title: String(e.title_nl ?? e.title_en ?? ''),
        distanceLabel: String(e.location_label_nl ?? ''),
        date: String(e.event_date ?? ''),
      })),
    };

    const buurtMatches: BuurtMatchRow[] = accepted.map((c: Record<string, unknown>, i: number) => ({
      id: String(c.id),
      alias: `Buurt ${i + 1}`,
      interests: tags,
      nearbyCount: 1,
    }));

    const buurtEvents = (events ?? []).map((e: Record<string, unknown>) => ({
      id: String(e.id),
      title: String(e.title_nl ?? e.title_en ?? ''),
      date: String(e.event_date ?? ''),
      location: String(e.location_label_nl ?? ''),
      description: String(e.description_nl ?? ''),
    }));

    setData((prev) => ({
      ...prev,
      buurt,
      buurtMatches,
      buurtEvents,
      postCode4: buurtProfile?.postcode_pc4 ?? prev.postCode4,
    }));
  }, [supabase, elderId]);

  const fetchVisits = useCallback(async () => {
    const { data: visitRows } = await supabase
      .from('carer_visit_logs')
      .select('id, visit_date, check_in_time, check_out_time, observations_nl, carer_id, profiles!carer_visit_logs_carer_id_fkey(preferred_name, full_name)')
      .eq('elder_id', elderId)
      .order('visit_date', { ascending: false })
      .limit(10);

    const visits: VisitLogRow[] = (visitRows ?? []).map((row: Record<string, unknown>) => {
      const profiles = row.profiles as { preferred_name?: string; full_name?: string } | null;
      return {
        date: String(row.visit_date ?? (row.check_in_time ? new Date(String(row.check_in_time)).toLocaleDateString('nl-NL') : '')),
        carer: profiles?.preferred_name ?? profiles?.full_name ?? 'Verzorger',
        note: String(row.observations_nl ?? ''),
      };
    });
    setData((prev) => ({ ...prev, visits }));
  }, [supabase, elderId]);

  const fetchProfile = useCallback(async () => {
    const [{ data: profile }, { data: elder }] = await Promise.all([
      supabase.from('profiles').select('preferred_name, full_name, high_contrast, font_size_multiplier, locale').eq('id', elderId).maybeSingle(),
      supabase.from('elder_profiles').select('safe_zone_label_nl, safe_zone_radius_m, night_mode_start, night_mode_end, night_mode_active, medical_summary_nl, huisarts_name, huisarts_phone, allergies_nl').eq('elder_id', elderId).maybeSingle(),
    ]);
    setData((prev) => ({
      ...prev,
      preferredName: profile?.preferred_name ?? profile?.full_name ?? prev.preferredName,
      highContrast: !!profile?.high_contrast,
      fontSizeMultiplier: Number(profile?.font_size_multiplier ?? 1),
      safeZoneLabel: elder?.safe_zone_label_nl ?? prev.safeZoneLabel,
      safeZoneRadiusM: Number(elder?.safe_zone_radius_m ?? 500),
      nightModeActive: !!elder?.night_mode_active,
      nightModeStart: String(elder?.night_mode_start ?? '22:00').slice(0, 5),
      nightModeEnd: String(elder?.night_mode_end ?? '08:00').slice(0, 5),
      medicalSummary: elder?.medical_summary_nl ?? '',
      huisartsName: elder?.huisarts_name ?? '',
      huisartsPhone: elder?.huisarts_phone ?? '',
      allergies: Array.isArray(elder?.allergies_nl) ? elder!.allergies_nl as string[] : [],
    }));
  }, [supabase, elderId]);

  const fetchConsentAndExtras = useCallback(async () => {
    const [
      { data: consents },
      { data: stories },
      { data: vitals },
      { data: devices },
      { data: memories },
      { data: voicePrefs },
      { data: pending },
      { data: docs },
    ] = await Promise.all([
      supabase.from('consent_records').select('consent_type, granted, created_at').eq('elder_id', elderId).order('created_at', { ascending: false }).limit(40),
      supabase.from('life_stories').select('id, title_nl, title_en, transcript_nl, created_at').eq('elder_id', elderId).is('deleted_at', null).order('created_at', { ascending: false }).limit(10),
      supabase.from('vital_signs').select('vital_type, value, unit, recorded_at').eq('elder_id', elderId).order('recorded_at', { ascending: false }).limit(8),
      supabase.from('device_sessions').select('last_seen_at, battery_pct, network_type').eq('profile_id', elderId).order('last_seen_at', { ascending: false }).limit(1),
      supabase.from('companion_memory').select('id, content_nl, content_en, created_at').eq('elder_id', elderId).is('deleted_at', null).order('created_at', { ascending: false }).limit(8),
      supabase.from('elder_voice_preferences').select('use_familiar_voice, voice_profile_id').eq('elder_id', elderId).maybeSingle(),
      supabase.from('pending_confirmations').select('id').eq('elder_id', elderId).is('resolved_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1),
      supabase.from('documents').select('id, label_nl, label_en').eq('elder_id', elderId).is('deleted_at', null).limit(10),
    ]);

    const consent: ConsentState = { ...EMPTY_CONSENT };
    const seen = new Set<string>();
    for (const row of consents ?? []) {
      const type = String((row as { consent_type: string }).consent_type);
      if (seen.has(type)) continue;
      seen.add(type);
      const granted = !!(row as { granted: boolean }).granted;
      if (type === 'medication_data') consent.medicationView = granted;
      if (type === 'location_data') consent.locationView = granted;
      if (type === 'companion_memory') consent.companionMemory = granted;
      if (type === 'buurt_connector') consent.buurtIdentity = granted;
      if (type === 'weekly_digest') consent.weeklyDigest = granted;
      if (type === 'voice_recordings') consent.voiceRecording = granted;
    }

    const vitalRows: VitalRow[] = [];
    const seenVital = new Set<string>();
    for (const row of vitals ?? []) {
      const rec = row as { vital_type?: string; value?: string | number; unit?: string };
      const key = rec.vital_type ?? 'vital';
      if (seenVital.has(key)) continue;
      seenVital.add(key);
      vitalRows.push({
        label: key,
        value: String(rec.value ?? '—'),
        unit: String(rec.unit ?? ''),
        status: 'normal',
      });
    }

    const device = (devices ?? [])[0] as { last_seen_at?: string; battery_pct?: number; network_type?: string } | undefined;

    setData((prev) => ({
      ...prev,
      consent,
      stories: (stories ?? []).map((s: Record<string, unknown>) => ({
        id: String(s.id),
        title: String(s.title_nl ?? s.title_en ?? ''),
        content: String(s.transcript_nl ?? ''),
        date: s.created_at ? new Date(String(s.created_at)).toLocaleDateString('nl-NL') : '',
      })),
      vitals: vitalRows,
      deviceHealth: {
        lastSeenAt: device?.last_seen_at ?? null,
        batteryPct: typeof device?.battery_pct === 'number' ? device.battery_pct : null,
        networkType: device?.network_type ?? null,
      },
      companionMemories: (memories ?? []).map((m: Record<string, unknown>) => ({
        id: String(m.id),
        query: '',
        response: String(m.content_nl ?? m.content_en ?? ''),
        timestamp: m.created_at ? new Date(String(m.created_at)) : new Date(),
      })),
      familiarVoiceReady: !!(voicePrefs?.use_familiar_voice && voicePrefs?.voice_profile_id),
      pendingConfirmationId: (pending ?? [])[0] ? String((pending as Array<{ id: string }>)[0].id) : null,
      documents: (docs ?? []).map((d: Record<string, unknown>) => ({
        id: String(d.id),
        label: String(d.label_nl ?? d.label_en ?? 'Document'),
      })),
    }));
  }, [supabase, elderId]);

  const fetchAll = useCallback(async () => {
    if (!session || elderId === 'signed-out') return;
    setData((prev) => ({ ...prev, loading: true, error: null }));
    try {
      await Promise.all([
        fetchFamily(),
        fetchMedications(),
        fetchTasks(),
        fetchMessages(),
        fetchScamEvents(),
        fetchBuurt(),
        fetchVisits(),
        fetchProfile(),
        fetchConsentAndExtras(),
      ]);
      setData((prev) => ({ ...prev, loading: false }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gegevens ophalen mislukt';
      console.warn('[useElderData] fetch failed:', error);
      setData((prev) => ({ ...prev, loading: false, error: message }));
    }
  }, [session, elderId, fetchFamily, fetchMedications, fetchTasks, fetchMessages, fetchScamEvents, fetchBuurt, fetchVisits, fetchProfile, fetchConsentAndExtras]);

  useEffect(() => {
    if (!session || elderId === 'signed-out') {
      setData(EMPTY_DATA);
      return;
    }

    fetchAll().catch(() => {
      setData((prev) => ({ ...prev, loading: false }));
    });

    const channel = supabase
      .channel(`elder-${elderId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_messages', filter: `elder_id=eq.${elderId}` }, () => { fetchMessages().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'medications', filter: `elder_id=eq.${elderId}` }, () => { fetchMedications().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'medication_reminders', filter: `elder_id=eq.${elderId}` }, () => { fetchMedications().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scam_events', filter: `elder_id=eq.${elderId}` }, () => { fetchScamEvents().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `elder_id=eq.${elderId}` }, () => { fetchTasks().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'carer_visit_logs', filter: `elder_id=eq.${elderId}` }, () => { fetchVisits().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'carer_handover_notes', filter: `elder_id=eq.${elderId}` }, () => { fetchVisits().catch(() => {}); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${elderId}` }, () => { fetchProfile().catch(() => {}); })
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [session, elderId, supabase, fetchAll, fetchMessages, fetchMedications, fetchScamEvents, fetchTasks, fetchVisits, fetchProfile]);

  const retry = useCallback(() => { fetchAll(); }, [fetchAll]);

  return { ...data, retry };
}
