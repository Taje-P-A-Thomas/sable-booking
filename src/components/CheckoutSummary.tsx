import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { servicesOf } from '../lib/bookingModel';
import type { Business } from '../lib/data';
import { duration, longDate, timeLabel } from '../lib/slots';
import { colors, money, shadow } from '../lib/theme';
import { BizArt } from './ui';

/** The visit being booked: place, time, person and each service with its price. */
export function CheckoutSummary({
  b,
  serviceIds,
  start,
  minutes,
  price,
  staffName,
}: {
  b: Business;
  serviceIds: string[];
  start: Date;
  minutes: number;
  price: number;
  staffName?: string;
}) {
  return (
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
      <Row icon="person-outline" text={`With ${staffName || 'any available staff'}`} />
      <View style={styles.sep} />
      {servicesOf(b, serviceIds).map((s) => (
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
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: 16, ...shadow },
  biz: { color: colors.text, fontWeight: '800', fontSize: 16 },
  sub: { color: colors.textDim, fontSize: 13 },
  sep: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3 },
  lineText: { color: colors.textDim, fontSize: 15 },
  total: { color: colors.text, fontSize: 17, fontWeight: '800' },
});
