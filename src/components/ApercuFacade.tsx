import { useState } from 'react';
import { Image, View } from 'react-native';
import { Text } from './Texte';
import type { Facade } from '../geo/facade';
import { useUI } from './ui';

export function ApercuFacade({uri,label,facade}:{uri:string; label:string; facade?:Facade}) {
  const ui=useUI();
  const [largeur,mesurer]=useState(0);
  const [ratio,adapter]=useState(0);
  const w=Math.min(largeur,144*ratio), h=ratio?w/ratio:0;
  const points=facade?.apercu?.map(o=>({...o,rang:o.porte?'porte':0})) ?? facade?.reperes ?? [];
  const n=points.filter(p=>p.rang!=='porte').length;
  return <>
    <View style={{height:144}} onLayout={e=>mesurer(e.nativeEvent.layout.width)}>
      <Image accessibilityLabel={label} source={{uri}} resizeMode="contain"
        style={{width:'100%',height:144,borderRadius:6}}
        onLoad={({nativeEvent:{source}})=>adapter(source.width/source.height)}/>
      {w>0 && points.map((p,i)=>{
        const bw=p.w?w*p.w:6,bh=p.h?h*p.h:6;
        return <View key={i} pointerEvents="none" style={{position:'absolute',
          left:(largeur-w-bw)/2+p.x*w,top:(144-h-bh)/2+p.y*h,width:bw,height:bh,
          borderWidth:1.5,borderColor:p.rang==='porte'?'#ffac49':'#39f1ff',backgroundColor:'#001d3330'}}/>;
      })}
    </View>
    <Text style={ui.sub}>{facade?.apercu ? 'Façade ambiguë · repères indicatifs' : points.length
      ? (facade?.complete?'Relevé':'Estimation')+' · '+n+' fenêtre'+(n===1?'':'s')+(points.length>n?(facade?.complete?' · 1 porte':' · porte possible'):'')
      : 'Ouvertures indéterminées'}</Text>
  </>;
}
