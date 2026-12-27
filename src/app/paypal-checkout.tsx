// The PayPal page the phone apps open in the browser (on the web preview). PayPal's buttons run
// here; once the test payment is done the buyer goes back to the app with the PayPal order id,
// and the app checks it and places the order. Test sandbox only: no real money moves.
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import PayPalButtons from '../components/PayPalButtons';
import { Button } from '../components/ui';
import {
  isPaypalEnabled,
  isRef,
  parseAmount,
  paypalClientId,
  rateText,
  returnLink,
  TEST_NOTE,
  usdText,
} from '../lib/paypal';
import { colors, fonts, shadow } from '../lib/theme';

export default function PaypalCheckoutPage() {
  const params = useLocalSearchParams<{ amount?: string; ref?: string; return?: string }>();
  const usd = parseAmount(params.amount);
  const ref = isRef(params.ref) ? params.ref : null;
  const [back, setBack] = useState<string | null>(null);
  const [error, setError] = useState('');
  const ready = Platform.OS === 'web' && isPaypalEnabled(paypalClientId());

  const goBackToApp = (link: string) => {
    window.location.href = link;
  };
  const paid = (orderId: string) => {
    const link = returnLink(params.return || '', orderId, ref || '');
    setBack(link);
    goBackToApp(link);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={styles.page}>
      <View style={styles.card}>
        <View style={styles.badge}>
          <Ionicons name="flask-outline" size={16} color={colors.accent} />
          <Text style={styles.badgeText}>TEST · PayPal sandbox</Text>
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Pay your Sable booking
        </Text>
        <Text style={styles.sub}>{TEST_NOTE} Log in with a PayPal sandbox buyer account, not your real one.</Text>

        {!ready ? (
          <Text style={styles.error}>
            PayPal isn't switched on for this preview yet. Go back to the Sable app and pick a demo card instead.
          </Text>
        ) : usd === null || !ref ? (
          <Text style={styles.error}>This payment link is incomplete. Go back to the Sable app and try again.</Text>
        ) : back ? (
          <View style={{ gap: 12, marginTop: 8 }}>
            <View style={styles.done}>
              <Ionicons name="checkmark-circle" size={22} color={colors.success} />
              <Text style={styles.doneText}>
                Test payment of {usdText(usd)} done. Your booking is finished in the app.
              </Text>
            </View>
            <Button title="Back to the Sable app" icon="arrow-back" onPress={() => goBackToApp(back)} />
          </View>
        ) : (
          <>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel}>PayPal test charge</Text>
              <Text style={styles.amount}>{usdText(usd)}</Text>
            </View>
            <Text style={styles.rate}>
              {rateText()}. Ref {ref}
            </Text>
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            <View style={{ marginTop: 14 }}>
              <PayPalButtons
                usd={usd}
                description="Sable booking (test)"
                paymentRef={ref}
                onPaid={paid}
                onCancel={() => setError('PayPal was closed before paying. Nothing was charged.')}
                onError={() => setError("PayPal couldn't finish the payment. Nothing was charged. Try again.")}
              />
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 40, alignItems: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: 20, width: '100%', maxWidth: 480, ...shadow },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: { color: colors.accent, fontWeight: '800', fontSize: 12, letterSpacing: 0.4 },
  title: { color: colors.text, fontSize: 22, fontFamily: fonts.serif, fontWeight: '800', marginTop: 12 },
  sub: { color: colors.textDim, fontSize: 14, lineHeight: 20, marginTop: 6 },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 18 },
  amountLabel: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  amount: { color: colors.text, fontSize: 24, fontWeight: '800' },
  rate: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  error: { color: colors.danger, marginTop: 14, lineHeight: 20 },
  done: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  doneText: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
});
