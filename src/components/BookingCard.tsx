import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { byId } from '../lib/data';
import { duration, relDay, timeLabel } from '../lib/slots';
import { isPast, servicesOf, type Booking } from '../lib/store';
import { colors, shadow } from '../lib/theme';
import { BizArt } from './ui';
import { FadeIn } from './Motion';

export function BookingCard({ b, highlight, index = 0 }: { b: Booking; highlight?: boolean; index?: number }) {
  const biz = byId(b.businessId);
  if (!biz) return null;
  const start = new Date(b.start);
  const staff = biz.staff.find((s) => s.id === b.staffId);
  const past = isPast(b);
  const cancelled = b.status === 'cancelled';
  const noShow = b.status === 'no_show';
  return (
    <FadeIn index={index}>
      <Pressable
        onPress={() => router.push(`/booking/${b.id}`)}
        style={[styles.card, highlight && { backgroundColor: colors.accent }]}
        accessibilityRole="button"
        accessibilityLabel={`${biz.name}, ${relDay(start)} at ${timeLabel(start)}${cancelled ? ', cancelled' : ''}`}
      >
        <BizArt b={biz} height={56} radius={16} iconSize={24} style={{ width: 56 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={[styles.when, highlight && { color: '#E9D5F5' }, (cancelled || noShow) && { color: colors.textDim }]}
          >
            {cancelled ? 'Cancelled · ' : noShow ? 'Missed · ' : b.status === 'arrived' || past ? 'Done · ' : ''}
            {relDay(start)}, {timeLabel(start)}
          </Text>
          <Text
            style={[
              styles.name,
              highlight && { color: '#fff' },
              cancelled && { textDecorationLine: 'line-through', color: colors.textDim },
            ]}
            numberOfLines={1}
          >
            {biz.name}
          </Text>
          <Text style={[styles.meta, highlight && { color: '#E9D5F5' }]} numberOfLines={1}>
            {servicesOf(biz, b.serviceIds)
              .map((s) => s.name)
              .join(' + ')}{' '}
            · {staff?.name} · {duration(b.minutes)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={highlight ? '#E9D5F5' : colors.textMuted} />
      </Pressable>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 12,
    ...shadow,
  },
  when: { color: colors.accent, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  name: { color: colors.text, fontSize: 16, fontWeight: '800' },
  meta: { color: colors.textDim, fontSize: 13 },
});
