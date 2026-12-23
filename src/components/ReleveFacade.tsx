import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Text } from './Texte';
import { corriger, comparerFacades, type Repere, type Facade } from '../geo/facade';
import { Button, Note, Source, useUI } from './ui';

const modes = [[0,'RDC'],[1,'1er'],[2,'2e'],['porte','Porte']] as const;
const vide = ():Facade=>({reperes:[],complete:false});

type Props={rueReleve?:Facade; modifier:(v:Facade)=>void; jpeg:string; rue:string; annonce?:Facade; memoriser:(v:Facade)=>void};
export function ReleveFacade({jpeg,rue,annonce,memoriser,rueReleve,modifier}:Props) {
  const ui=useUI();
  const [ouvert,ouvrir]=useState(false);
  const [face,choisir]=useState<0|1>(annonce?.complete?1:0);
  const [rang,niveau]=useState<Repere['rang']>(0);
  const releves=[annonce ?? vide(),rueReleve ?? vide()];
  const [taille,mesurer]=useState([0,0]);
  const [ratios,adapter]=useState<[number,number]>([0,0]);
  const courant=releves[face];
  const appliquer=(v:Facade)=>face===0?memoriser(v):modifier(v);
  const changer=(reperes:Repere[])=>appliquer({reperes,complete:false});
  const image=face===0?'data:image/jpeg;base64,'+jpeg:rue;
  if (!ouvert) return <Button variant="secondary" title={releves.some(f=>f.reperes.length)?'Vérifier ou corriger les repères':'Relever les ouvertures'} onPress={()=>ouvrir(true)}/>;
  return <View style={{gap:8}}>
    <Text style={ui.h2}>Relevé des ouvertures</Text>
    <Source>La rangée la plus basse est proposée comme RDC. Sélectionnez un niveau ou la porte, puis touchez la photo pour ajouter ou reclasser un repère. Touchez un repère du même type pour le retirer.</Source>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
      {([0,1] as const).map(i=><Button key={i} title={(i?'Rue':'Annonce')+' · '+releves[i].reperes.length}
        variant={face===i?'primary':'secondary'} onPress={()=>{choisir(i);niveau(0);mesurer([0,0]);}} disabled={face===i}/>)}
    </View>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
      {modes.map(([n,label])=><Button key={n} title={label} variant={rang===n?'primary':'secondary'} onPress={()=>niveau(n)}/>)}
    </View>
    <Pressable key={face} accessibilityRole="image" accessibilityLabel="Photo à annoter manuellement"
      onLayout={({nativeEvent:{layout}})=>mesurer([layout.width,layout.height])}
      style={{width:'100%',aspectRatio:ratios[face]||1,overflow:'hidden'}}
      onPress={({nativeEvent:e})=>{
        if (!taille[0] || !taille[1] || !ratios[face]) return;
        const next=corriger(courant.reperes,{x:e.locationX/taille[0],y:e.locationY/taille[1],rang});
        if (next!==courant.reperes) changer(next);
      }}>
      <Image pointerEvents="none" style={{width:'100%',height:'100%'}} resizeMode="contain" source={{uri:image}}
        onLoad={({nativeEvent:{source}})=>adapter(old=>face===0?[source.width/source.height,old[1]]:[old[0],source.width/source.height])}/>
      {courant.reperes.map((p,i)=><View key={i} pointerEvents="none" style={{position:'absolute',left:(p.x*100+'%') as `${number}%`,top:(p.y*100+'%') as `${number}%`,
        marginLeft:-10,marginTop:-10,width:20,height:20,borderRadius:10,borderWidth:2,borderColor:'#fff',backgroundColor:p.rang==='porte'?'#9b410b':'#004b68',alignItems:'center',justifyContent:'center'}}>
        <Text style={{color:'#fff',fontWeight:'700',fontSize:11}}>{p.rang==='porte'?'P':p.rang}</Text>
      </View>)}
    </Pressable>
    <Text style={ui.sub}>{modes.map(([n,label])=>label+' · '+courant.reperes.filter(r=>r.rang===n).length).join('   ')}</Text>
    <Button variant="secondary" title="Annuler le dernier repère" disabled={!courant.reperes.length}
      onPress={()=>changer(courant.reperes.slice(0,-1))}/>
    {!!courant.reperes.length && <Button variant="secondary" title="Effacer les repères de cette vue" onPress={()=>appliquer(vide())}/>}
    <Button title={courant.complete?'Relevé complet · modifier':'Façade entière relevée de face'}
      disabled={!courant.reperes.some(p=>p.rang!=='porte')}
      onPress={()=>appliquer({reperes:courant.reperes,complete:!courant.complete})}/>
    <Note>{comparerFacades(releves[0],releves[1])}</Note>
    <Source>Les repères de l’annonce restent avec sa photo pendant la recherche. Ceux de la rue sont effacés en changeant de vue ou de parcelle. Aucun effet sur le classement.</Source>
    <Button title="Fermer le relevé" variant="secondary" onPress={()=>ouvrir(false)}/>
  </View>;
}
