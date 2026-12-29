// The venue owner's view: a day's bookings at their place, check-ins and no-shows, and blocked time.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '../components/ui';
import { BlockTimeForm, type BlockInput } from '../components/venue/BlockTimeForm';
import { VenueItemCard, type VenueAction } from '../components/venue/VenueItemCard';
import { api, ApiError, type VenueDay } from '../lib/api';
import { goBack } from '../lib/nav';
import { addDays, dayKey, startOfDay } from '../lib/slots';
import { useBooking } from '../lib/store';
import { colors, fonts, money, shadow } from '../lib/theme';

export default function Venue() {
  const insets = useSafeAreaInsets();
  const { account, mode, say } = useBooking();
  const days = useMemo(() => Array.from({ length: 8 }, (_, i) => addDays(startOfDay(new Date()), i - 1)), []);
  const [dayIdx, setDayIdx] = useState(1);
  const [data, setData] = useState<VenueDay | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const token = account?.token ?? null;
  const owner = account?.user.role === 'owner';
  const day = dayKey(days[dayIdx]);

  const load = useCallback(async () => {
    if (!token || !owner) return;
    setLoading(true);
    setError('');
    try {
      setData(await api.venueDay(token, day));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The venue view did not load. Try again.');
    } finally {
      setLoading(false);
    }
  }, [token, owner, day]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (a: VenueAction | ({ action: 'block' } & BlockInput)) => {
    if (!token) return;
    setBusy(true);
    try {
      await api.venue(token, a.action === 'block' ? { ...a, day } : a);
      say(
        a.action === 'block'
          ? 'Time blocked'
          : a.action === 'unblock'
            ? 'Block removed'
            : a.status === 'arrived'
              ? 'Marked arrived'
              : a.status === 'no_show'
                ? 'Marked no-show'
                : 'Mark undone',
      );
      if (a.action === 'block') setBlocking(false);
      await load();
    } catch (e) {
      say(e instanceof ApiError ? e.message : 'That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (mode !== 'live' || !owner) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Ionicons name="storefront-outline" size={36} color={colors.textMuted} />
        <Text style={styles.centerText}>
          {mode !== 'live'
            ? "The venue view needs the booking server, which can't be reached right now."
            : 'The venue view is for the venue team. Try the venue owner demo to see it.'}
        </Text>
        <Button title="Open your account" variant="ghost" onPress={() => router.replace('/account')} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        <View style={{ flex: 1 }}>
          <Text style={styles.headTitle}>Venue view</Text>
          <Text style={styles.headSub} numberOfLines={1}>
            {data?.venue.name ?? 'Loading…'}
            {account?.user.isDemo ? ' · shared demo' : ''}
          </Text>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={load} tintColor={colors.accent} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
          {days.map((d, i) => {
            const on = i === dayIdx;
            return (
              <Pressable
                key={dayKey(d)}
                onPress={() => setDayIdx(i)}
                style={[styles.day, on && styles.dayOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={d.toDateString()}
              >
                <Text style={[styles.dayName, on && { color: '#E9D5F5' }]}>
                  {i === 1 ? 'Today' : i === 0 ? 'Yest.' : d.toLocaleDateString(undefined, { weekday: 'short' })}
                </Text>
                <Text style={[styles.dayNum, on && { color: '#fff' }]}>{d.getDate()}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          {data ? (
            <View style={styles.stats}>
              <Stat label="Booked" value={String(data.summary.booked)} />
              <Stat label="Arrived" value={String(data.summary.arrived)} color={colors.success} />
              <Stat label="No-shows" value={String(data.summary.noShow)} />
              <Stat label="Expected" value={money(data.summary.expected)} />
            </View>
          ) : null}

          {data?.hours ? (
            <View style={styles.blockBox}>
              <Pressable
                onPress={() => setBlocking((v) => !v)}
                style={styles.blockHead}
                accessibilityRole="button"
                accessibilityState={{ expanded: blocking }}
              >
                <Ionicons name="lock-closed-outline" size={18} color={colors.accent} />
                <Text style={styles.blockTitle}>Block time</Text>
                <Ionicons name={blocking ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textDim} />
              </Pressable>
              {blocking ? (
                <BlockTimeForm day={data} busy={busy} onSubmit={(b) => act({ action: 'block', ...b })} />
              ) : null}
            </View>
          ) : null}

          {loading && !data ? (
            <View style={styles.state}>
              <ActivityIndicator color={colors.accent} accessibilityLabel="Loading the day" />
            </View>
          ) : error ? (
            <View style={styles.state}>
              <Text style={styles.errorText} accessibilityLiveRegion="polite">
                {error}
              </Text>
              <Button title="Try again" variant="ghost" icon="refresh" onPress={load} />
            </View>
          ) : data && !data.hours ? (
            <View style={styles.state}>
              <Ionicons name="moon-outline" size={26} color={colors.textMuted} />
              <Text style={styles.centerText}>{data.venue.name} is closed this day.</Text>
            </View>
          ) : data && data.items.length === 0 ? (
            <View style={styles.state}>
              <Ionicons name="calendar-clear-outline" size={26} color={colors.textMuted} />
              <Text style={styles.centerText}>No bookings yet this day.</Text>
            </View>
          ) : (
            data?.items.map((item) => <VenueItemCard key={item.id} item={item} day={data} busy={busy} onAction={act} />)
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, color = colors.text }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  headTitle: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  headSub: { color: colors.textDim, fontSize: 13 },
  days: { paddingHorizontal: 20, gap: 8, paddingVertical: 10 },
  day: {
    width: 58,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  dayOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayName: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  dayNum: { color: colors.text, fontSize: 18, fontFamily: fonts.serif, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 10, ...shadow },
  statValue: { fontSize: 17, fontFamily: fonts.serif, fontWeight: '800' },
  statLabel: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  blockBox: { backgroundColor: colors.surface, borderRadius: 18, padding: 14, gap: 12, ...shadow },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  blockTitle: { flex: 1, color: colors.text, fontWeight: '800', fontSize: 15 },
  state: { alignItems: 'center', gap: 10, padding: 30 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.bg },
  centerText: { color: colors.textDim, textAlign: 'center', lineHeight: 20, maxWidth: 340 },
  errorText: { color: colors.danger, textAlign: 'center' },
});
