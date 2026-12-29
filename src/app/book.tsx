import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, Initials } from '../components/ui';
import { businesses, byId } from '../lib/data';
import { goBack } from '../lib/nav';
import { addDays, dayKey, duration, longDate, startOfDay, timeLabel, type Slot } from '../lib/slots';
import { servicesOf, totals, useBooking } from '../lib/store';
import { colors, money, fonts } from '../lib/theme';
import { useAvailability } from '../lib/useAvailability';

export default function Book() {
  const insets = useSafeAreaInsets();
  const { draft, setDraft, busyFor, bookings, mode, account } = useBooking();
  const b = draft ? byId(draft.businessId) : undefined;
  const resched = draft?.rescheduleId ? bookings.find((x) => x.id === draft.rescheduleId) : undefined;
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(startOfDay(new Date()), i)), []);
  const [staff, setStaff] = useState<string>(draft?.staffId || 'any');
  const biz = b ?? businesses[0];
  const { minutes, price } = totals(biz, draft?.serviceIds ?? []);
  const mine = busyFor(biz.id);
  const avail = useAvailability({
    live: mode === 'live' && !!b,
    token: account?.token ?? null,
    business: biz,
    serviceIds: draft?.serviceIds ?? [],
    minutes,
    days,
    mine,
    ignoreId: draft?.rescheduleId,
  });
  const firstDayFor = (id: string, from = 0) => days.findIndex((d, i) => i >= from && avail.slotsFor(d, id).length > 0);
  const [dayIdx, setDayIdx] = useState(() => Math.max(0, firstDayFor(draft?.staffId || 'any')));
  const [slot, setSlot] = useState<Slot | null>(null);
  const touched = useRef(false);
  // Live times can differ from the phone's estimate: open on the first day that really has room.
  useEffect(() => {
    if (avail.source !== 'live' || touched.current) return;
    const i = firstDayFor(staff);
    if (i >= 0) setDayIdx(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avail.source]);

  if (!draft || !b) return <Redirect href="/" />;
  const day = days[dayIdx];
  const slots = avail.slotsFor(day, staff);
  const loading = avail.source === 'loading';
  const groups = [
    { label: 'Morning', items: slots.filter((s) => s.start.getHours() < 12) },
    { label: 'Afternoon', items: slots.filter((s) => s.start.getHours() >= 12 && s.start.getHours() < 17) },
    { label: 'Evening', items: slots.filter((s) => s.start.getHours() >= 17) },
  ].filter((g) => g.items.length);

  const pickStaff = (id: string) => {
    touched.current = true;
    setStaff(id);
    setSlot(null);
    // jump ahead when this person has nothing left on the chosen day
    if (!avail.slotsFor(day, id).length) {
      const i = firstDayFor(id, dayIdx);
      if (i >= 0) setDayIdx(i);
    }
  };
  const nextOpen = firstDayFor(staff, dayIdx + 1);
  const pickDay = (i: number) => {
    touched.current = true;
    setDayIdx(i);
    setSlot(null);
  };
  const next = () => {
    if (!slot) return;
    setDraft({ ...draft, staffId: staff, start: slot.start.toISOString(), slotStaff: slot.staffIds });
    router.push('/checkout');
  };

  const closed = b.closedDays.includes(day.getDay());
  const staffName = slot ? b.staff.find((s) => s.id === (staff === 'any' ? slot.staffIds[0] : staff))?.name : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        <View style={{ flex: 1 }}>
          <Text style={styles.headTitle}>{resched ? 'Pick a new time' : 'Pick a time'}</Text>
          <Text style={styles.headSub} numberOfLines={1}>
            {b.name} · {duration(minutes)}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={{ paddingHorizontal: 20 }}>
          <View style={styles.summary}>
            <Ionicons name="sparkles" size={16} color={colors.accent} />
            <Text style={styles.summaryText} numberOfLines={2}>
              {servicesOf(b, draft.serviceIds)
                .map((s) => s.name)
                .join(' + ')}
            </Text>
            <Text style={styles.summaryPrice}>{money(price)}</Text>
          </View>
          <Text style={styles.label}>With</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
        >
          <Pressable onPress={() => pickStaff('any')} style={[styles.person, staff === 'any' && styles.personOn]}>
            <View style={styles.anyIcon}>
              <Ionicons name="people" size={20} color={colors.accent} />
            </View>
            <Text style={styles.personName}>Anyone</Text>
            <Text style={styles.personRole}>Most times</Text>
          </Pressable>
          {b.staff.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => pickStaff(s.id)}
              style={[styles.person, staff === s.id && styles.personOn]}
              accessibilityLabel={`With ${s.name}`}
            >
              <Initials name={s.name} color={s.color} size={40} />
              <Text style={styles.personName} numberOfLines={1}>
                {s.name.replace('Dr. ', 'Dr ')}
              </Text>
              <Text style={styles.personRole} numberOfLines={1}>
                {s.role}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={{ paddingHorizontal: 20 }}>
          {/* The strip covers three weeks, so name every month it shows (e.g. "December 2026 – January 2027"). */}
          <Text style={styles.label}>{monthSpan(days[0], days[days.length - 1])}</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        >
          {days.map((d, i) => {
            const on = i === dayIdx;
            const shut = b.closedDays.includes(d.getDay());
            return (
              <Pressable
                key={dayKey(d)}
                onPress={() => pickDay(i)}
                style={[styles.day, on && styles.dayOn, shut && !on && { opacity: 0.4 }]}
                accessibilityLabel={longDate(d)}
              >
                <Text style={[styles.dayName, on && { color: '#E9D5F5' }]}>
                  {i === 0
                    ? 'Today'
                    : d.getDate() === 1
                      ? d.toLocaleDateString(undefined, { month: 'short' })
                      : d.toLocaleDateString(undefined, { weekday: 'short' })}
                </Text>
                <Text style={[styles.dayNum, on && { color: '#fff' }]}>{d.getDate()}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: 20, marginTop: 8 }}>
          {avail.source === 'live' ? (
            <View style={styles.liveRow} accessibilityLiveRegion="polite">
              <View style={[styles.dot, { backgroundColor: colors.success }]} />
              <Text style={styles.liveText}>Live times from {b.name}</Text>
            </View>
          ) : avail.source === 'estimate' ? (
            <Pressable style={styles.liveRow} onPress={avail.reload} accessibilityRole="button">
              <View style={[styles.dot, { backgroundColor: colors.warning }]} />
              <Text style={[styles.liveText, { color: colors.warningText }]}>
                Live times didn't load, so these are estimates. Tap to retry.
              </Text>
            </Pressable>
          ) : null}
          {loading && !closed ? (
            <View style={styles.empty}>
              <ActivityIndicator color={colors.accent} accessibilityLabel="Checking free times" />
              <Text style={styles.emptyText}>Checking free times…</Text>
            </View>
          ) : closed ? (
            <View style={styles.empty}>
              <Ionicons name="moon-outline" size={26} color={colors.textMuted} />
              <Text style={styles.emptyText}>
                {b.name} is closed on {day.toLocaleDateString(undefined, { weekday: 'long' })}s.
              </Text>
            </View>
          ) : groups.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="hourglass-outline" size={26} color={colors.textMuted} />
              <Text style={styles.emptyText}>
                Fully booked on this day{staff !== 'any' ? ` for ${b.staff.find((x) => x.id === staff)?.name}` : ''}.
              </Text>
              {nextOpen >= 0 && !loading && (
                <Pressable onPress={() => pickDay(nextOpen)} style={styles.jump} accessibilityLabel="Next free day">
                  <Text style={styles.jumpText}>Next free: {longDate(days[nextOpen])}</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.accent} />
                </Pressable>
              )}
            </View>
          ) : (
            groups.map((g) => (
              <View key={g.label}>
                <Text style={styles.label}>{g.label}</Text>
                <View style={styles.grid}>
                  {g.items.map((s) => {
                    const on = slot?.start.getTime() === s.start.getTime();
                    return (
                      <Pressable
                        key={s.start.toISOString()}
                        onPress={() => setSlot(s)}
                        style={[styles.slot, on && styles.slotOn]}
                        accessibilityLabel={`Time ${timeLabel(s.start)}`}
                      >
                        <Text style={[styles.slotText, on && { color: '#fff' }]}>{timeLabel(s.start)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bottomMain}>{slot ? `${longDate(slot.start)}` : 'No time picked'}</Text>
          <Text style={styles.bottomSub}>
            {slot
              ? `${timeLabel(slot.start)} with ${staffName}`
              : `${slots.length} free time${slots.length === 1 ? '' : 's'} this day`}
          </Text>
        </View>
        <Button title="Continue" onPress={next} disabled={!slot} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  jump: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: colors.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  jumpText: { color: colors.accent, fontWeight: '700' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { flex: 1, color: colors.textDim, fontSize: 13, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  headTitle: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  headSub: { color: colors.textDim, fontSize: 13 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.accentSoft,
    borderRadius: 14,
    padding: 12,
  },
  summaryText: { flex: 1, color: colors.accent, fontWeight: '700' },
  summaryPrice: { color: colors.accent, fontWeight: '800' },
  label: {
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 22,
    marginBottom: 10,
  },
  person: {
    width: 96,
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  personOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  anyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personName: { color: colors.text, fontWeight: '700', fontSize: 13, marginTop: 2 },
  personRole: { color: colors.textDim, fontSize: 11 },
  day: {
    width: 60,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  dayOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayName: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  dayNum: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '31.5%',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  slotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  slotText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  empty: { alignItems: 'center', gap: 10, padding: 30 },
  emptyText: { color: colors.textDim, textAlign: 'center', lineHeight: 20 },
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
  bottomMain: { color: colors.text, fontSize: 16, fontWeight: '800' },
  bottomSub: { color: colors.textDim, fontSize: 13 },
});

function monthSpan(a: Date, b: Date) {
  const m = (d: Date, y: boolean) =>
    d.toLocaleDateString(undefined, y ? { month: 'long', year: 'numeric' } : { month: 'long' });
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return m(a, true);
  return a.getFullYear() === b.getFullYear() ? `${m(a, false)} – ${m(b, true)}` : `${m(a, true)} – ${m(b, true)}`;
}
