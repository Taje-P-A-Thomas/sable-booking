import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountPrompt, ModeBadge } from '../../components/AccountPrompt';
import { BizCard } from '../../components/BizCard';
import { Button, Initials, Section } from '../../components/ui';
import { businesses } from '../../lib/data';
import { ensurePermission, LEADS, supported } from '../../lib/reminders';
import { isVisit, useBooking } from '../../lib/store';
import { colors, money, shadow, fonts } from '../../lib/theme';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, favorites, bookings, reset, mode, account, signOut } = useBooking();
  const done = bookings.filter(isVisit);
  const live = mode === 'live';
  const fullName = account ? account.user.name : `${settings.name} Morgan`;
  const spent = done.reduce((a, b) => a + b.total, 0);
  const favs = businesses.filter((b) => favorites.includes(b.id));

  const toggleLead = async (m: number) => {
    const on = settings.leads.includes(m);
    if (!on && supported) await ensurePermission();
    updateSettings({
      leads: on ? settings.leads.filter((x) => x !== m) : [...settings.leads, m].sort((a, b) => b - a),
    });
  };
  const askReset = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Reset the demo bookings and settings?')) reset();
      return;
    }
    Alert.alert('Reset demo?', 'Bookings and settings go back to the sample data.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => reset() },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 120 }}
    >
      {live && !account ? (
        <AccountPrompt
          title="Sign in to Sable"
          text="Keep your bookings in your account, on any phone. Venue owners can sign in to run their day."
        />
      ) : (
        <View style={styles.me}>
          <Initials name={fullName} color={colors.accent} size={60} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{fullName}</Text>
            <Text style={styles.sub}>
              {account
                ? `${account.user.email}${account.user.isDemo ? ' · shared demo' : ''}`
                : 'Sample profile on this phone · Kingston'}
            </Text>
          </View>
        </View>
      )}
      <ModeBadge />
      {account ? (
        <View style={{ gap: 10, marginTop: 6 }}>
          {account.user.role === 'owner' ? (
            <Button title="Open the venue view" icon="storefront-outline" onPress={() => router.push('/venue')} />
          ) : null}
          <Button title="Sign out" variant="ghost" icon="log-out-outline" onPress={signOut} />
        </View>
      ) : null}
      <View style={styles.stats}>
        <Stat value={String(done.length)} label="Visits" />
        <Stat value={spent >= 10000 ? `J$${(spent / 1000).toFixed(1)}k` : money(spent)} label="Spent" />
        <Stat value={String(favorites.length)} label="Saved" />
      </View>

      <Section title="Reminders">
        <View style={styles.group}>
          {LEADS.map((l, i) => (
            <View key={l.minutes}>
              {i ? <View style={styles.sep} /> : null}
              <View style={styles.row}>
                <Ionicons name="notifications-outline" size={20} color={colors.accent} />
                <Text style={styles.rowText}>{l.label}</Text>
                <Switch
                  accessibilityLabel={`Remind me ${l.label}`}
                  value={settings.leads.includes(l.minutes)}
                  onValueChange={() => toggleLead(l.minutes)}
                  trackColor={{ true: colors.accent, false: colors.border }}
                  thumbColor="#fff"
                  {...({ activeThumbColor: '#fff' } as object)}
                />
              </View>
            </View>
          ))}
          <View style={styles.sep} />
          <View style={styles.row}>
            <Ionicons name="calendar-outline" size={20} color={colors.accent} />
            <Text style={styles.rowText}>Add new bookings to my calendar</Text>
            <Switch
              accessibilityLabel="Add bookings to my calendar"
              value={settings.autoCalendar}
              onValueChange={(v) => updateSettings({ autoCalendar: v })}
              trackColor={{ true: colors.accent, false: colors.border }}
              thumbColor="#fff"
              {...({ activeThumbColor: '#fff' } as object)}
            />
          </View>
        </View>
        <Text style={styles.footnote}>
          {supported
            ? 'Reminders are local notifications on this phone, so they work offline.'
            : 'Reminders and calendar sync run in the phone app. The web preview downloads a calendar file instead.'}
        </Text>
      </Section>

      <Section title="Payment methods">
        <View style={styles.group}>
          {[
            { icon: 'card' as const, t: 'Visa •••• 4242', s: 'Demo card · default' },
            { icon: 'card-outline' as const, t: 'Mastercard •••• 5454', s: 'Demo card' },
          ].map((c, i) => (
            <View key={c.t}>
              {i ? <View style={styles.sep} /> : null}
              <View style={styles.row}>
                <Ionicons name={c.icon} size={20} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{c.t}</Text>
                  <Text style={styles.sub}>{c.s}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
        <Text style={styles.footnote}>
          Sable is a concept app. Designed and Developed by Tajé Pierre André Thomas. Checkout is simulated and never
          asks for real card details.
        </Text>
      </Section>

      {favs.length ? (
        <Section title="Saved places">
          <View style={{ gap: 14 }}>
            {favs.map((b, i) => (
              <BizCard index={i} key={b.id} b={b} />
            ))}
          </View>
        </Section>
      ) : null}

      {live ? null : (
        <Pressable onPress={askReset} style={styles.reset} accessibilityRole="button">
          <Ionicons name="refresh" size={18} color={colors.danger} />
          <Text style={{ color: colors.danger, fontWeight: '700' }}>Reset the bookings on this phone</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.sub}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { color: colors.text, fontSize: 24, fontFamily: fonts.serif, fontWeight: '800' },
  sub: { color: colors.textDim, fontSize: 13 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 18, padding: 14, ...shadow },
  statValue: { color: colors.text, fontSize: 20, fontFamily: fonts.serif, fontWeight: '800' },
  group: { backgroundColor: colors.surface, borderRadius: 18, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  rowText: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sep: { height: 1, backgroundColor: colors.border, marginLeft: 46 },
  footnote: { color: colors.textMuted, fontSize: 12, marginTop: 8, lineHeight: 17 },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 30,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C2413A40',
  },
});
