import { Platform } from 'react-native';
export const colors = {
  bg: '#FAF6F1',
  surface: '#FFFFFF',
  surface2: '#F2ECE4',
  border: '#E8DFD4',
  text: '#1F1A24',
  textDim: '#6B6272',
  textMuted: '#6E6773',
  accent: '#5B2A6E',
  accentSoft: '#EFE4F3',
  gold: '#C9963B',
  success: '#297C4E',
  danger: '#C2413A',
  warning: '#B7791F',
};

export const shadow = {
  shadowColor: '#3B2347',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

// Jamaican dollars, with digits grouped the way the device's own region writes them.
export const money = (n: number) => 'J$' + Math.round(n).toLocaleString();

/** Editorial serif for headings; system serif on each platform. */
export const fonts = {
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' }) as string,
};
