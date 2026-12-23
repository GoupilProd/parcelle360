import { Pressable, View } from 'react-native';
import { Text } from './Texte';
import { useTheme } from '../ThemeProvider';
import type { ThemePreference } from '../theme';
import { IconMoon, IconSun } from './icons';
import { Card, Segment, useUI } from './ui';

export function ThemeToggle() {
  const { mode, setPreference, colors } = useTheme();
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={mode === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre'}
      onPress={() => setPreference(mode === 'dark' ? 'light' : 'dark')}
      style={{width:44,height:44,borderRadius: 8,alignItems:'center',justifyContent:'center'}}>
      {mode === 'dark' ? <IconSun/> : <IconMoon/>}
    </Pressable>
  );
}

const OPTIONS: {id: ThemePreference; label: string}[] = [
  {id:'system',label:'Auto'}, {id:'light',label:'Clair'}, {id:'dark',label:'Sombre'},
];
export function AppearanceControl() {
  const { preference, setPreference } = useTheme();
  const ui = useUI();
  return <Card>
    <Text style={ui.h2}>Apparence</Text>
    <Text style={ui.sub}>Plan de jour ou plan de nuit. Le mode Auto suit votre appareil.</Text>
    <Segment options={OPTIONS.map((o) => [o.id, o.label])} value={preference} onChange={(v) => setPreference(v as ThemePreference)} />
  </Card>;
}
