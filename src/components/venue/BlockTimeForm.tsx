import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { VenueDay } from '../../lib/api';
import { venueDayStart } from '../../lib/rules';
import { timeLabel } from '../../lib/slots';
import { colors } from '../../lib/theme';
import { Button } from '../ui';

const LENGTHS = [30, 60, 90, 120];

export type BlockInput = { staffId: string; startMin: number; minutes: number; note: string };

/** Takes a stretch of one person's day off the booking grid (a break, training, a walk-in). */
export function BlockTimeForm({
  day,
  busy,
  onSubmit,
}: {
  day: VenueDay;
  busy: boolean;
  onSubmit: (b: BlockInput) => void;
}) {
  const [staffId, setStaffId] = useState(day.venue.staff[0]?.id ?? '');
  const [minutes, setMinutes] = useState(60);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const base = venueDayStart(day.day);
  const starts = useMemo(() => {
    if (!day.hours) return [];
    const now = Date.now();
    const out: number[] = [];
    for (let t = day.hours.open; t + minutes <= day.hours.close; t += 30) {
      if (base + t * 60000 > now) out.push(t);
    }
    return out;
  }, [day.hours, minutes, base]);

  if (!day.hours) return <Text style={styles.muted}>The venue is closed this day.</Text>;
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.label}>Who</Text>
      <View style={styles.row}>
        {day.venue.staff.map((s) => (
          <Chip
            key={s.id}
            on={staffId === s.id}
            text={s.name.replace('Dr. ', 'Dr ')}
            onPress={() => setStaffId(s.id)}
          />
        ))}
      </View>
      <Text style={styles.label}>How long</Text>
      <View style={styles.row}>
        {LENGTHS.map((m) => (
          <Chip key={m} on={minutes === m} text={m < 60 ? `${m} min` : `${m / 60} h`} onPress={() => setMinutes(m)} />
        ))}
      </View>
      <Text style={styles.label}>From</Text>
      {starts.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {starts.map((t) => (
            <Chip
              key={t}
              on={startMin === t}
              text={timeLabel(new Date(base + t * 60000))}
              onPress={() => setStartMin(t)}
            />
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.muted}>No time left to block this day.</Text>
      )}
      <TextInput
        accessibilityLabel="Reason (optional)"
        placeholder="Reason (optional), e.g. Training"
        placeholderTextColor={colors.textMuted}
        value={note}
        onChangeText={setNote}
        maxLength={80}
        style={styles.input}
      />
      <Button
        title="Block this time"
        icon="lock-closed-outline"
        onPress={() => startMin !== null && onSubmit({ staffId, startMin, minutes, note })}
        disabled={startMin === null || !staffId}
        loading={busy}
      />
    </View>
  );
}

function Chip({ on, text, onPress }: { on: boolean; text: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[styles.chipText, on && { color: '#fff' }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textDim, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: '700' },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    color: colors.text,
    fontSize: 15,
  },
  muted: { color: colors.textDim },
});
