import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../lib/api';
import { useBooking } from '../lib/store';
import { colors, shadow } from '../lib/theme';
import { Button } from './ui';

/** Where bookings are kept right now: green when synced to the account, amber when only on this phone. */
export function ModeBadge() {
  const { mode, account, refresh } = useBooking();
  const live = mode === 'live';
  const text = live
    ? account
      ? `Synced to ${account.user.isDemo ? 'the demo account' : 'your account'}`
      : 'Live: sign in to book'
    : 'Offline: saved on this phone';
  return (
    <Pressable
      onPress={live ? undefined : refresh}
      disabled={live}
      style={styles.badge}
      accessibilityRole={live ? 'text' : 'button'}
      accessibilityLabel={live ? text : `${text}. Tap to try the server again.`}
    >
      <View style={[styles.dot, { backgroundColor: live ? colors.success : colors.warning }]} />
      <Text style={[styles.badgeText, { color: live ? colors.success : colors.warningText }]}>{text}</Text>
      {live ? null : <Ionicons name="refresh" size={14} color={colors.warningText} />}
    </Pressable>
  );
}

/** Asks a signed-out visitor to sign in, with the one-tap demo account first. */
export function AccountPrompt({ title, text }: { title: string; text: string }) {
  const { tryDemo } = useBooking();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const demo = async () => {
    setBusy(true);
    setError('');
    try {
      await tryDemo('customer');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The demo did not open. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <Ionicons name="person-circle-outline" size={30} color={colors.accent} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      <Button
        title="Try the demo account"
        icon="flash-outline"
        onPress={demo}
        loading={busy}
        style={{ alignSelf: 'stretch' }}
      />
      <Button
        title="Sign in or create an account"
        variant="ghost"
        onPress={() => router.push('/account')}
        style={{ alignSelf: 'stretch' }}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: 20, gap: 10, alignItems: 'center', ...shadow },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  text: { color: colors.textDim, textAlign: 'center', lineHeight: 20, marginBottom: 6 },
  error: { color: colors.danger, textAlign: 'center' },
});
