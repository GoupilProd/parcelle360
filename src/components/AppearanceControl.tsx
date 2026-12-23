import { Pressable, View } from 'react-native';
import { Text } from './Texte';
import { useTheme } from '../ThemeProvider';
import type { ThemePreference } from '../theme';
import { IconMoon, IconSun } from './icons';
import { Card, useUI } from './ui';

export function ThemeToggle() {
  const { mode, setPreference, colors } = useTheme();
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={mode === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre'}
      onPress={() => setPreference(mode === 'dark' ? 'light' : 'dark')}
      style={{width:44,height:44,borderRadius: 8,backgroundColor:colors.surfaceAlt,alignItems:'center',justifyContent:'center'}}>
      {mode === 'dark' ? <IconSun/> : <IconMoon/>}
    </Pressable>
  );
}

const OPTIONS: {id: ThemePreference; label: string}[] = [
  {id:'system',label:'Auto'}, {id:'light',label:'Clair'}, {id:'dark',label:'Sombre'},
];
export function AppearanceControl() {
  const { preference, setPreference, colors } = useTheme();
  const ui = useUI();
  return <Card>
    <Text style={ui.h2}>Apparence</Text>
    <Text style={ui.sub}>Plan de jour ou plan de nuit. Le mode Auto suit votre appareil.</Text>
    <View style={{flexDirection:'row',gap:4,padding:4,backgroundColor:colors.surfaceAlt,borderRadius: 8}}>
      {OPTIONS.map(option => {
        const selected = preference === option.id;
        return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{selected}}
          onPress={() => setPreference(option.id)}
          style={{flex:1,minHeight:44,borderRadius: 8,alignItems:'center',justifyContent:'center',backgroundColor:selected?colors.primary:colors.surfaceAlt}}>
          <Text style={{fontWeight:'700',fontSize:14,color:selected?colors.onPrimary:colors.text}}>{option.label}</Text>
        </Pressable>;
      })}
    </View>
  </Card>;
}
