import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckoutSummary } from '../components/CheckoutSummary';
import { METHODS, PAYPAL, payButton } from '../lib/checkoutButton';
import { FreshSlots } from '../components/FreshSlots';
import PayPalButtons from '../components/PayPalButtons';
import { Button, IconButton } from '../components/ui';
import { ApiError, type LiveSlot } from '../lib/api';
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
import { longDate, timeLabel } from '../lib/slots';
import { amountDue } from '../lib/rules';
import { totals, useBooking, type PayMethod, type PaypalPayment } from '../lib/store';
import { colors, money, shadow, fonts } from '../lib/theme';

export default function Checkout() {
  const insets = useSafeAreaInsets();
  const { draft, setDraft, confirm, settings, bookings, mode, account } = useBooking();
  const live = mode === 'live';
  const needsAccount = live && !account;
  const [taken, setTaken] = useState<{ message: string; slots: LiveSlot[] } | null>(null);
  // A PayPal test payment that went through just as the time was taken: it books the next pick.
  const [held, setHeld] = useState<PaypalPayment | null>(null);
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
  const due = amountDue({ price, depositPct: b.depositPct, method, payFull: full });
  const later = price - due;
  const payFull = b.depositPct === 0 ? true : full;
  const usd = usdFromJmd(due);
  const payingPaypal = paypalOn && method === 'paypal' && !resched && due > 0;
  // On the web PayPal's own buttons sit in the page, in place of the Pay button.
  const paypalInPage = payingPaypal && Platform.OS === 'web' && !busy && !needsAccount && !held;

  /** Shows "just taken" with fresh times, or the error itself. */
  const failed = (e: unknown, paypal?: PaypalPayment) => {
    if (e instanceof ApiError && e.code === 'slot_taken') {
      setTaken({ message: e.message, slots: e.data.slots ?? [] });
      if (paypal) setHeld(paypal);
      setError('');
    } else {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  };
  const pickFresh = (s: LiveSlot) => {
    setDraft({ ...draft, start: s.start, slotStaff: s.staffIds });
    setTaken(null);
  };

  const showBooking = (id: string) => {
    if (router.canDismiss()) router.dismissAll();
    router.replace({ pathname: '/booking/[id]', params: { id, fresh: resched ? 'moved' : 'new' } });
  };
  // Web: PayPal's buttons have captured the payment; the server checks it, then the booking is made.
  const paidWithPaypal = async (orderId: string, paidUsd: number, ref: string) => {
    let payment: PaypalPayment | undefined;
    setBusy(true);
    setError('');
    try {
      if (paidUsd !== usd) throw new Error('The amount changed while PayPal was open. Nothing was booked.');
      // Signed in to the live server, the server checks the payment with PayPal itself.
      const check = live ? null : await checkPayment({ orderId, usd: paidUsd, ref }, { url: verifyUrl(Platform.OS) });
      if (check && !check.ok) {
        throw new Error(`PayPal didn't confirm this payment (${check.reason}). Nothing was booked.`);
      }
      payment = { orderId, usd: paidUsd, checked: check?.checked ?? false, ref };
      const booking = await confirm('paypal', payFull, { paypal: payment });
      showBooking(booking.id);
    } catch (e) {
      failed(e, payment);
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
    if (needsAccount) {
      router.push('/account');
      return;
    }
    if (held) {
      setBusy(true);
      setError('');
      try {
        const booking = await confirm('paypal', payFull, { paypal: held });
        showBooking(booking.id);
      } catch (e) {
        failed(e, held);
        setBusy(false);
      }
      return;
    }
    if (payingPaypal) {
      openPaypal().catch(() => setError("PayPal didn't open. Try again, or pick a demo card."));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (!live) await new Promise((r) => setTimeout(r, resched ? 500 : 1600)); // pretend the payment provider is thinking
      const booking = await confirm(method === 'paypal' ? 'visa' : method, payFull);
      showBooking(booking.id);
    } catch (e) {
      failed(e);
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
        <CheckoutSummary
          b={b}
          serviceIds={draft.serviceIds}
          start={start}
          minutes={minutes}
          price={price}
          staffName={staff?.name}
        />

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
        <View style={[styles.note, { marginTop: 10 }]}>
          <Ionicons
            name={live ? 'cloud-done-outline' : 'phone-portrait-outline'}
            size={18}
            color={live ? colors.success : colors.warning}
          />
          <Text style={styles.noteText}>
            {needsAccount
              ? 'Sign in to book. Bookings are kept in your account so a time can never be double-booked. The demo account takes one tap.'
              : live
                ? `Booked live with ${b.name}${account?.user.isDemo ? ' on the shared demo account' : ''}.`
                : 'Offline: this booking is saved on this phone only.'}
          </Text>
        </View>
        {taken ? <FreshSlots message={taken.message} slots={taken.slots} onPick={pickFresh} /> : null}
        {held ? (
          <Text style={styles.heldText}>
            Your PayPal test payment is kept. Pick a new time, then tap Book this time.
          </Text>
        ) : null}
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
            {...payButton({ needsAccount, held: !!held, busy, resched: !!resched, payingPaypal, due, usd })}
            onPress={pay}
            loading={busy}
            disabled={!!taken}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  headTitle: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  sub: { color: colors.textDim, fontSize: 13 },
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
  heldText: { color: colors.warningText, marginTop: 10, textAlign: 'center', fontWeight: '600' },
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
