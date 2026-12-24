// Pièces communes à la recherche par annonce : jauge de critères, grand champ de surface, partie repliable.
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import type { Critere } from '../geo/concordance';
import { repartition } from '../geo/pistes';
import { chiffres } from '../theme';
import { useTheme } from '../ThemeProvider';
import { Text, TextInput } from './Texte';
import { useUI } from './ui';

// Plein = correspond, vide = diffère, pointillés = donnée absente. La forme suffit, sans la couleur.
export function Jauge({ criteres, size = 13 }: { criteres: Critere[]; size?: number }) {
  const { colors: c } = useTheme();
  const { ok, differents, inconnus } = repartition(criteres);
  const etats = [...Array(ok).fill('ok'), ...Array(differents).fill('non'), ...Array(inconnus).fill('inconnu')] as string[];
  const pas = size + 5;
  if (!etats.length) return null;
  return (
    <Svg width={etats.length * pas} height={size + 2} accessible={false}>
      {etats.map((etat, i) => (
        <Rect key={i} x={1 + i * pas} y={1} width={size} height={size} strokeWidth={1.8} stroke={c.primary}
          fill={etat === 'ok' ? c.primary : 'none'} strokeDasharray={etat === 'inconnu' ? '2.5 2.5' : undefined} />
      ))}
    </Svg>
  );
}

export function GrandChamp({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const { colors: c } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 3, borderBottomColor: c.borderStrong }}>
        <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" accessibilityLabel={label + ' en mètres carrés'}
          placeholder={placeholder} placeholderTextColor={c.textMuted}
          style={{ flex: 1, minWidth: 0, minHeight: 64, padding: 0, fontFamily: chiffres, fontWeight: '800', fontSize: value ? 50 : 26, color: c.text }} />
        <Text style={{ fontSize: 22, fontWeight: '700', color: c.text }}>m²</Text>
      </View>
    </View>
  );
}

// Règle graduée de l'écart accepté : la surface annoncée au centre, 10 % de chaque côté au plus.
export function Regle({ ecart }: { ecart: number }) {
  const { colors: c } = useTheme();
  const [w, setW] = useState(0);
  const demi = Math.min(1, ecart / 0.1) * (w / 2 - 14);
  return (
    <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={{ height: 42 }} accessible={false}>
      {w > 0 && (
        <Svg width={w} height={42}>
          <Rect x={w / 2 - demi} y={12} width={demi * 2} height={16} fill={c.surface} stroke={c.borderStrong} strokeWidth={2} />
          <Line x1={0} x2={w} y1={28} y2={28} stroke={c.borderStrong} strokeWidth={2} />
          {[-1, -0.5, 0.5, 1].map((k) => (
            <Line key={k} x1={w / 2 + k * (w / 2 - 14)} x2={w / 2 + k * (w / 2 - 14)} y1={28} y2={36} stroke={c.borderStrong} strokeWidth={2} />
          ))}
          <Line x1={w / 2} x2={w / 2} y1={4} y2={38} stroke={c.borderStrong} strokeWidth={4} />
        </Svg>
      )}
    </View>
  );
}

export function Pli({ titre, children, ouvert = false }: { titre: string; children: ReactNode; ouvert?: boolean }) {
  const { colors: c } = useTheme();
  const ui = useUI();
  const [open, setOpen] = useState(ouvert);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: c.border }}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={[ui.h2, { flex: 1, fontSize: 18 }]}>{titre}</Text>
        <Svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke={c.primary} strokeWidth={2.4} strokeLinecap="round">
          <Path d={open ? 'M4 13l6-6 6 6' : 'M4 7l6 6 6-6'} />
        </Svg>
      </Pressable>
      {open && <View style={{ gap: 12, paddingBottom: 16 }}>{children}</View>}
    </View>
  );
}

// Une seule rédaction de la règle, reprise dans l'onglet Annonce et dans « Plus ».
export function RegleUsage() {
  const ui = useUI();
  return (
    <View style={{ gap: 8 }}>
      <Text style={ui.sub}>Respectez les conditions du site où l’annonce est publiée. L’appli lit une annonce à la fois, quand vous le demandez, et n’en garde que les chiffres utiles et la ville.</Text>
      <Text style={ui.sub}>Le résultat est une piste, pas une adresse certaine. Ne vous en servez pas pour démarcher ou déranger les occupants : pour visiter, passez par le vendeur ou l’agence.</Text>
    </View>
  );
}

// Plan de principe affiché avant la recherche : le terrain est encore inconnu.
export function PlanInconnu({ width }: { width: number }) {
  const { colors: c } = useTheme();
  const height = Math.round(width * 0.5);
  return (
    <Svg width={width} height={height} viewBox="0 0 390 195" accessible={false}>
      <Rect width={390} height={195} fill={c.surface} />
      <Path fill={c.parcelFill} stroke={c.primary} strokeWidth={1}
        d="M-20 -8L52 -22L69 66L-3 80zM52 -22L118 -35L135 53L69 66zM118 -35L188 -48L205 40L135 53zM188 -48L262 -63L279 25L205 40zM262 -63L318 -74L335 14L279 25zM-20 109L48 96L70 208L2 221zM48 96L112 83L134 195L70 208zM112 83L166 73L188 185L134 195zM240 59L302 47L324 159L262 171zM302 47L342 39L364 151L324 159zM356 -80L420 -92L434 -22L370 -10zM370 -10L434 -22L448 48L384 60zM384 60L448 48L462 118L398 130zM398 130L462 118L476 188L412 200z" />
      <Path fill={c.built} stroke={c.builtLine} strokeWidth={1}
        d="M14 28L46 22L53 57L21 63zM80 14L114 7L121 42L87 49zM146 2L176 -4L183 31L153 37zM222 -14L254 -20L261 15L229 21zM-6 116L30 109L37 143L1 150zM62 104L94 98L101 132L69 138zM120 92L154 85L161 119L127 126zM246 68L280 61L287 95L253 102zM312 55L338 50L345 84L319 89zM384 0L416 -6L423 28L391 34zM396 72L428 66L435 100L403 106z" />
      <Path d="M166 73L240 59L262 171L188 185z" fill={c.surface} stroke={c.primary} strokeWidth={3} strokeDasharray="8 6" />
      <Path d="M206 104c-19 -18 -26 -30 -26 -42a26 26 0 0 1 52 0c0 12 -7 24 -26 42z" fill={c.pin} stroke={c.surface} strokeWidth={2.5} />
      <Path d="M197 57a9 9 0 1 1 13 8c-3 1.500 -4 3 -4 6M206 77v1" fill="none" stroke={c.onPin} strokeWidth={4} strokeLinecap="round" />
    </Svg>
  );
}
