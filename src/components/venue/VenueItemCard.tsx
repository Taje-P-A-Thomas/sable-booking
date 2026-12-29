import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import type { VenueDay, VenueItem } from '../../lib/api';
import { duration, timeLabel } from '../../lib/slots';
import { colors, money, shadow } from '../../lib/theme';
import { Button, Initials } from '../ui';

export type VenueAction = { id: string; action: 'mark' | 'unblock'; status?: 'arrived' | 'no_show' | 'booked' };

/** Status chip colours: green done, amber waiting, plum booked, neutral for no-shows, cancellations and blocks. */
function chip(item: VenueItem, now: number) {
  if (item.kind === 'block') return { text: 'Blocked', fg: colors.textDim, bg: colors.surface2 };
  if (item.status === 'arrived') return { text: 'Arrived', fg: colors.success, bg: colors.successSoft };
  if (item.status === 'no_show') return { text: 'No-show', fg: colors.textDim, bg: colors.surface2 };
  if (item.status === 'cancelled') return { text: 'Cancelled', fg: colors.textDim, bg: colors.surface2 };
  if (new Date(item.start).getTime() <= now) return { text: 'Waiting', fg: colors.warningText, bg: colors.warningSoft };
  return { text: 'Booked', fg: colors.accent, bg: colors.accentSoft };
}

/** One booking or block in the venue's day, with the actions allowed right now. */
export function VenueItemCard({
  item,
  day,
  busy,
  onAction,
}: {
  item: VenueItem;
  day: VenueDay;
  busy: boolean;
  onAction: (a: VenueAction) => void;
}) {
  const now = Date.now();
  const start = new Date(item.start);
  const staff = day.venue.staff.find((s) => s.id === item.staffId);
  const services = item.serviceIds
    .map((id) => day.venue.services.find((s) => s.id === id)?.name)
    .filter(Boolean)
    .join(' + ');
  const c = chip(item, now);
  const startMs = start.getTime();
  const canArrive = item.kind !== 'block' && item.status === 'booked' && startMs - now <= 2 * 3600000;
  const canNoShow = item.kind !== 'block' && item.status === 'booked' && startMs <= now;
  const canUndo = item.kind !== 'block' && (item.status === 'arrived' || item.status === 'no_show');
  const title = item.kind === 'block' ? item.note || 'Time blocked' : item.customer;

  return (
    <View style={[styles.card, item.status === 'cancelled' && { opacity: 0.7 }]}>
      <View style={styles.top}>
        <View style={styles.time}>
          <Text style={styles.timeText}>{timeLabel(start)}</Text>
          <Text style={styles.len}>{duration(item.minutes)}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={[styles.name, item.status === 'cancelled' && { textDecorationLine: 'line-through' }]}
            numberOfLines={1}
          >
            {item.kind === 'block' ? <Ionicons name="lock-closed" size={14} color={colors.textDim} /> : null} {title}
          </Text>
          <Text style={styles.meta} numberOfLines={2}>
            {[services, staff ? `with ${staff.name}` : '', item.total ? money(item.total) : '']
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <View style={[styles.chip, { backgroundColor: c.bg }]}>
          <Text style={[styles.chipText, { color: c.fg }]}>{c.text}</Text>
        </View>
      </View>
      {staff ? (
        <View style={styles.staffRow}>
          <Initials name={staff.name} color={staff.color} size={22} />
          <Text style={styles.small}>
            {item.kind === 'sample' ? 'Sample customer' : item.kind === 'block' ? 'Not bookable' : `Ref ${item.ref}`}
            {item.paid ? ` · ${money(item.paid)} paid in the app` : ''}
          </Text>
        </View>
      ) : null}
      {canArrive || canNoShow || canUndo || item.kind === 'block' ? (
        <View style={styles.actions}>
          {canArrive ? (
            <Button
              title="Arrived"
              icon="checkmark"
              onPress={() => onAction({ id: item.id, action: 'mark', status: 'arrived' })}
              disabled={busy}
              style={styles.btn}
            />
          ) : null}
          {canNoShow ? (
            <Button
              title="No-show"
              variant="ghost"
              onPress={() => onAction({ id: item.id, action: 'mark', status: 'no_show' })}
              disabled={busy}
              style={styles.btn}
            />
          ) : null}
          {canUndo ? (
            <Button
              title="Undo"
              variant="ghost"
              icon="arrow-undo"
              onPress={() => onAction({ id: item.id, action: 'mark', status: 'booked' })}
              disabled={busy}
              style={styles.btn}
            />
          ) : null}
          {item.kind === 'block' ? (
            <Button
              title="Remove block"
              variant="ghost"
              icon="lock-open-outline"
              onPress={() => onAction({ id: item.id, action: 'unblock' })}
              disabled={busy}
              style={styles.btn}
            />
          ) : null}
        </View>
      ) : item.status === 'booked' ? (
        <Text style={[styles.small, { marginTop: 8 }]}>Check-in opens 2 hours before.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 14, ...shadow },
  top: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  time: { width: 62 },
  timeText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  len: { color: colors.textDim, fontSize: 12 },
  name: { color: colors.text, fontWeight: '800', fontSize: 15 },
  meta: { color: colors.textDim, fontSize: 13 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  chipText: { fontSize: 12, fontWeight: '800' },
  staffRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  small: { color: colors.textDim, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  btn: { paddingVertical: 11, paddingHorizontal: 14, minHeight: 44 },
});
