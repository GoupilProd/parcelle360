import { useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Text } from '../components/Texte';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import type { Parcel } from '../api/cadastre';
import { fetchRelief } from '../api/relief';
import { planRelief, type Relief } from '../geo/relief';
import { ParcelShape } from '../components/ParcelShape';
import { Button, Card, Kpi, Loading, Note, Row, Source, useUI } from '../components/ui';
import { chiffres, police } from '../theme';
import { useTheme } from '../ThemeProvider';

const fmt = (v: number, precision = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: precision });
const metres = (v: number | null) => v == null ? 'Non déterminé' : `${fmt(v)} m`;
type State = { status: 'loading' } | { status: 'error' } | { status: 'ok'; relief: Relief };

/** Point placé un peu après `vers`, pour écrire la lettre hors du terrain. */
const auDela = (de: [number, number], vers: [number, number]): [number, number] => [vers[0] + (vers[0] - de[0]) * 0.09, vers[1] + (vers[1] - de[1]) * 0.09];

export function ReliefTab({ parcel }: { parcel: Parcel }) {
  const { colors } = useTheme();
  const ui = useUI();
  const size = useWindowDimensions();
  const plan = useMemo(() => planRelief(parcel.geometry), [parcel.geometry]);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    if (!plan) return;
    let active = true;
    const controller = new AbortController();
    fetchRelief(plan, controller.signal).then(
      relief => { if (active) setState({ status: 'ok', relief }); },
      () => { if (active) setState({ status: 'error' }); },
    );
    return () => { active = false; controller.abort(); };
  }, [plan, attempt]);

  if (!plan) return <Note>La forme de ce terrain ne permet pas de réaliser une analyse fiable du relief.</Note>;
  const relief = state.status === 'ok' ? state.relief : null;
  const line = plan.profile ? plan.profile.indices.map(i => plan.points[i]) : [];
  const chartWidth = Math.max(140, Math.min(520, size.width - 68));

  return (
    <>
      {state.status === 'loading' && <Card><Loading label="Lecture du relief auprès de l’IGN…" /></Card>}
      {state.status === 'error' && (
        <Card>
          <Text style={ui.h2}>Relief momentanément indisponible</Text>
          <Text style={ui.sub}>Les dimensions cadastrales restent consultables. Réessayez lorsque la connexion sera disponible.</Text>
          <Button title="Réessayer" variant="secondary" onPress={() => {setState({status:'loading'}); setAttempt(n => n + 1);}} />
        </Card>
      )}
      {relief && (
        <Card style={{ backgroundColor: colors.hero, borderWidth: 0 }}>
          <Text style={{ color: colors.onHero, fontSize: 17, fontWeight: '700' }}>Dénivelé observé</Text>
          <Text style={{ fontFamily: chiffres, color: colors.onHero, fontSize: relief.denivele == null ? 36 : 60, lineHeight: relief.denivele == null ? 42 : 66, fontWeight: '800' }}>
            {metres(relief.denivele)}
          </Text>
          {relief.denivele != null ? (
            <Text style={{ color: colors.heroMuted, fontSize: 16, lineHeight: 22 }}>
              Entre {metres(relief.altitudeMin)} et {metres(relief.altitudeMax)} d’altitude parmi les points mesurés.
            </Text>
          ) : (
            <Text style={{ color: colors.heroMuted, fontSize: 16, lineHeight: 22 }}>
              Trop peu de points valides pour estimer le dénivelé de ce terrain.
            </Text>
          )}
          <Text style={{ color: colors.heroMuted, fontSize: 15 }}>{relief.validPoints} points valides sur {plan.points.length} interrogés</Text>
        </Card>
      )}
      {relief?.partial && (
        <Note>
          Les données sont partielles. Les zones non mesurées ne sont pas assimilées à un terrain plat et peuvent présenter un relief différent.
        </Note>
      )}
      <Card>
        <Text style={ui.h2}>Dimensions du terrain</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Kpi label="Ouest – est" value={metres(plan.eastWestM)} />
          <Kpi label="Nord – sud" value={metres(plan.northSouthM)} />
        </View>
        <Row k="Périmètre approximatif" v={metres(plan.perimeterM)} />
        <Source>Distances calculées sur le plan cadastral ; elles ne constituent pas un bornage.</Source>
      </Card>
      {line.length >= 2 && (
        <Card>
          <Text style={ui.h2}>Coupe du terrain</Text>
          <Text style={ui.sub}>De A à B, sur {metres(plan.profile!.lengthM)} à l’intérieur de la parcelle.</Text>
          <View style={{ alignItems: 'center' }}>
            <ParcelShape parcel={parcel.geometry} width={chartWidth} height={180}
              lines={[line]} padding={22}
              labels={[{ at: auDela(line[line.length - 1], line[0]), text: 'A', bold: true }, { at: auDela(line[0], line[line.length - 1]), text: 'B', bold: true }]}
              background={colors.surfaceAlt}
            />
          </View>
          {relief && <ProfileChart relief={relief} />}
          {relief?.penteMoyennePct != null && (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Kpi label="Pente moyenne sur la coupe" value={`${fmt(relief.penteMoyennePct)} %`} />
              </View>
              <Text style={ui.sub}>Cela correspond à environ {fmt(relief.penteMoyennePct / 10)} m de variation verticale pour 10 m de distance parcourue sur cette coupe.</Text>
            </>
          )}
          {relief && relief.penteMoyennePct == null && (
            <Note>La pente ne peut pas être estimée de manière fiable sur cette coupe : distance trop courte ou altitudes manquantes.</Note>
          )}
        </Card>
      )}
      {line.length < 2 && <Note>Cette parcelle est trop petite ou complexe pour tracer une coupe exploitable.</Note>}
      <Source>Altitude : IGN — RGE ALTI®, via la Géoplateforme. Les points sont échantillonnés : ils ne représentent pas chaque mètre du terrain. Les résultats constituent des indications, pas un relevé topographique ni une étude de sol.</Source>
    </>
  );
}

function ProfileChart({ relief }: { relief: Relief }) {
  const { colors } = useTheme();
  const ui = useUI();
  const valid = relief.profile.filter(p => p.altitude != null);
  if (!valid.length) return <Note>Aucune altitude disponible sur cette coupe.</Note>;
  const values = valid.map(p => p.altitude!);
  const min = Math.min(...values), max = Math.max(...values);
  const spread = Math.max(max - min, 1);
  const bottomValue = min - spread * 0.15;
  const topValue = max + spread * 0.15;
  const innerSpan = topValue - bottomValue;
  const length = relief.plan.profile?.lengthM ?? 1;
  const px = (d: number) => 55 + d / length * 244;
  const py = (z: number) => 130 - (z - bottomValue) / innerSpan * 103;
  return (
    <View style={{ gap: 8 }}>
      <Svg width="100%" height={166} viewBox="0 0 320 166" accessibilityLabel="Graphique du profil altimétrique de A à B">
        {[topValue, (topValue + bottomValue) / 2, bottomValue].map((level, i) => (
          <Line key={i} x1={55} x2={299} y1={py(level)} y2={py(level)} stroke={colors.borderStrong} strokeWidth={1} strokeDasharray="3 4" />
        ))}
        <SvgText x={49} y={31} textAnchor="end" fill={colors.textMuted} fontSize={13} fontFamily={police}>{fmt(topValue)} m</SvgText>
        <SvgText x={49} y={134} textAnchor="end" fill={colors.textMuted} fontSize={13} fontFamily={police}>{fmt(bottomValue)} m</SvgText>
        <Line x1={55} y1={130} x2={299} y2={130} stroke={colors.borderStrong} />
        {relief.profile.slice(1).map((p, i) => {
          const previous = relief.profile[i];
          if (p.altitude == null || previous.altitude == null) return null;
          return <Line key={i} x1={px(previous.distanceM)} y1={py(previous.altitude)} x2={px(p.distanceM)} y2={py(p.altitude)}
            stroke={colors.primary} strokeWidth={2.5} strokeLinecap="round" />;
        })}
        {valid.map((p, i) => <Circle key={i} cx={px(p.distanceM)} cy={py(p.altitude!)} r={2.8} fill={colors.primary} />)}
        <SvgText x={55} y={148} textAnchor="start" fill={colors.text} fontSize={13} fontFamily={police}>A · 0 m</SvgText>
        <SvgText x={299} y={148} textAnchor="end" fill={colors.text} fontSize={13} fontFamily={police}>{fmt(length)} m · B</SvgText>
      </Svg>
      <Text style={ui.sub}>Altitude sur la coupe : {metres(min)} à {metres(max)}. Échelle verticale amplifiée.</Text>
      {valid.length !== relief.profile.length && <Text style={ui.sub}>Les interruptions du tracé correspondent aux données manquantes.</Text>}
    </View>
  );
}
