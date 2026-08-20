// ─── Vision Carer: Veiligheid (Safeguarding) Tab ───
import React, { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors, semanticColors } from '@haven/ui/src/tokens';
import { useAuth } from '../../auth/AuthProvider';
import { useCarerClient } from '../../hooks/useCarerClient';
import { enqueueOffline } from '../../services/offlineQueue';

const MELDCODE_STEPS = [
  { step: 1, title: 'In kaart brengen', desc: 'Signalen en feiten vastleggen', done: false },
  { step: 2, title: 'Collegiale consultatie', desc: 'Overleg met collega of leidinggevende', done: false },
  { step: 3, title: 'Gesprek met cliënt', desc: 'Situatie bespreken met cliënt', done: false },
  { step: 4, title: 'Weeg de situatie', desc: 'Is melden bij Veilig Thuis nodig?', done: false },
  { step: 5, title: 'Beslissing', desc: 'Melden of hulp organiseren', done: false },
];

export function SafeguardingTab({ locale, elderId }: { locale: string; elderId?: string }) {
  const nl = locale.startsWith('nl');
  const { session } = useAuth();
  const carerClient = useCarerClient();
  const [showForm, setShowForm] = useState(false);
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [summary, setSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmitReport() {
    if (!summary.trim()) {
      Alert.alert('HAVEN', nl ? 'Voer een beschrijving in.' : 'Please enter a description.');
      return;
    }
    if (!elderId) {
      Alert.alert('HAVEN', nl ? 'Geen cliënt toegewezen.' : 'No client assigned.');
      return;
    }
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    setSubmitting(true);
    try {
      if (!session || !supabaseUrl) {
        enqueueOffline('incident_report', { elder_id: elderId, severity, summary_nl: summary });
        Alert.alert('HAVEN', nl ? 'Lokaal opgeslagen — synchroniseert zodra online.' : 'Saved locally — will sync when online.');
      } else {
        const carerId = (() => { try { const [, p] = session.access_token.split('.'); return JSON.parse(atob(p))?.sub; } catch { return undefined; } })();
        await carerClient!.incidentReport({ elder_id: elderId, severity, summary_nl: summary, reported_by_id: carerId });
        Alert.alert('HAVEN', nl ? 'Veiligheidsmelding ingediend!' : 'Safeguarding report submitted!');
      }
      setSummary('');
      setShowForm(false);
    } catch {
      enqueueOffline('incident_report', { elder_id: elderId, severity, summary_nl: summary });
      Alert.alert('HAVEN', nl ? 'Verzenden mislukt — lokaal opgeslagen.' : 'Send failed — saved locally.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.linen }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      {/* Info banner */}
      <View style={{ backgroundColor: semanticColors.warningBg, borderWidth: 1, borderColor: semanticColors.warningBorder, borderRadius: 16, padding: 12, gap: 4 }}>
        <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: 'Nunito-Bold', color: semanticColors.warningText }}>⚠️ {nl ? 'Meldcode Huiselijk Geweld en Kindermishandeling' : 'Domestic Violence & Child Abuse Reporting Code'}</Text>
        <Text style={{ fontSize: 12, color: '#A16207', fontWeight: '600', fontFamily: 'Nunito-SemiBold' }}>
          {nl ? 'Stap-voor-stap begeleiding bij meldingen. Incidentrapporten via fn-incident-report.' : 'Step-by-step guidance for reporting. Incident reports via fn-incident-report.'}
        </Text>
      </View>

      {/* Meldcode is the live workflow; incident history is loaded after submit via fn-incident-report */}

      {/* Meldcode steps */}
      <View style={{ borderRadius: 18, padding: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.mist, gap: 10 }}>
        <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: 'Nunito-Bold', color: colors.ink }}>{nl ? 'Meldcode stappen' : 'Reporting code steps'}</Text>
        {MELDCODE_STEPS.map((step) => (
          <View key={step.step} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{
              width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center',
              backgroundColor: step.done ? colors.sage : colors.mist,
            }}>
              <Text style={{ fontSize: 12, fontWeight: '900', fontFamily: 'Nunito-Black', color: step.done ? '#fff' : colors.graphite }}>
                {step.done ? '✓' : step.step}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: 'Nunito-Bold', color: colors.ink }}>{step.title}</Text>
              <Text style={{ fontSize: 12, color: colors.pewter, fontWeight: '600', fontFamily: 'Nunito-SemiBold' }}>{step.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* New report form */}
      {showForm && (
        <View style={{ borderRadius: 18, padding: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: semanticColors.warningBorder, gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: 'Nunito-Bold', color: colors.ink }}>{nl ? 'Ernst' : 'Severity'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['low', 'medium', 'high', 'critical'] as const).map((s) => (
              <TouchableOpacity key={s} onPress={() => setSeverity(s)} style={{
                flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center',
                backgroundColor: severity === s ? (s === 'critical' ? semanticColors.danger : s === 'high' ? '#F59E0B' : s === 'medium' ? '#3B82F6' : '#22C55E') : colors.mist,
              }}>
                <Text style={{ fontSize: 11, fontWeight: '800', fontFamily: 'Nunito-Bold', color: severity === s ? '#fff' : colors.graphite }}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: 'Nunito-Bold', color: colors.ink }}>{nl ? 'Beschrijving' : 'Description'}</Text>
          <TextInput
            value={summary}
            onChangeText={setSummary}
            placeholder={nl ? 'Beschrijf het incident...' : 'Describe the incident...'}
            placeholderTextColor={colors.pewter}
            multiline numberOfLines={4}
            style={{ borderRadius: 14, padding: 12, backgroundColor: colors.linen, borderWidth: 1, borderColor: colors.mist, fontSize: 14, color: colors.ink, minHeight: 80, textAlignVertical: 'top' }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity onPress={() => setShowForm(false)} style={{ flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: 'center', backgroundColor: colors.mist }}>
              <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: 'Nunito-Bold', color: colors.graphite }}>{nl ? 'Annuleren' : 'Cancel'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSubmitReport} disabled={submitting} style={{ flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: 'center', backgroundColor: semanticColors.danger, opacity: submitting ? 0.6 : 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: 'Nunito-Bold', color: '#fff' }}>{submitting ? '...' : (nl ? 'Indienen' : 'Submit')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* New report button */}
      <TouchableOpacity
        onPress={() => setShowForm(true)}
        style={{ backgroundColor: colors.amber, borderRadius: 16, paddingVertical: 14, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '900', fontFamily: 'Nunito-Black' }}>+ {nl ? 'Nieuwe veiligheidsmelding aanmaken' : 'Create new safeguarding report'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
