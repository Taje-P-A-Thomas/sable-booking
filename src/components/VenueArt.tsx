import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Business } from '../lib/data';

/**
 * Original flat illustration of each venue's room, drawn in code (no stock photos,
 * nothing downloaded), tinted with the venue's own colours. Light: a few hundred bytes each.
 */
export function VenueArt({ b }: { b: Business }) {
  const [c1, c2] = b.gradient;
  const id = `g-${b.id}`;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 320 160"
      preserveAspectRatio="xMidYMid slice"
      accessibilityLabel={`Illustration of ${b.name}`}
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c1} />
          <Stop offset="1" stopColor={c2} />
        </LinearGradient>
      </Defs>
      <Rect width="320" height="160" fill={`url(#${id})`} />
      {/* back wall panel, window light and floor */}
      <Rect x="0" y="118" width="320" height="42" fill="#000" opacity={0.18} />
      <Path d="M210 0 L320 0 L320 118 L250 118 Z" fill="#fff" opacity={0.08} />
      <Rect x="18" y="18" width="70" height="60" rx="6" fill="#fff" opacity={0.14} />
      <Line x1="53" y1="18" x2="53" y2="78" stroke="#fff" strokeOpacity={0.25} strokeWidth={2} />
      <Line x1="18" y1="48" x2="88" y2="48" stroke="#fff" strokeOpacity={0.25} strokeWidth={2} />
      {/* plant */}
      <Rect x="276" y="96" width="22" height="22" rx="3" fill="#fff" opacity={0.85} />
      <Path
        d="M287 96 C 280 80, 270 76, 268 66 C 280 70, 286 80, 287 96 Z M287 96 C 292 78, 300 72, 306 64 C 306 78, 296 88, 287 96 Z M287 96 C 286 82, 288 70, 287 58 C 292 70, 292 84, 287 96 Z"
        fill="#14532D"
        opacity={0.75}
      />
      <G>{scene(b.category)}</G>
    </Svg>
  );
}

const W = '#FFFFFF';
const INK = '#1F1630';

function scene(cat: Business['category']) {
  switch (cat) {
    case 'hair':
      return (
        <G>
          <Rect x="120" y="22" width="56" height="74" rx="28" fill={W} opacity={0.9} />
          <Rect x="126" y="28" width="44" height="62" rx="22" fill="#CFE8F5" opacity={0.9} />
          {/* hood dryer */}
          <Path d="M200 52 a26 22 0 0 1 52 0 v6 h-52 Z" fill={W} opacity={0.92} />
          <Rect x="223" y="58" width="6" height="40" fill={W} opacity={0.8} />
          {/* chair */}
          <Rect x="132" y="96" width="34" height="10" rx="4" fill={INK} opacity={0.8} />
          <Rect x="136" y="72" width="26" height="26" rx="8" fill={INK} opacity={0.7} />
          <Rect x="146" y="106" width="6" height="12" fill={INK} opacity={0.8} />
          <Ellipse cx="149" cy="119" rx="16" ry="3" fill={INK} opacity={0.6} />
        </G>
      );
    case 'barber':
      return (
        <G>
          {/* barber pole */}
          <Rect x="110" y="24" width="18" height="70" rx="9" fill={W} />
          <Path
            d="M110 34 L128 46 L128 54 L110 42 Z M110 54 L128 66 L128 74 L110 62 Z M110 74 L128 86 L128 92 L110 82 Z"
            fill="#DC2626"
          />
          <Path d="M110 44 L128 56 L128 60 L110 48 Z M110 64 L128 76 L128 80 L110 68 Z" fill="#2563EB" />
          {/* chair */}
          <Rect x="168" y="62" width="40" height="34" rx="10" fill="#7F1D1D" />
          <Rect x="160" y="92" width="56" height="10" rx="5" fill="#991B1B" />
          <Rect x="185" y="102" width="6" height="14" fill={W} opacity={0.85} />
          <Ellipse cx="188" cy="118" rx="18" ry="3" fill={W} opacity={0.7} />
          {/* clippers */}
          <Rect x="232" y="70" width="12" height="30" rx="5" fill={W} opacity={0.9} transform="rotate(18 238 85)" />
        </G>
      );
    case 'nails':
      return (
        <G>
          <Rect x="110" y="92" width="150" height="8" rx="3" fill={W} opacity={0.92} />
          <Rect x="122" y="100" width="6" height="18" fill={W} opacity={0.8} />
          <Rect x="242" y="100" width="6" height="18" fill={W} opacity={0.8} />
          {/* polish bottles */}
          {['#BE185D', '#F59E0B', '#7C3AED', '#DC2626', '#0EA5E9'].map((c, i) => (
            <G key={c}>
              <Rect x={126 + i * 22} y={74} width={14} height={18} rx={4} fill={c} />
              <Rect x={130 + i * 22} y={64} width={6} height={10} rx={2} fill={INK} opacity={0.85} />
            </G>
          ))}
          {/* hand-rest cushion and lamp */}
          <Rect x="236" y="82" width="22" height="10" rx="5" fill={W} />
          <Path d="M210 30 L234 30 L226 44 L218 44 Z" fill={W} opacity={0.9} />
          <Line x1="222" y1="44" x2="222" y2="92" stroke={W} strokeWidth={3} opacity={0.8} />
        </G>
      );
    case 'spa':
      return (
        <G>
          {/* stacked stones */}
          <Ellipse cx="170" cy="110" rx="40" ry="10" fill="#1F2937" opacity={0.55} />
          <Ellipse cx="170" cy="98" rx="34" ry="11" fill="#E5E7EB" />
          <Ellipse cx="170" cy="80" rx="26" ry="9" fill="#D1D5DB" />
          <Ellipse cx="170" cy="65" rx="18" ry="7" fill="#F3F4F6" />
          {/* leaf */}
          <Path d="M184 56 C 200 34, 226 32, 240 38 C 228 54, 206 62, 184 56 Z" fill="#15803D" opacity={0.8} />
          {/* candles */}
          <Rect x="236" y="88" width="16" height="22" rx="3" fill={W} />
          <Path d="M244 78 C 240 84, 241 88, 244 88 C 247 88, 248 84, 244 78 Z" fill="#F59E0B" />
          <Rect x="114" y="94" width="14" height="16" rx="3" fill={W} opacity={0.9} />
          <Path d="M121 86 C 118 90, 119 94, 121 94 C 123 94, 124 90, 121 86 Z" fill="#F59E0B" />
        </G>
      );
    case 'brows':
      return (
        <G>
          {/* round mirror with a brow arch */}
          <Circle cx="170" cy="62" r="38" fill={W} opacity={0.92} />
          <Circle cx="170" cy="62" r="31" fill="#FDE68A" opacity={0.6} />
          <Path d="M146 58 C 158 44, 182 44, 194 56" stroke={INK} strokeWidth={6} strokeLinecap="round" fill="none" />
          <Ellipse cx="170" cy="70" rx="10" ry="5" fill={INK} opacity={0.7} />
          <Rect x="166" y="100" width="8" height="16" fill={W} opacity={0.85} />
          <Ellipse cx="170" cy="118" rx="20" ry="3" fill={W} opacity={0.7} />
          {/* spoolie and tweezers */}
          <Rect x="226" y="58" width="6" height="44" rx="3" fill={W} transform="rotate(-14 229 80)" />
          <Path d="M246 56 L252 102 M256 56 L254 102" stroke={W} strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case 'clinic':
      return (
        <G>
          {/* treatment bench */}
          <Rect x="104" y="84" width="130" height="14" rx="6" fill={W} />
          <Rect x="104" y="76" width="34" height="10" rx="5" fill={W} opacity={0.9} />
          <Rect x="116" y="98" width="6" height="20" fill={INK} opacity={0.7} />
          <Rect x="216" y="98" width="6" height="20" fill={INK} opacity={0.7} />
          {/* exercise ball and band */}
          <Circle cx="258" cy="98" r="20" fill="#F97316" />
          <Path d="M240 92 C 252 86, 266 86, 276 94" stroke={W} strokeWidth={2} fill="none" opacity={0.7} />
          {/* spine chart */}
          <Rect x="150" y="18" width="40" height="50" rx="4" fill={W} opacity={0.9} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Rect key={i} x={164} y={24 + i * 7} width={12} height={5} rx={2} fill="#1D4E89" opacity={0.8} />
          ))}
        </G>
      );
    case 'dental':
    default:
      return (
        <G>
          {/* overhead lamp */}
          <Line x1="200" y1="0" x2="200" y2="26" stroke={W} strokeWidth={4} opacity={0.8} />
          <Ellipse cx="200" cy="32" rx="22" ry="9" fill={W} />
          <Ellipse cx="200" cy="34" rx="14" ry="5" fill="#FEF9C3" />
          {/* reclining chair */}
          <Path d="M120 70 L150 94 L232 94 L232 104 L146 104 L112 76 Z" fill={W} />
          <Rect x="180" y="104" width="10" height="12" fill={W} opacity={0.85} />
          <Ellipse cx="185" cy="118" rx="26" ry="3" fill={W} opacity={0.7} />
          {/* tooth sign */}
          <Path
            d="M250 52 C 250 40, 264 38, 268 44 C 272 38, 286 40, 286 52 C 286 64, 280 82, 276 82 C 272 82, 272 68, 268 68 C 264 68, 264 82, 260 82 C 256 82, 250 64, 250 52 Z"
            fill={W}
          />
        </G>
      );
  }
}
