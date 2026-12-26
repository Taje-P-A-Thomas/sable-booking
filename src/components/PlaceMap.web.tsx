import { createElement, useMemo } from 'react';
import { View } from 'react-native';
import { placeMapHtml } from './placeMapHtml';

/** Web: the same Leaflet page in an iframe. */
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
    <View style={{ height, borderRadius: 16, overflow: 'hidden' }}>
      {createElement('iframe', {
        srcDoc: html,
        title: `Map showing ${label}`,
        style: { border: 0, width: '100%', height: '100%' },
      })}
    </View>
  );
}
