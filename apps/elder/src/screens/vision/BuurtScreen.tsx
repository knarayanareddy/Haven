// ─── Vision BuurtScreen ───
import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { colors, typeScale, touch } from '@haven/ui/src/tokens';

import { SubTabBar } from '@haven/ui/src/visionComponents';
import type { ScreenContext } from '../../renderer/ScreenRenderer';

export function renderVisionBuurt(ctx: ScreenContext): React.ReactNode {
  return <VisionBuurtInner ctx={ctx} />;
}

function VisionBuurtInner({ ctx }: { ctx: ScreenContext }) {
  const { locale, buurt } = ctx;
  const [activeTab, setActiveTab] = useState('neighbours');
  const tabs = [
    { id: 'neighbours', label: locale === 'nl-NL' ? 'Buren' : 'Neighbours' },
    { id: 'events', label: locale === 'nl-NL' ? 'Activiteiten' : 'Events' },
    { id: 'interests', label: locale === 'nl-NL' ? 'Interesses' : 'Interests' },
  ];

  if (!buurt.active) {
    return (
      <View style={{ gap: 14 }}>
        <View style={{ borderRadius: 22, padding: 24, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.mist, gap: 12 }}>
          <Text style={{ fontSize: 22, fontWeight: '900', fontFamily: 'Nunito-Black', color: colors.ink }}>
            {locale === 'nl-NL' ? 'Buurtverbinder' : 'Neighbourhood Connector'}
          </Text>
          <Text style={{ fontSize: typeScale.caption, color: colors.graphite, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>

            {locale === 'nl-NL' ? 'Ontmoet buren in uw buurt die dezelfde interesses hebben. Uw privacy is altijd beschermd.' : 'Meet neighbours nearby who share your interests. Your privacy is always protected.'}
          </Text>
          <TextInput
            value={pc4}
            onChangeText={setPc4}
            keyboardType="number-pad"
            maxLength={4}
            placeholder={locale === 'nl-NL' ? 'PC4, bijv. 1017' : 'PC4, e.g. 1017'}
            placeholderTextColor={colors.pewter}
            accessibilityLabel={locale === 'nl-NL' ? 'Postcode PC4' : 'Postcode PC4'}
            style={{ borderRadius: 16, padding: 14, backgroundColor: colors.linen, borderWidth: 1, borderColor: colors.mist, fontSize: typeScale.caption, color: colors.ink, minHeight: touch.minimum }}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={locale === 'nl-NL' ? 'Activeer buurtverbinder' : 'Activate neighbourhood'}
            onPress={() => ctx.onPrimaryAction(`OPT_IN_BUURT:${pc4.trim()}`)}
            style={{ backgroundColor: colors.sage, borderRadius: 16, paddingVertical: 14, alignItems: 'center', marginTop: 8, minHeight: touch.minimum }}
          >
            <Text style={{ color: '#fff', fontSize: typeScale.caption, fontWeight: '900', fontFamily: 'Nunito-Black' }}>

              {locale === 'nl-NL' ? 'Activeer buurtverbinder' : 'Activate neighbourhood'}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={{ borderRadius: 16, padding: 12, backgroundColor: colors.sagePale }}>
          <Text style={{ fontSize: 18, color: colors.sage, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>
            {locale === 'nl-NL' ? 'Uw exacte adres wordt nooit gedeeld — alleen uw PC4 postcode.' : 'Your exact address is never shared — only your PC4 postal code.'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      {/* Privacy banner */}
      <View style={{ borderRadius: 14, padding: 10, backgroundColor: colors.sagePale, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name="lock-outline" size={18} color={colors.sage} />
        <Text style={{ fontSize: 18, color: colors.sage, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>
          {locale === 'nl-NL' ? 'Locatie vervaagd — alleen PC4' : 'Location fuzzed — PC4 only'}
        </Text>
      </View>

      <SubTabBar tabs={tabs} activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === 'neighbours' && (
        <View style={{ gap: 10 }}>
          {(ctx.buurtMatches ?? []).length === 0 && (
            <Text style={{ fontSize: typeScale.caption, color: colors.graphite, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>
              {locale === 'nl-NL' ? 'Nog geen buurtverbindingen. Tik op Maak contact om een privé verzoek te sturen.' : 'No neighbourhood connections yet. Tap Connect to send a private request.'}
            </Text>
          )}
          {(ctx.buurtMatches ?? []).map((match) => (
            <View key={match.id} style={{
              borderRadius: 18, padding: 16, backgroundColor: colors.paper,
              borderWidth: 1, borderColor: colors.mist, gap: 8,
            }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.slatePale, justifyContent: 'center', alignItems: 'center' }}>
                    <MaterialCommunityIcons name="account-outline" size={22} color={colors.slate} />
                  </View>
                  <View>
                    <Text style={{ fontSize: 18, fontWeight: '900', fontFamily: 'Nunito-Black', color: colors.ink }}>{match.alias}</Text>
                    <Text style={{ fontSize: 18, color: colors.pewter, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>{locale === 'nl-NL' ? 'Privé tot dubbele bevestiging' : 'Private until double opt-in'}</Text>
                  </View>
                </View>
                <View style={{ backgroundColor: colors.sagePale, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                  <Text style={{ fontSize: 18, fontWeight: '900', fontFamily: 'Nunito-Black', color: colors.sage }}>{match.nearbyCount}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {match.interests.map((i) => (
                  <View key={i} style={{ backgroundColor: colors.mist, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 }}>
                    <Text style={{ fontSize: 18, fontWeight: '700', fontFamily: 'Nunito-Bold', color: colors.ink }}>{i}</Text>
                  </View>
                ))}
              </View>
              <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={locale === 'nl-NL' ? `Maak contact met ${match.alias}` : `Connect with ${match.alias}`}
                  onPress={() => ctx.onPrimaryAction(`BUURT_CONNECT:${match.id}`)}
                  style={{ backgroundColor: colors.sage, borderRadius: 14, paddingVertical: 10, alignItems: 'center', minHeight: touch.minimum }}
                >
                  <Text style={{ color: '#fff', fontWeight: '900', fontFamily: 'Nunito-Black', fontSize: typeScale.caption }}>
                    {locale === 'nl-NL' ? 'Maak contact' : 'Connect'}
                  </Text>
                  </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {activeTab === 'events' && (
        <View style={{ gap: 10 }}>
          {COMMUNITY_EVENTS.map((event) => (
            <View key={event.id} style={{ borderRadius: 18, padding: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.mist, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 24 }}>{event.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 18, fontWeight: '900', fontFamily: 'Nunito-Black', color: colors.ink }}>{event.title}</Text>
                  <Text style={{ fontSize: 18, color: colors.pewter, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>{event.date} · {event.location}</Text>
                </View>
              </View>
              <Text style={{ fontSize: 18, color: colors.graphite, fontWeight: '600', fontFamily: 'Nunito-SemiBold' }}>{event.description}</Text>
              <Text style={{ fontSize: 18, color: colors.sage, fontWeight: '800', fontFamily: 'Nunito-Bold' }}>{event.attending} {locale === 'nl-NL' ? 'deelnemers' : 'attending'}</Text>
            </View>
          ))}
        </View>
      )}

      {activeTab === 'interests' && (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: typeScale.caption, color: colors.graphite, fontWeight: '700', fontFamily: 'Nunito-Bold' }}>

            {locale === 'nl-NL' ? 'Selecteer uw interesses om betere matches te krijgen:' : 'Select your interests for better matches:'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {['Walking', 'Gardening', 'Reading', 'Coffee', 'Music', 'Cooking', 'Card games', 'Crafts', 'Photography'].map((interest) => (
              <TouchableOpacity
                key={interest}
                accessibilityRole="button"
                accessibilityLabel={interest}
                onPress={() => ctx.onPrimaryAction(`BUURT_INTEREST:${interest}`)}
                style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.mist, minHeight: touch.minimum }}
              >
                <Text style={{ fontSize: 18, fontWeight: '700', fontFamily: 'Nunito-Bold', color: colors.ink }}>{interest}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
