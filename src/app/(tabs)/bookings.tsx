import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookingCard } from '../../components/BookingCard';
import { Button } from '../../components/ui';
import { dayKey, sameDay } from '../../lib/slots';
import { isPast, useBooking } from '../../lib/store';
import { colors, shadow, fonts } from '../../lib/theme';

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function Bookings() {
  const insets = useSafeAreaInsets();
  const { bookings } = useBooking();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [month, setMonth] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [picked, setPicked] = useState<Date | null>(null);

  const upcoming = bookings
    .filter((b) => b.status === 'upcoming' && !isPast(b))
    .sort((a, b) => a.start.localeCompare(b.start));
  const past = bookings
    .filter((b) => b.status === 'cancelled' || isPast(b))
    .sort((a, b) => b.start.localeCompare(a.start));
  const marks = new Map<string, 'up' | 'past'>();
  bookings
    .filter((b) => b.status === 'upcoming')
    .forEach((b) => marks.set(dayKey(new Date(b.start)), isPast(b) ? 'past' : 'up'));

  let list = tab === 'upcoming' ? upcoming : past;
  if (picked) list = bookings.filter((b) => sameDay(new Date(b.start), picked));

  const first = new Date(month);
  const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= daysIn; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
  while (cells.length % 7) cells.push(null);
  const shift = (n: number) => {
    const d = new Date(month);
    d.setMonth(d.getMonth() + n);
    setMonth(d);
    setPicked(null);
  };
  const today = new Date();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 120 }}
    >
      <Text style={styles.title}>Bookings</Text>

      <View style={styles.cal}>
        <View style={styles.calHead}>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => shift(-1)}
            hitSlop={10}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.month}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
          <Pressable
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => shift(1)}
            hitSlop={10}
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.week}>
          {WD.map((w, i) => (
            <Text key={i} style={styles.wd}>
              {w}
            </Text>
          ))}
        </View>
        <View style={styles.cells}>
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={styles.cell} />;
            const m = marks.get(dayKey(d));
            const on = picked && sameDay(d, picked);
            const isToday = sameDay(d, today);
            return (
              <Pressable
                key={i}
                style={styles.cell}
                onPress={() => setPicked(on ? null : d)}
                accessibilityLabel={d.toDateString()}
              >
                <View
                  style={[
                    styles.dayCircle,
                    isToday && { borderColor: colors.accent, borderWidth: 1.5 },
                    on && { backgroundColor: colors.accent },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      on && { color: '#fff' },
                      d < today && !isToday && { color: colors.textMuted },
                    ]}
                  >
                    {d.getDate()}
                  </Text>
                </View>
                <View
                  style={[
                    styles.mark,
                    { backgroundColor: m === 'up' ? colors.accent : m === 'past' ? colors.textMuted : 'transparent' },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {picked ? (
        <View style={styles.filterRow}>
          <Text style={styles.filterText}>
            {picked.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
          <Pressable onPress={() => setPicked(null)} hitSlop={8}>
            <Text style={styles.clear}>Show all</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.seg}>
          {(['upcoming', 'past'] as const).map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[styles.segBtn, tab === t && styles.segOn]}>
              <Text style={[styles.segText, tab === t && { color: colors.text }]}>
                {t === 'upcoming' ? `Upcoming (${upcoming.length})` : `Past (${past.length})`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ gap: 12 }}>
        {list.map((b, i) => (
          <BookingCard index={i} key={b.id} b={b} />
        ))}
        {list.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calendar-clear-outline" size={30} color={colors.textMuted} />
            <Text style={styles.emptyText}>
              {picked
                ? 'Nothing booked on this day.'
                : tab === 'upcoming'
                  ? 'No upcoming appointments.'
                  : 'No past appointments yet.'}
            </Text>
            {tab === 'upcoming' && !picked ? (
              <Button title="Find a place" variant="ghost" onPress={() => router.navigate('/')} />
            ) : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 30, fontFamily: fonts.serif, fontWeight: '800', marginBottom: 16 },
  cal: { backgroundColor: colors.surface, borderRadius: 22, padding: 14, ...shadow },
  calHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 10,
  },
  month: { color: colors.text, fontSize: 16, fontWeight: '800' },
  week: { flexDirection: 'row' },
  wd: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 4 },
  cells: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  dayCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dayText: { color: colors.text, fontWeight: '600' },
  mark: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  seg: { flexDirection: 'row', backgroundColor: colors.surface2, borderRadius: 14, padding: 4, marginVertical: 18 },
  segBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  segOn: { backgroundColor: colors.surface, ...shadow },
  segText: { color: colors.textDim, fontWeight: '700' },
  filterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 18 },
  filterText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  clear: { color: colors.accent, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 10, padding: 30 },
  emptyText: { color: colors.textDim, textAlign: 'center' },
});
