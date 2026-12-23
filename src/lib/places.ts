/** Approximate map positions for each area in Kingston, so every place shows on the map. */
const areaCenters: Record<string, [number, number]> = {
  'New Kingston': [18.0094, -76.7867],
  'Half Way Tree': [18.0128, -76.7986],
  Liguanea: [18.0233, -76.7728],
  Barbican: [18.0330, -76.7731],
  'Constant Spring': [18.0475, -76.7944],
};

export function placePosition(area: string, id: string): [number, number] {
  const c = areaCenters[area] || [18.0179, -76.8099];
  // small, stable offset per place so two places in one area don't sit on the same spot
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [c[0] + ((h % 100) - 50) / 20000, c[1] + (((h >> 8) % 100) - 50) / 20000];
}

export function directionsUrl(name: string, address: string, pos: [number, number]) {
  const q = encodeURIComponent(`${name}, ${address}, Kingston, Jamaica`);
  void pos;
  return `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}
