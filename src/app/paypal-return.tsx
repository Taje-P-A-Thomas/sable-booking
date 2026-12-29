// The phone apps come back here from the PayPal page (sable://paypal-return?order=..&ref=..).
// Signed in to the live server, the server checks the payment with PayPal while it books; offline,
// the web preview's server checks it first and the booking is saved on the phone as before.
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { FreshSlots } from '../components/FreshSlots';
import { Button } from '../components/ui';
import { ApiError, type LiveSlot } from '../lib/api';
import { byId } from '../lib/data';
import { checkPayment, isOrderId, usdFromJmd, verifyUrl } from '../lib/paypal';
import { clearPending, loadPending, pendingFor, type PendingPaypal } from '../lib/paypalCheckout';
import { amountDue } from '../lib/rules';
import { totals, useBooking, type PaypalPayment } from '../lib/store';
import { colors } from '../lib/theme';

type Taken = { message: string; slots: LiveSlot[]; pending: PendingPaypal; payment: PaypalPayment };

export default function PaypalReturn() {
  const { order, ref } = useLocalSearchParams<{ order?: string; ref?: string }>();
  const store = useBooking();
  const [error, setError] = useState('');
  const [taken, setTaken] = useState<Taken | null>(null);
  const [working, setWorking] = useState(true);
  const started = useRef(false);
  const latest = useRef(store);
  useEffect(() => {
    latest.current = store;
  });

  const book = async (pending: PendingPaypal, payment: PaypalPayment) => {
    setWorking(true);
    try {
      const booking = await latest.current.confirm('paypal', pending.payFull, {
        paypal: payment,
        draft: pending.draft,
      });
      await clearPending();
      if (router.canDismiss()) router.dismissAll();
      router.replace({ pathname: '/booking/[id]', params: { id: booking.id, fresh: 'new' } });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'slot_taken') {
        setTaken({ message: e.message, slots: e.data.slots ?? [], pending, payment });
      } else setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setWorking(false);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const pending = pendingFor(await loadPending(), ref);
      if (!pending || !isOrderId(order)) {
        throw new Error("This PayPal payment doesn't match a booking on this phone. Nothing was booked.");
      }
      const biz = byId(pending.draft.businessId);
      if (!biz || !pending.draft.start) throw new Error('This booking is no longer available. Nothing was booked.');
      const { price } = totals(biz, pending.draft.serviceIds);
      const due = amountDue({ price, depositPct: biz.depositPct, method: 'paypal', payFull: pending.payFull });
      if (due !== pending.due || usdFromJmd(due) !== pending.usd) {
        throw new Error('The price changed while PayPal was open. Nothing was booked.');
      }
      const live = latest.current.mode === 'live';
      const check = live
        ? null
        : await checkPayment({ orderId: order, usd: pending.usd, ref: pending.ref }, { url: verifyUrl(Platform.OS) });
      if (check && !check.ok) {
        throw new Error(`PayPal didn't confirm this payment (${check.reason}). Nothing was booked.`);
      }
      await book(pending, { orderId: order, usd: pending.usd, checked: check?.checked ?? false, ref: pending.ref });
    })().catch((e) => {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setWorking(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, ref]);

  const pick = (s: LiveSlot) => {
    if (!taken) return;
    const pending = { ...taken.pending, draft: { ...taken.pending.draft, start: s.start, slotStaff: s.staffIds } };
    setTaken(null);
    book(pending, taken.payment);
  };

  return (
    <View style={styles.page}>
      {taken && !working ? (
        <View style={{ width: '100%', maxWidth: 420 }}>
          <Text style={styles.text}>Your PayPal test payment went through and is kept for your new time.</Text>
          <FreshSlots message={taken.message} slots={taken.slots} onPick={pick} />
        </View>
      ) : error ? (
        <>
          <Ionicons name="alert-circle-outline" size={40} color={colors.danger} />
          <Text style={styles.text} accessibilityLiveRegion="polite">
            {error}
          </Text>
          <Button title="Back to Explore" variant="ghost" onPress={() => router.replace('/')} />
        </>
      ) : (
        <>
          <ActivityIndicator accessibilityLabel="Checking your PayPal payment" color={colors.accent} />
          <Text style={styles.text}>Checking your PayPal test payment…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.bg },
  text: { color: colors.text, fontSize: 15, textAlign: 'center', lineHeight: 21, maxWidth: 360 },
});
