import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BizCard } from '../../components/BizCard';
import { BookingCard } from '../../components/BookingCard';
import { Section, type IconName } from '../../components/ui';
import { businesses, categories, type CategoryId } from '../../lib/data';
import { isPast, useBooking } from '../../lib/store';
import { colors, fonts } from '../../lib/theme';
import { Image as RNImage } from 'react-native';

export default function Explore() {
  const insets = useSafeAreaInsets();
  const { bookings, settings } = useBooking();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryId | null>(null);

  const next = bookings
    .filter((b) => b.status === 'upcoming' && !isPast(b))
    .sort((a, b) => a.start.localeCompare(b.start))[0];

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return businesses.filter(
      (b) =>
        (!cat || b.category === cat) &&
        (!needle ||
          b.name.toLowerCase().includes(needle) ||
          b.tagline.toLowerCase().includes(needle) ||
          b.area.toLowerCase().includes(needle) ||
          b.services.some((s) => s.name.toLowerCase().includes(needle))),
    );
  }, [q, cat]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const topRated = [...businesses].sort((a, b) => b.rating - a.rating).slice(0, 4);
  const filtering = !!q.trim() || !!cat;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 120 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <RNImage
            source={require('../../../assets/logo.png')}
            style={{ width: 30, height: 30, borderRadius: 9 }}
            accessibilityLabel="Sable logo"
          />
          <Text style={styles.hello}>
            {greet}, {settings.name}
          </Text>
        </View>
        <Text style={styles.title}>Book your next{'\n'}appointment</Text>

        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search for a service or place"
            value={q}
            onChangeText={setQ}
            placeholder="Silk press, fade, massage, dentist…"
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
            returnKeyType="search"
          />
          {q ? (
            <Pressable
              style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              onPress={() => setQ('')}
              hitSlop={8}
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 10, paddingVertical: 18 }}
      >
        {categories.map((c) => {
          const on = cat === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => setCat(on ? null : c.id)}
              style={[styles.cat, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}
            >
              <Ionicons name={c.icon as IconName} size={16} color={on ? '#fff' : colors.accent} />
              <Text style={[styles.catText, on && { color: '#fff' }]}>{c.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ paddingHorizontal: 20 }}>
        {next && !filtering ? (
          <View>
            <Text style={styles.label}>Next up</Text>
            <BookingCard b={next} highlight />
          </View>
        ) : null}
      </View>

      {!filtering ? (
        <View style={{ marginTop: 8 }}>
          <View style={{ paddingHorizontal: 20 }}>
            <Section title="Top rated near you">
              <View />
            </Section>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 8 }}
          >
            {topRated.map((b, i) => (
              <BizCard index={i} key={b.id} b={b} wide />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ paddingHorizontal: 20 }}>
        <Section title={filtering ? `${list.length} place${list.length === 1 ? '' : 's'}` : 'All places'}>
          <View style={{ gap: 16 }}>
            {list.map((b, i) => (
              <BizCard index={i} key={b.id} b={b} />
            ))}
            {list.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="search-outline" size={28} color={colors.textMuted} />
                <Text style={styles.emptyText}>
                  Nothing matches “{q}”. Try a service like “nails” or an area like “Liguanea”.
                </Text>
              </View>
            ) : null}
          </View>
        </Section>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hello: { color: colors.textDim, fontSize: 15, fontWeight: '600' },
  title: { color: colors.text, fontSize: 32, fontFamily: fonts.serif, fontWeight: '800', marginTop: 4, lineHeight: 38 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    marginTop: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 14 },
  cat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  label: {
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  empty: { alignItems: 'center', gap: 10, padding: 30 },
  emptyText: { color: colors.textDim, textAlign: 'center', lineHeight: 20 },
});
