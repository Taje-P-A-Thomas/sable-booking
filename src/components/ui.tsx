import { VenueArt } from './VenueArt';
import { venuePhotos } from '../lib/venuePhotos';
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { Business } from '../lib/data';
import { colors } from '../lib/theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Ionicons name="star" size={size} color={colors.gold} />
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: size + 1 }}>{value.toFixed(1)}</Text>
    </View>
  );
}

export function Initials({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  const parts = name.replace('Dr. ', '').split(' ');
  const t = (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.36 }}>{t}</Text>
    </View>
  );
}

export function BizArt({
  b,
  height = 120,
  radius = 18,
  style,
}: {
  b: Business;
  height?: number;
  radius?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
}) {
  // Each venue shows a real photo of its kind of room; the drawn VenueArt stays as the fallback.
  const photo = venuePhotos[b.id];
  return (
    <View style={[{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: b.gradient[0] }, style]}>
      {photo ? (
        <Image
          source={photo}
          resizeMode="cover"
          // The explicit 100% matters on the web: a bundled image otherwise keeps its own 800px width
          // there, leaving the rest of a wide card or banner in plain brand colour.
          style={[StyleSheet.absoluteFill, styles.photoFill]}
          accessibilityLabel={`Photo of ${b.name}`}
        />
      ) : (
        <VenueArt b={b} />
      )}
    </View>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  loading,
  icon,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  /** primary: the one main action (plum). soft: a calm second choice. ghost: neutral. danger: destructive only. */
  variant?: 'primary' | 'soft' | 'ghost' | 'danger';
  style?: StyleProp<ViewStyle>;
}) {
  const bg = variant === 'primary' ? colors.accent : variant === 'soft' ? colors.accentSoft : 'transparent';
  const fg = variant === 'primary' ? '#fff' : variant === 'danger' ? colors.danger : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          borderColor:
            variant === 'primary' || variant === 'soft' ? bg : variant === 'danger' ? '#C2413A55' : colors.border,
        },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} accessibilityLabel="Working" />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={fg} />
      ) : null}
      <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ marginTop: 26 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text style={styles.section}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color = colors.text,
  bg = colors.surface,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  bg?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={6}
      style={[styles.iconBtn, { backgroundColor: bg }]}
    >
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  photoFill: { width: '100%', height: '100%' },
  blob: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.12)' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  btnText: { fontSize: 16, fontWeight: '800' },
  section: { color: colors.text, fontSize: 19, fontWeight: '800' },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
