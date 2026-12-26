import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Business } from '../lib/data';
import { nextFree, relDay, timeLabel } from '../lib/slots';
import { useBooking } from '../lib/store';
import { colors, shadow } from '../lib/theme';
import { BizArt, Stars } from './ui';
import { FadeIn } from './Motion';

export function BizCard({ b, wide, index = 0 }: { b: Business; wide?: boolean; index?: number }) {
  const { busyFor, favorites, toggleFavorite } = useBooking();
  const shortest = Math.min(...b.services.map((s) => s.minutes));
  const next = nextFree(b, shortest, busyFor(b.id));
  const fav = favorites.includes(b.id);
  return (
    <FadeIn index={index}>
      <Pressable
        onPress={() => router.push(`/business/${b.id}`)}
        style={({ pressed }) => [
          styles.card,
          wide ? { width: 260 } : null,
          pressed && { transform: [{ scale: 0.99 }] },
        ]}
      >
        <View>
          <BizArt b={b} height={wide ? 120 : 140} radius={16} />
          <Pressable
            onPress={() => toggleFavorite(b.id)}
            hitSlop={8}
            accessibilityLabel={fav ? `Remove ${b.name} from favourites` : `Save ${b.name}`}
            style={styles.fav}
          >
            <Ionicons name={fav ? 'heart' : 'heart-outline'} size={18} color={fav ? colors.danger : colors.text} />
          </Pressable>
          {next ? (
            <View style={styles.next}>
              <Ionicons name="flash" size={12} color={colors.accent} />
              <Text style={styles.nextText}>
                {relDay(next)} {timeLabel(next)}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ padding: 12, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={styles.name} numberOfLines={1}>
              {b.name}
            </Text>
            <Stars value={b.rating} />
          </View>
          <Text style={styles.meta} numberOfLines={1}>
            {b.tagline}
          </Text>
          <Text style={styles.meta}>
            {b.area} · {b.km} km ·{' '}
            <Text
              accessibilityLabel={['', 'Budget prices', 'Mid-range prices', 'Premium prices'][b.price]}
              style={{ color: colors.text, fontWeight: '700' }}
            >
              {'$'.repeat(b.price)}
            </Text>
          </Text>
        </View>
      </Pressable>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 6, ...shadow },
  fav: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
  },
  nextText: { color: colors.accent, fontWeight: '800', fontSize: 12 },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '800' },
  meta: { color: colors.textDim, fontSize: 13 },
});
