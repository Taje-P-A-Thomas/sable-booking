import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LiveSlot } from '../lib/api';
import { timeLabel } from '../lib/slots';
import { colors } from '../lib/theme';

/** "Someone just took that time": the server's fresh free times for that day, one tap to switch. */
export function FreshSlots({
  message,
  slots,
  onPick,
}: {
  message: string;
  slots: LiveSlot[];
  onPick: (s: LiveSlot) => void;
}) {
  const shown = slots.slice(0, 9);
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Ionicons name="time-outline" size={18} color={colors.warning} />
        <Text style={styles.title}>{message}</Text>
      </View>
      {shown.length ? (
        <View style={styles.grid}>
          {shown.map((s) => (
            <Pressable
              key={s.start}
              onPress={() => onPick(s)}
              style={styles.slot}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${timeLabel(new Date(s.start))}`}
            >
              <Text style={styles.slotText}>{timeLabel(new Date(s.start))}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.none}>Nothing else is free that day. Go back to pick another day.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.warningSoft, borderRadius: 16, padding: 14, marginTop: 14, gap: 10 },
  head: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  title: { flex: 1, color: colors.warningText, fontWeight: '700', lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    minWidth: 88,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
  },
  slotText: { color: colors.text, fontWeight: '700' },
  none: { color: colors.warningText },
});
