import { useState } from 'react';
import { Image, View } from 'react-native';
import { Text } from './Texte';
import Svg, { Polygon } from 'react-native-svg';
import type { PlanBati } from '../geo/planBati';
import { useTheme } from '../ThemeProvider';
import { Button, Source, useUI } from './ui';

export function ApercuBati({plan}:{plan:PlanBati|null}) {
  const ui=useUI();
  const { colors:c }=useTheme();
  const [fond,afficher]=useState(false);
  const [erreur,echec]=useState(false);
  const [trace,tracer]=useState(true);
  if (!plan) return <Source>Emprise résidentielle unique non déterminée.</Source>;
  const forme=plan.forme==='rectangle'?'Plan rectangulaire':plan.forme?'Plan en '+plan.forme:'Forme non classée';
  const vue=plan.vue;
  const dessin=vue && <Svg viewBox="0 0 512 512" width="100%" height="100%">
    <Polygon points={vue.points} fill={fond?'none':c.built} stroke={c.surface} strokeWidth={12} strokeLinejoin="round"/>
    <Polygon points={vue.points} fill="none" stroke={fond?'#FFD642':c.builtLine} strokeWidth={6} strokeLinejoin="round"/>
  </Svg>;
  return <View style={{gap:8}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
      {vue && !fond && <View style={{width:78,height:78,borderRadius:8,backgroundColor:c.surfaceAlt}}>{dessin}</View>}
      <View style={{flex:1,gap:4}}>
        <Text style={ui.h2}>{forme}</Text>
        <Text style={ui.sub}>Toiture IGN · {plan.couverture.join(' et ') || 'matériau inconnu'}</Text>
        {plan.annexeProche && <Text style={ui.sub}>Annexe potentiellement accolée · usage à vérifier</Text>}
      </View>
    </View>
    {fond && vue && <View style={{width:'100%',aspectRatio:1,backgroundColor:c.surfaceAlt}}>
      <Image source={{uri:vue.uri}} accessibilityLabel="Vue aérienne IGN, nord en haut"
        style={{width:'100%',height:'100%'}} onError={()=>{echec(true);afficher(false);}}/>
      {trace && <View pointerEvents="none" style={{position:'absolute',inset:0}}>{dessin}</View>}
    </View>}
    {erreur && <Source>Vue aérienne indisponible. Le plan reste consultable.</Source>}
    {vue && <Button variant="secondary" title={fond?'Fermer la vue aérienne':'Voir le bâtiment depuis le ciel'}
      onPress={()=>{echec(false);afficher(!fond);tracer(true);}}/>}
    {fond && <Button variant="secondary" title={trace?'Masquer le contour':'Afficher le contour'} onPress={()=>tracer(!trace)}/>}
    <Source>© IGN · BD TOPO{fond?' et orthophotographie. Nord en haut. Un décalage entre le toit et le contour est possible.':'. Le contour ne date pas les extensions.'}</Source>
  </View>;
}
