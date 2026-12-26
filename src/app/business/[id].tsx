import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PlaceMap } from '../../components/PlaceMap';
import { directionsUrl, placePosition } from '../../lib/places';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BizArt, Button, IconButton, Initials, Section, Stars } from '../../components/ui';
import { byId } from '../../lib/data';
import { goBack } from '../../lib/nav';
import { duration, isOpenNow } from '../../lib/slots';
import { totals, useBooking } from '../../lib/store';
import { colors, money, shadow, fonts } from '../../lib/theme';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hour = (h: number) => (h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`);

export default function BusinessScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { favorites, toggleFavorite, setDraft } = useBooking();
  const b = byId(id);
  const [picked, setPicked] = useState<string[]>([]);

  if (!b)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>Place not found</Text>
      </View>
    );
  const pos = placePosition(b.area, b.id);

  const fav = favorites.includes(b.id);
  const open = isOpenNow(b);
  const t = totals(b, picked);
  const toggle = (sid: string) => setPicked((p) => (p.includes(sid) ? p.filter((x) => x !== sid) : [...p, sid]));

  const book = () => {
    setDraft({ businessId: b.id, serviceIds: picked, staffId: 'any' });
    router.push('/book');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <BizArt b={b} height={260 + insets.top} radius={0} iconSize={72} />
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <IconButton icon="chevron-back" label="Back" onPress={goBack} />
          <IconButton
            icon={fav ? 'heart' : 'heart-outline'}
            color={fav ? colors.danger : colors.text}
            label={fav ? 'Remove from favourites' : 'Save to favourites'}
            onPress={() => toggleFavorite(b.id)}
          />
        </View>

        <View style={styles.body}>
          <Text style={styles.name}>{b.name}</Text>
          <Text style={styles.tagline}>{b.tagline}</Text>
          <View style={styles.facts}>
            <Stars value={b.rating} size={14} />
            <Text style={styles.fact}>{b.reviewCount} reviews</Text>
            <Text style={styles.dot}>·</Text>
            <Text style={[styles.fact, { color: open ? colors.success : colors.danger, fontWeight: '700' }]}>
              {open ? 'Open now' : 'Closed now'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={16} color={colors.textDim} />
            <Text style={styles.info}>
              {b.address} · {b.km} km
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="time-outline" size={16} color={colors.textDim} />
            <Text style={styles.info}>
              {hour(b.open)} to {hour(b.close)}
              {b.closedDays.length ? ` · closed ${b.closedDays.map((d) => DAY[d]).join(' and ')}` : ' · every day'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.textDim} />
            <Text style={styles.info}>
              {b.depositPct ? `${b.depositPct}% deposit to book` : 'No deposit, pay at the venue if you like'} · free
              cancellation up to {b.freeCancelHours} h before
            </Text>
          </View>

          <Section title="Services" right={<Text style={styles.hint}>Pick one or more</Text>}>
            <View style={{ gap: 10 }}>
              {b.services.map((s) => {
                const on = picked.includes(s.id);
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => toggle(s.id)}
                    style={[styles.service, on && { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}
                    accessibilityLabel={`${on ? 'Remove' : 'Add'} ${s.name}`}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.serviceName}>{s.name}</Text>
                      <Text style={styles.serviceMeta}>
                        {duration(s.minutes)}
                        {s.note ? ` · ${s.note}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.price}>{money(s.price)}</Text>
                    <View style={[styles.check, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                      <Ionicons name={on ? 'checkmark' : 'add'} size={16} color={on ? '#fff' : colors.accent} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Section>

          <Section title="Team">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 14, paddingVertical: 6, paddingHorizontal: 2 }}
            >
              {b.staff.map((s) => (
                <View key={s.id} style={styles.staff}>
                  <Initials name={s.name} color={s.color} size={54} />
                  <Text style={styles.staffName} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={styles.staffRole} numberOfLines={1}>
                    {s.role}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </Section>

          <Section title="Location">
            <PlaceMap pos={pos} label={b.name} color={colors.accent} />
            <Pressable
              accessibilityRole="button"
              onPress={() => Linking.openURL(directionsUrl(b.name, b.address, pos))}
              style={styles.dirBtn}
            >
              <Ionicons name="navigate-outline" size={16} color={colors.accent} />
              <Text style={styles.dirText}>Directions to {b.address}</Text>
            </Pressable>
          </Section>

          <Section title="Reviews" right={<Stars value={b.rating} size={14} />}>
            <View style={{ gap: 10 }}>
              {b.reviews.map((r, i) => (
                <View key={i} style={styles.review}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={styles.reviewName}>{r.name}</Text>
                    <Text style={styles.reviewWhen}>{r.when}</Text>
                  </View>
                  <Text style={{ color: colors.gold, letterSpacing: 1 }}>
                    {'★'.repeat(r.stars)}
                    <Text style={{ color: colors.border }}>{'★'.repeat(5 - r.stars)}</Text>
                  </Text>
                  <Text style={styles.reviewText}>{r.text}</Text>
                </View>
              ))}
            </View>
          </Section>
        </View>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bottomTotal}>{picked.length ? money(t.price) : 'No service yet'}</Text>
          <Text style={styles.bottomMeta}>
            {picked.length
              ? `${picked.length} service${picked.length > 1 ? 's' : ''} · ${duration(t.minutes)}`
              : 'Tap a service to add it'}
          </Text>
        </View>
        <Button
          title="Choose a time"
          icon="calendar-outline"
          onPress={book}
          disabled={!picked.length}
          style={{ paddingHorizontal: 20 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    minHeight: 44,
  },
  dirText: { color: colors.accent, fontWeight: '700', fontSize: 14, flexShrink: 1 },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  body: {
    marginTop: -28,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  name: { color: colors.text, fontSize: 28, fontFamily: fonts.serif, fontWeight: '800' },
  tagline: { color: colors.textDim, fontSize: 15, marginTop: 4 },
  facts: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 8 },
  fact: { color: colors.textDim, fontSize: 14 },
  dot: { color: colors.textMuted },
  infoRow: { flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'flex-start' },
  info: { flex: 1, color: colors.textDim, fontSize: 14, lineHeight: 19 },
  hint: { color: colors.textMuted, fontSize: 13 },
  service: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  serviceName: { color: colors.text, fontWeight: '700', fontSize: 15 },
  serviceMeta: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  price: { color: colors.text, fontWeight: '800', fontSize: 15 },
  check: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  staff: {
    width: 92,
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 6,
    ...shadow,
  },
  staffName: { color: colors.text, fontWeight: '700', marginTop: 4 },
  staffRole: { color: colors.textDim, fontSize: 11 },
  review: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reviewName: { color: colors.text, fontWeight: '700' },
  reviewWhen: { color: colors.textMuted, fontSize: 12 },
  reviewText: { color: colors.textDim, fontSize: 14, lineHeight: 20 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bottomTotal: { color: colors.text, fontSize: 18, fontWeight: '800' },
  bottomMeta: { color: colors.textDim, fontSize: 13 },
});
