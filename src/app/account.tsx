// Sign in, create an account, or try one of the shared demo accounts in one tap.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton } from '../components/ui';
import { ApiError, type Role } from '../lib/api';
import { goBack } from '../lib/nav';
import { useBooking } from '../lib/store';
import { colors, fonts } from '../lib/theme';

type Tab = 'signin' | 'signup';

export default function Account() {
  const insets = useSafeAreaInsets();
  const { mode, account, signIn, signUp, tryDemo, refresh } = useBooking();
  const [tab, setTab] = useState<Tab>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'' | 'form' | Role>('');
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);

  const done = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const run = async (kind: 'form' | Role, fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await fn();
      done();
    } catch (e) {
      setError(
        e instanceof ApiError ? { text: e.message, field: e.data.field } : { text: 'Something went wrong. Try again.' },
      );
    } finally {
      setBusy('');
    }
  };
  const submit = () => {
    if (!email.trim() || !password || (tab === 'signup' && !name.trim())) {
      setError({
        text: tab === 'signup' ? 'Fill in your name, email and password.' : 'Enter your email and password.',
      });
      return;
    }
    run('form', () => (tab === 'signup' ? signUp(name, email, password) : signIn(email, password)));
  };

  const field = (f: string) => [styles.input, error?.field === f && { borderColor: colors.danger }];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        <Text style={styles.headTitle}>Your account</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {mode === 'offline' ? (
          <View style={styles.offline}>
            <Ionicons name="cloud-offline-outline" size={22} color={colors.warning} />
            <Text style={styles.offlineText}>
              The booking server can't be reached, so accounts are off for now. You can still book: bookings are saved
              on this phone.
            </Text>
            <Button title="Try again" variant="ghost" icon="refresh" onPress={refresh} />
          </View>
        ) : account ? (
          <View style={styles.offline}>
            <Ionicons name="checkmark-circle" size={22} color={colors.success} />
            <Text style={styles.offlineText}>Signed in as {account.user.name}.</Text>
            <Button title="Done" onPress={done} />
          </View>
        ) : (
          <>
            <Text style={styles.lead}>
              Bookings live in your account, so they follow you to any phone and a time can never be booked twice.
            </Text>
            <Button
              title="Try the demo account"
              icon="flash-outline"
              variant="soft"
              onPress={() => run('customer', () => tryDemo('customer'))}
              loading={busy === 'customer'}
              style={{ marginTop: 18 }}
            />
            <Text style={styles.small}>A shared sample customer, Alex Morgan. It resets every few hours.</Text>

            <View style={styles.seg} accessibilityRole="tablist">
              {(['signin', 'signup'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => {
                    setTab(t);
                    setError(null);
                  }}
                  style={[styles.segBtn, tab === t && styles.segOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === t }}
                >
                  <Text style={[styles.segText, tab === t && { color: colors.text }]}>
                    {t === 'signin' ? 'Sign in' : 'Create account'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {tab === 'signup' ? (
              <TextInput
                accessibilityLabel="Your name"
                placeholder="Your name"
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={setName}
                autoComplete="name"
                style={field('name')}
              />
            ) : null}
            <TextInput
              accessibilityLabel="Email"
              placeholder="Email"
              placeholderTextColor={colors.textMuted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              style={field('email')}
            />
            <TextInput
              accessibilityLabel="Password"
              placeholder={tab === 'signup' ? 'Password (8 or more characters)' : 'Password'}
              placeholderTextColor={colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
              onSubmitEditing={submit}
              style={field('password')}
            />
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error.text}
              </Text>
            ) : null}
            <Button
              title={tab === 'signup' ? 'Create account' : 'Sign in'}
              onPress={submit}
              loading={busy === 'form'}
              style={{ marginTop: 14 }}
            />

            <View style={styles.owner}>
              <Ionicons name="storefront-outline" size={20} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.ownerTitle}>Run a salon or clinic?</Text>
                <Text style={styles.small}>See the venue view: today's bookings, check-ins and blocked time.</Text>
              </View>
            </View>
            <Button
              title="Try the venue owner demo"
              variant="ghost"
              icon="key-outline"
              onPress={() => run('owner', () => tryDemo('owner'))}
              loading={busy === 'owner'}
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  headTitle: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  lead: { color: colors.text, fontSize: 16, lineHeight: 23 },
  small: { color: colors.textDim, fontSize: 13, marginTop: 6, lineHeight: 18 },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface2,
    borderRadius: 14,
    padding: 4,
    marginTop: 26,
    marginBottom: 14,
  },
  segBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segOn: { backgroundColor: colors.surface },
  segText: { color: colors.textDim, fontWeight: '700' },
  input: {
    minHeight: 50,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
    marginBottom: 10,
  },
  error: { color: colors.danger, marginTop: 4, fontWeight: '600' },
  owner: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 30, marginBottom: 12 },
  ownerTitle: { color: colors.text, fontWeight: '800', fontSize: 15 },
  offline: { alignItems: 'center', gap: 12, padding: 20, backgroundColor: colors.surface, borderRadius: 18 },
  offlineText: { color: colors.text, textAlign: 'center', lineHeight: 21 },
});
