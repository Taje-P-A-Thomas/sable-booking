import { useMemo, type ComponentType } from 'react';
import { View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
import { placeMapHtml } from './placeMapHtml';

const WebView = RNWebView as unknown as ComponentType<Record<string, unknown>>;

/** Native: Leaflet in a WebView (works in Expo Go and the APK with no Google Maps key). */
export function PlaceMap({
  pos,
  label,
  color,
  height = 180,
}: {
  pos: [number, number];
  label: string;
  color: string;
  height?: number;
}) {
  const html = useMemo(() => placeMapHtml(pos, label, color), [pos[0], pos[1], label, color]);
  return (
    <View
      style={{ height, borderRadius: 16, overflow: 'hidden' }}
      accessible
      accessibilityLabel={`Map showing ${label}`}
    >
      <WebView
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://sable-booking.vercel.app/' }}
        javaScriptEnabled
        scrollEnabled={false}
        style={{ flex: 1 }}
      />
    </View>
  );
}
