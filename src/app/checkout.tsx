import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PayPalButtons from '../components/PayPalButtons';
import { BizArt, Button, IconButton } from '../components/ui';
import { byId } from '../lib/data';
import { goBack } from '../lib/nav';
import { leadLabel } from '../lib/reminders';
import {
  checkoutPageUrl,
  checkPayment,
  newPaymentRef,
  RETURN_PATH,
  rateText,
  TEST_NOTE,
  usdFromJmd,
  usdText,
  verifyUrl,
} from '../lib/paypal';
import { savePending, usePaypalAvailable } from '../lib/paypalCheckout';
import { duration, longDate, timeLabel } from '../lib/slots';
import { servicesOf, totals, useBooking, type PayMethod } from '../lib/store';
import { colors, money, shadow, fonts } from '../lib/theme';

const METHODS: { id: PayMethod; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'visa', label: 'Visa •••• 4242', sub: 'Demo card', icon: 'card' },
  { id: 'mc', label: 'Mastercard •••• 5454', sub: 'Demo card', icon: 'card-outline' },
  { id: 'venue', label: 'Pay at the venue', sub: 'Nothing charged now', icon: 'storefront-outline' },
];
const PAYPAL: (typeof METHODS)[number] = {
  id: 'paypal',
  label: 'Pay with PayPal (test sandbox)',
  sub: 'Sandbox test account only · no real money',
  icon: 'logo-paypal',
};

export default function Checkout() {
  const insets = useSafeAreaInsets();
  const { draft, confirm, settings, bookings } = useBooking();
  const b = draft ? byId(draft.businessId) : undefined;
  const [method, setMethod] = useState<PayMethod>('visa');
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const paypalOn = usePaypalAvailable();
  const [paymentRef, setPaymentRef] = useState(() => newPaymentRef());

  if (!draft?.start || !b) return <Redirect href="/" />;
  const resched = draft.rescheduleId ? bookings.find((x) => x.id === draft.rescheduleId) : undefined;
  const start = new Date(draft.start);
  const { minutes, price } = totals(b, draft.serviceIds);
  const staffId = draft.staffId === 'any' ? draft.slotStaff?.[0] : draft.staffId;
  const staff = b.staff.find((s) => s.id === staffId);
  const methods = [...METHODS, ...(paypalOn ? [PAYPAL] : [])].filter((m) => m.id !== 'venue' || b.depositPct === 0);
  const deposit = Math.round((price * b.depositPct) / 100);
  const due = method === 'venue' ? 0 : b.depositPct === 0 || full ? price : deposit;
  const later = price - due;
  const payFull = b.depositPct === 0 ? true : full;
  const usd = usdFromJmd(due);
  const payingPaypal = paypalOn && method === 'paypal' && !resched && due > 0;
  // On the web PayPal's own buttons sit in the page, in place of the Pay button.
  const paypalInPage = payingPaypal && Platform.OS === 'web' && !busy;

  const showBooking = (id: string) => {
    if (router.canDismiss()) router.dismissAll();
    router.replace({ pathname: '/booking/[id]', params: { id, fresh: resched ? 'moved' : 'new' } });
  };
  // Web: PayPal's buttons have captured the payment; the server checks it, then the booking is made.
  const paidWithPaypal = async (orderId: string, paidUsd: number, ref: string) => {
    setBusy(true);
    setError('');
    try {
      if (paidUsd !== usd) throw new Error('The amount changed while PayPal was open. Nothing was booked.');
      const check = await checkPayment({ orderId, usd: paidUsd, ref }, { url: verifyUrl(Platform.OS) });
      if (!check.ok) throw new Error(`PayPal didn't confirm this payment (${check.reason}). Nothing was booked.`);
      const booking = await confirm('paypal', payFull, { paypal: { orderId, usd: paidUsd, checked: check.checked } });
      showBooking(booking.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setPaymentRef(newPaymentRef());
      setBusy(false);
    }
  };
  // Phone: PayPal runs on the web preview's page in the browser, which sends the buyer back here.
  const openPaypal = async () => {
    setError('');
    const ref = newPaymentRef();
    await savePending({ ref, usd, due, payFull, draft });
    await Linking.openURL(checkoutPageUrl(usd, ref, Linking.createURL(RETURN_PATH)));
  };

  const pay = async () => {
    if (payingPaypal) {
      openPaypal().catch(() => setError("PayPal didn't open. Try again, or pick a demo card."));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await new Promise((r) => setTimeout(r, resched ? 500 : 1600)); // pretend the payment provider is thinking
      const booking = await confirm(method === 'paypal' ? 'visa' : method, payFull);
      showBooking(booking.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        <Text style={styles.headTitle}>{resched ? 'Confirm new time' : 'Review and pay'}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: paypalInPage ? 40 + insets.bottom : 160 }}>
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <BizArt b={b} height={52} radius={14} iconSize={22} style={{ width: 52 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.biz}>{b.name}</Text>
              <Text style={styles.sub}>{b.address}</Text>
            </View>
          </View>
          <View style={styles.sep} />
          <Row icon="calendar-outline" text={longDate(start)} />
          <Row
            icon="time-outline"
            text={`${timeLabel(start)} to ${timeLabel(new Date(start.getTime() + minutes * 60000))} · ${duration(minutes)}`}
          />
          <Row icon="person-outline" text={`With ${staff?.name || 'any available staff'}`} />
          <View style={styles.sep} />
          {servicesOf(b, draft.serviceIds).map((s) => (
            <View key={s.id} style={styles.line}>
              <Text style={styles.lineText}>{s.name}</Text>
              <Text style={styles.lineText}>{money(s.price)}</Text>
            </View>
          ))}
          <View style={[styles.line, { marginTop: 6 }]}>
            <Text style={styles.total}>Total</Text>
            <Text style={styles.total}>{money(price)}</Text>
          </View>
        </View>

        {resched ? (
          <View style={[styles.note, { marginTop: 16 }]}>
            <Ionicons name="swap-horizontal" size={18} color={colors.accent} />
            <Text style={styles.noteText}>
              Moving from {longDate(new Date(resched.start))} at {timeLabel(new Date(resched.start))}. What you already
              paid ({money(resched.paid)}) moves with the booking.
            </Text>
          </View>
        ) : (
          <>
            {b.depositPct > 0 && method !== 'venue' ? (
              <View style={styles.toggle}>
                {[false, true].map((f) => (
                  <Pressable
                    key={String(f)}
                    onPress={() => setFull(f)}
                    style={[styles.toggleBtn, full === f && styles.toggleOn]}
                  >
                    <Text style={[styles.toggleTitle, full === f && { color: colors.accent }]}>
                      {f ? 'Pay in full' : `${b.depositPct}% deposit`}
                    </Text>
                    <Text style={styles.toggleSub}>{money(f ? price : deposit)} now</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text style={styles.label}>Payment method</Text>
            <View style={{ gap: 10 }}>
              {methods.map((m) => {
                const on = method === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setMethod(m.id)}
                    style={[styles.method, on && { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}
                    accessibilityLabel={m.label}
                  >
                    <Ionicons name={m.icon} size={22} color={on ? colors.accent : colors.textDim} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.methodLabel}>{m.label}</Text>
                      <Text style={styles.sub}>{m.sub}</Text>
                    </View>
                    <View style={[styles.radio, on && { borderColor: colors.accent }]}>
                      {on ? <View style={styles.radioDot} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.note, { marginTop: 16 }]}>
              <Ionicons name="information-circle-outline" size={18} color={colors.warning} />
              <Text style={styles.noteText}>
                {payingPaypal
                  ? `${TEST_NOTE} PayPal charges ${usdText(usd)} for ${money(due)} (${rateText()}). ${
                      Platform.OS === 'web'
                        ? 'Log in with a PayPal sandbox buyer account.'
                        : 'PayPal opens in your browser, then brings you back here.'
                    }`
                  : 'Demo checkout. No card details are collected and no money moves.'}
              </Text>
            </View>
          </>
        )}

        <View style={[styles.note, { marginTop: 10 }]}>
          <Ionicons name="notifications-outline" size={18} color={colors.accent} />
          <Text style={styles.noteText}>
            {settings.leads.length
              ? `Reminders ${settings.leads.map(leadLabel).join(' and ')}.`
              : 'Reminders are off in Profile.'}{' '}
            Free cancellation until {b.freeCancelHours} h before.
          </Text>
        </View>
        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {paypalInPage ? (
          <View style={styles.paypalBox}>
            <View style={styles.dueRow}>
              <Text style={styles.dueLabel}>Due now</Text>
              <Text style={styles.dueValue}>{money(due)}</Text>
            </View>
            <Text style={styles.later}>
              PayPal test charge {usdText(usd)}
              {later > 0 ? ` · ${money(later)} at the venue` : ''}
            </Text>
            <PayPalButtons
              key={paymentRef}
              usd={usd}
              description={`${b.name} booking (test) · ${money(due)}`}
              paymentRef={paymentRef}
              onPaid={paidWithPaypal}
              onCancel={() => setError('PayPal was closed before paying. Nothing was booked.')}
              onError={() => setError("PayPal couldn't finish the payment. Nothing was booked. Try again.")}
            />
          </View>
        ) : null}
      </ScrollView>

      {paypalInPage ? null : (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
          {!resched ? (
            <View style={styles.dueRow}>
              <Text style={styles.dueLabel}>Due now</Text>
              <Text style={styles.dueValue}>{money(due)}</Text>
            </View>
          ) : null}
          {!resched && later > 0 ? <Text style={styles.later}>{money(later)} at the venue</Text> : null}
          <Button
            title={
              busy
                ? resched
                  ? 'Moving…'
                  : 'Processing…'
                : resched
                  ? 'Confirm new time'
                  : payingPaypal
                    ? `Pay ${usdText(usd)} with PayPal (test)`
                    : due
                      ? `Pay ${money(due)} and book`
                      : 'Book now'
            }
            icon={
              busy
                ? undefined
                : resched
                  ? 'checkmark-circle-outline'
                  : payingPaypal
                    ? 'logo-paypal'
                    : due
                      ? 'lock-closed'
                      : 'checkmark-circle-outline'
            }
            onPress={pay}
            loading={busy}
          />
        </View>
      )}
    </View>
  );
}

function Row({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 }}>
      <Ionicons name={icon} size={17} color={colors.accent} />
      <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  headTitle: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, ...shadow },
  biz: { color: colors.text, fontWeight: '800', fontSize: 16 },
  sub: { color: colors.textDim, fontSize: 13 },
  sep: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3 },
  lineText: { color: colors.textDim, fontSize: 15 },
  total: { color: colors.text, fontSize: 17, fontWeight: '800' },
  toggle: { flexDirection: 'row', gap: 10, marginTop: 18 },
  toggleBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  toggleOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  toggleTitle: { color: colors.text, fontWeight: '800' },
  toggleSub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  label: {
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 22,
    marginBottom: 10,
  },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  methodLabel: { color: colors.text, fontWeight: '700', fontSize: 15 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  note: { flexDirection: 'row', gap: 10, backgroundColor: colors.surface2, borderRadius: 14, padding: 12 },
  noteText: { flex: 1, color: colors.textDim, fontSize: 13, lineHeight: 18 },
  error: { color: colors.danger, marginTop: 12, textAlign: 'center' },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 6,
  },
  paypalBox: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, marginTop: 16, gap: 6, ...shadow },
  dueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  dueLabel: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  dueValue: { color: colors.text, fontSize: 22, fontFamily: fonts.serif, fontWeight: '800' },
  later: { color: colors.textMuted, fontSize: 12, textAlign: 'right', marginTop: -4, marginBottom: 4 },
});
