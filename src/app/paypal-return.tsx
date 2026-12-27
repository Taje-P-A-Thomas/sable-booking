// The phone apps come back here from the PayPal page (sable://paypal-return?order=..&ref=..).
// The payment is checked with the web preview's server, then the booking is made as usual.
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/ui';
import { checkPayment, isOrderId, usdFromJmd, verifyUrl } from '../lib/paypal';
import { clearPending, loadPending, pendingFor } from '../lib/paypalCheckout';
import { byId } from '../lib/data';
import { totals, useBooking } from '../lib/store';
import { colors } from '../lib/theme';

export default function PaypalReturn() {
  const { order, ref } = useLocalSearchParams<{ order?: string; ref?: string }>();
  const { confirm } = useBooking();
  const [error, setError] = useState('');
  const started = useRef(false);
  const book = useRef(confirm);
  useEffect(() => {
    book.current = confirm;
  });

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
      const due = pending.payFull ? price : Math.round((price * biz.depositPct) / 100);
      if (due !== pending.due || usdFromJmd(due) !== pending.usd) {
        throw new Error('The price changed while PayPal was open. Nothing was booked.');
      }
      const check = await checkPayment(
        { orderId: order, usd: pending.usd, ref: pending.ref },
        { url: verifyUrl(Platform.OS) },
      );
      if (!check.ok) throw new Error(`PayPal didn't confirm this payment (${check.reason}). Nothing was booked.`);
      const booking = await book.current('paypal', pending.payFull, {
        paypal: { orderId: order, usd: pending.usd, checked: check.checked },
        draft: pending.draft,
      });
      await clearPending();
      if (router.canDismiss()) router.dismissAll();
      router.replace({ pathname: '/booking/[id]', params: { id: booking.id, fresh: 'new' } });
    })().catch((e) => setError(e instanceof Error ? e.message : 'Something went wrong.'));
  }, [order, ref]);

  return (
    <View style={styles.page}>
      {error ? (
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
