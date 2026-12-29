import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BizArt, Button, IconButton, Initials } from '../../components/ui';
import { byId } from '../../lib/data';
import { goBack } from '../../lib/nav';
import { leadLabel, supported as remindersSupported } from '../../lib/reminders';
import { duration, longDate, timeLabel } from '../../lib/slots';
import { changeBlocked, CHANGE_CUTOFF_HOURS } from '../../lib/rules';
import { isPast, paymentLabel, servicesOf, useBooking } from '../../lib/store';
import { colors, money, shadow, fonts } from '../../lib/theme';

export default function BookingScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const insets = useSafeAreaInsets();
  const { bookings, settings, cancel, addCalendar, setDraft, say } = useBooking();
  const bk = bookings.find((x) => x.id === id);
  const biz = bk ? byId(bk.businessId) : undefined;
  const pop = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (fresh) Animated.spring(pop, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }).start();
  }, [fresh]);

  if (!bk || !biz) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.textDim }}>This booking is no longer here.</Text>
        <Button title="Go home" variant="ghost" onPress={() => router.replace('/')} />
      </View>
    );
  }

  const start = new Date(bk.start);
  const end = new Date(start.getTime() + bk.minutes * 60000);
  const staff = biz.staff.find((s) => s.id === bk.staffId);
  const past = isPast(bk) || bk.status === 'arrived' || bk.status === 'no_show';
  const cancelled = bk.status === 'cancelled';
  const active = !past && !cancelled;
  const lockedReason = changeBlocked('reschedule', { startMs: start.getTime(), status: bk.status });
  const hoursLeft = (start.getTime() - Date.now()) / 3600000;
  const freeCancel = hoursLeft >= biz.freeCancelHours;
  const owed = bk.total - bk.paid;

  const doCancel = async () => {
    setWorking(true);
    try {
      const { refund } = await cancel(bk.id);
      say(refund ? `Cancelled. ${money(refund)} refunded to your demo card.` : 'Booking cancelled');
    } catch (e) {
      say(e instanceof Error ? e.message : "That didn't cancel. Try again.");
    } finally {
      setWorking(false);
    }
  };
  const askCancel = () => {
    const msg = freeCancel
      ? `Cancel ${biz.name} on ${longDate(start)}?${bk.paid ? ` Your ${money(bk.paid)} comes back in full.` : ''}`
      : `It's less than ${biz.freeCancelHours} hours before, so ${bk.paid ? `the ${money(bk.paid)} you paid isn't refunded` : 'the place may note a late cancellation'}.`;
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) doCancel();
      return;
    }
    Alert.alert('Cancel booking?', msg, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel booking', style: 'destructive', onPress: doCancel },
    ]);
  };
  const reschedule = () => {
    setDraft({ businessId: biz.id, serviceIds: bk.serviceIds, staffId: bk.staffId, rescheduleId: bk.id });
    router.push('/book');
  };
  const bookAgain = () => {
    setDraft({ businessId: biz.id, serviceIds: bk.serviceIds, staffId: bk.staffId });
    router.push('/book');
  };
  const calendar = async () => {
    setWorking(true);
    const r = await addCalendar(bk.id).catch(() => null);
    setWorking(false);
    say(
      r === 'downloaded'
        ? 'Calendar file downloaded'
        : r
          ? 'Added to your calendar'
          : 'Calendar access was not allowed',
    );
  };
  const directions = () => {
    const q = encodeURIComponent(biz.address + ', Kingston, Jamaica');
    Linking.openURL(
      Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`,
    ).catch(() => {});
  };

  const banner = fresh === 'new' ? "You're booked" : fresh === 'moved' ? 'Moved to the new time' : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon={fresh ? 'close' : 'chevron-back'}
          label={fresh ? 'Done' : 'Back'}
          onPress={() => (fresh ? router.replace('/bookings') : goBack())}
        />
        <Text style={styles.headTitle}>Booking</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: 60 }}>
        {banner && !cancelled ? (
          <Animated.View style={[styles.success, { transform: [{ scale: pop }], opacity: pop }]}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={34} color="#fff" />
            </View>
            <Text style={styles.successTitle}>{banner}</Text>
            <Text style={styles.successSub}>
              {bk.paid && fresh === 'new'
                ? bk.method === 'paypal'
                  ? `${money(bk.paid)} paid as a PayPal sandbox test (no real money). `
                  : `${money(bk.paid)} paid with your demo card. `
                : ''}
              {remindersSupported && settings.leads.length
                ? `We'll remind you ${settings.leads.map(leadLabel).join(' and ')}.`
                : remindersSupported
                  ? ''
                  : 'Reminders work in the phone app.'}
            </Text>
          </Animated.View>
        ) : null}

        <View style={[styles.ticket, cancelled && { opacity: 0.88 }]}>
          <BizArt b={biz} height={110} radius={18} iconSize={42} />
          <View style={{ padding: 6, paddingTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={styles.biz} numberOfLines={1}>
                {biz.name}
              </Text>
              <View
                style={[
                  styles.status,
                  {
                    backgroundColor:
                      bk.status === 'arrived'
                        ? colors.successSoft
                        : cancelled || past
                          ? colors.surface2
                          : colors.successSoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    {
                      color:
                        bk.status === 'arrived' ? colors.success : cancelled || past ? colors.textDim : colors.success,
                    },
                  ]}
                >
                  {cancelled
                    ? 'Cancelled'
                    : bk.status === 'arrived'
                      ? 'Checked in'
                      : bk.status === 'no_show'
                        ? 'Missed'
                        : past
                          ? 'Completed'
                          : 'Confirmed'}
                </Text>
              </View>
            </View>
            <Text style={styles.when}>{longDate(start)}</Text>
            <Text style={styles.time}>
              {timeLabel(start)} to {timeLabel(end)} · {duration(bk.minutes)}
            </Text>

            <View style={styles.perf}>
              {Array.from({ length: 18 }).map((_, i) => (
                <View key={i} style={styles.perfDot} />
              ))}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {staff ? <Initials name={staff.name} color={staff.color} size={42} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.with}>{staff?.name}</Text>
                <Text style={styles.sub}>{staff?.role}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.sub}>Reference</Text>
                <Text style={styles.ref}>{bk.ref}</Text>
              </View>
            </View>

            <View style={{ marginTop: 16, gap: 6 }}>
              {servicesOf(biz, bk.serviceIds).map((s) => (
                <View key={s.id} style={styles.line}>
                  <Text style={styles.lineText}>{s.name}</Text>
                  <Text style={styles.lineText}>{money(s.price)}</Text>
                </View>
              ))}
              <View style={styles.line}>
                <Text style={styles.lineBold}>Total</Text>
                <Text style={styles.lineBold}>{money(bk.total)}</Text>
              </View>
              <View style={styles.line}>
                <Text style={styles.lineText}>
                  Paid
                  {paymentLabel(bk) ? ` (${paymentLabel(bk)})` : ''}
                </Text>
                <Text style={styles.lineText}>{money(bk.paid)}</Text>
              </View>
              {cancelled && bk.refunded ? (
                <View style={styles.line}>
                  <Text style={[styles.lineText, { color: colors.success }]}>Refunded</Text>
                  <Text style={[styles.lineText, { color: colors.success }]}>{money(bk.refunded)}</Text>
                </View>
              ) : null}
              {active && owed > 0 ? (
                <View style={styles.line}>
                  <Text style={styles.lineText}>Due at the venue</Text>
                  <Text style={styles.lineText}>{money(owed)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.place}>
          <Ionicons name="location" size={18} color={colors.accent} />
          <Text style={[styles.lineText, { flex: 1 }]}>{biz.address}</Text>
          <Button
            title="Directions"
            variant="ghost"
            onPress={directions}
            style={{ paddingVertical: 8, paddingHorizontal: 12 }}
          />
        </View>

        {active ? (
          <View style={{ gap: 10, marginTop: 18 }}>
            <Button
              title={
                bk.calendarId
                  ? 'In your calendar'
                  : Platform.OS === 'web'
                    ? 'Download calendar file'
                    : 'Add to calendar'
              }
              icon={bk.calendarId ? 'checkmark-circle' : 'calendar-outline'}
              variant="ghost"
              onPress={calendar}
              disabled={!!bk.calendarId && Platform.OS !== 'web'}
              loading={working}
            />
            {lockedReason ? (
              <View style={styles.locked} accessibilityLiveRegion="polite">
                <Ionicons name="time-outline" size={18} color={colors.warning} />
                <Text style={styles.lockedText}>{lockedReason}</Text>
              </View>
            ) : (
              <>
                <Button title="Reschedule" icon="swap-horizontal" variant="ghost" onPress={reschedule} />
                <Button title="Cancel booking" icon="close-circle-outline" variant="danger" onPress={askCancel} />
              </>
            )}
            <Text style={styles.policy}>
              {freeCancel
                ? `Free cancellation until ${longDate(new Date(start.getTime() - biz.freeCancelHours * 3600000))}, ${timeLabel(new Date(start.getTime() - biz.freeCancelHours * 3600000))}.`
                : `Inside the ${biz.freeCancelHours}-hour window, so a cancellation isn't refunded.`}{' '}
              Changes close {CHANGE_CUTOFF_HOURS} hours before the visit.
            </Text>
            {remindersSupported && bk.reminderIds.length ? (
              <Text style={styles.policy}>
                {bk.reminderIds.length} reminder{bk.reminderIds.length > 1 ? 's' : ''} set on this phone.
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={{ marginTop: 18 }}>
            <Button title="Book this again" icon="refresh" onPress={bookAgain} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  headTitle: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  success: { alignItems: 'center', marginBottom: 18, marginTop: 4 },
  successIcon: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  successTitle: { color: colors.text, fontSize: 24, fontFamily: fonts.serif, fontWeight: '800' },
  successSub: {
    color: colors.textDim,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 20,
    paddingHorizontal: 10,
  },
  ticket: { backgroundColor: colors.surface, borderRadius: 24, padding: 10, ...shadow },
  biz: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '800' },
  status: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  statusText: { fontSize: 12, fontWeight: '800' },
  when: { color: colors.text, fontSize: 22, fontFamily: fonts.serif, fontWeight: '800', marginTop: 10 },
  time: { color: colors.textDim, fontSize: 15, marginTop: 2 },
  perf: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 16 },
  perfDot: { width: 8, height: 2, borderRadius: 1, backgroundColor: colors.border },
  with: { color: colors.text, fontWeight: '800', fontSize: 15 },
  sub: { color: colors.textDim, fontSize: 12 },
  ref: { color: colors.accent, fontWeight: '800', fontSize: 16, letterSpacing: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  lineText: { color: colors.textDim, fontSize: 14 },
  lineBold: { color: colors.text, fontSize: 15, fontWeight: '800' },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 10,
    paddingLeft: 14,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  policy: { color: colors.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 17 },
  locked: { flexDirection: 'row', gap: 10, backgroundColor: colors.warningSoft, borderRadius: 14, padding: 12 },
  lockedText: { flex: 1, color: colors.warningText, fontSize: 13, lineHeight: 18, fontWeight: '600' },
});
