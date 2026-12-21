import { useEffect, useRef, useState } from 'react';
import { BackHandler, FlatList, Image, Pressable, ScrollView, Text, View } from 'react-native';
import type { Album } from '../geo/scenePhoto';
import { ApercuBati } from './PlanBati';
import { SynthesePistes } from './SynthesePistes';
import { PhotoCompare } from './PhotoCompare';
import type { Annonce } from '../geo/annonceIndices';
import type { Candidate, Commune, Recherche } from '../api/annonce';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { DPE_COLORS } from '../api/dpe';
import { photoVers, type PhotoRue as Photo } from '../api/panoramax';
import { pointOnSurface, type LngLat } from '../geo/geometry';
import { autreIndice, concordants, surface } from '../geo/heritage';
import { useFavorites } from '../state/favorites';
import { useTheme } from '../ThemeProvider';
import { useBottomScroll } from './BottomScroll';
import { IconHeart, IconLayers, IconMap } from './icons';
import { ParcelShape } from './ParcelShape';
import { PhotoRue } from './PhotoRue';
import { PlanHeritage } from './PlanHeritage';
import { Button, Note, Source, serif, useUI } from './ui';

const tabs = ['Galerie','Plan','Comparer'] as const;
const row = {flexDirection:'row',alignItems:'center',gap:8} as const;
const refOf = (item: Candidate) => parcelLabel(item.parcel);
const metrics = ['Terrain','Habitable','DPE','GES'] as const;

const extra = ['Emprise','Énergie (kWh/m²/an)','Émissions (kg CO₂/m²/an)','Date du DPE'] as const;

function Metric({item, name}: {item: Candidate; name: typeof metrics[number] | typeof extra[number]}) {
  const { colors:c } = useTheme();
  const letter = name === 'DPE' ? item.logement?.dpe : name === 'GES' ? item.logement?.ges : null;
  const value = name === 'Terrain' ? surface(item.terrain) : name === 'Habitable' ? surface(item.logement?.habitable)
    : name === 'Emprise' ? surface(item.bati) : name === extra[1] ? item.logement?.kwh?.toLocaleString('fr-FR') ?? '—'
    : name === extra[2] ? item.logement?.co2?.toLocaleString('fr-FR') ?? '—'
    : name === extra[3] ? item.logement?.dateDpe?.slice(0,10).split('-').reverse().join('/') || '—'
    : letter || '—';
  const fill = letter ? name === 'DPE' ? DPE_COLORS[letter] : '#ADDAF4' : undefined;
  return <View style={{flex:1,alignItems:'center'}}>
    <Text adjustsFontSizeToFit numberOfLines={1} style={{fontWeight:'700',fontSize:17,
      backgroundColor:fill, paddingHorizontal:fill ? 10 : 0, borderRadius:3,
      color:fill ? (name === 'DPE' && (letter === 'G'||letter === 'A') ? '#FFFFFF' : '#122219') : c.text}}>{value}</Text>
  </View>;
}

function Match({item}: {item:Candidate}) {
  const { colors:c } = useTheme();
  const {ok,total,fraction} = concordants(item);
  return <View style={{gap:6}}>
    <Text style={{color:c.text,fontSize:14,fontWeight:'600'}}>{total ? ok + (ok===1?' critère compatible sur ':' critères compatibles sur ') + total : 'Données insuffisantes'}</Text>
    {!!item.exAequo && item.exAequo > 1 && <Text style={{color:c.warn,fontSize:13,fontWeight:"600"}}>{item.exAequo} parcelles à égalité dans la recherche initiale</Text>}
    {fraction != null && <View style={{height:5,borderRadius:3,backgroundColor:c.accentSoft}}>
      <View style={{height:5,borderRadius:3,width:(fraction*100 + '%') as `${number}%`,backgroundColor:c.primary}}/>
    </View>}
  </View>;
}

function Thumbnail({item,large=false}: {item:Candidate;large?:boolean}) {
  const [photo,setPhoto] = useState<Photo|null>(null);
  const {colors:c} = useTheme();
  useEffect(()=>{
    let active=true;
    const point=pointOnSurface(item.parcel.geometry);
    if(point) photoVers(point).then(p=>{if(active)setPhoto(p);}).catch(()=>{});
    return ()=>{active=false;};
  },[item]);
  return <View style={{height:large?142:66,alignItems:'center',justifyContent:'center',overflow:'hidden',borderRadius:5,backgroundColor:c.parcelBackground}}>
    {photo ? <>
      <Image source={{uri:photo.thumb}} style={{width:'100%',height:'100%'}} resizeMode="cover" onError={()=>setPhoto(null)} />
      <Text numberOfLines={2} style={{position:'absolute',bottom:0,left:0,right:0,color:'#fff',backgroundColor:'rgba(0,0,0,.7)',fontSize:10,padding:2}}>
        © {photo.auteur || 'Panoramax'} {photo.licence || ''}
      </Text>
    </> : <ParcelShape parcel={item.parcel.geometry} width={large?135:88} height={large?130:62} padding={9}/>}
  </View>;
}

type Props = { annonce:Annonce; result:Recherche; commune:Commune; onEdit:()=>void; onPick:(p:Parcel)=>void;
  publishedId:string|null; point?:LngLat; address?:string };

export function HeritageResults({annonce,result,commune,onEdit,onPick,publishedId,point,address}:Props) {
  const {colors:c} = useTheme();
  const ui=useUI();
  const scroll=useBottomScroll();
  const fav=useFavorites();
  const [mode,setMode]=useState<typeof tabs[number]>('Galerie');
  const [removed,exclude]=useState<string[]>([]);
  const [selected,select]=useState('');
  const [other,compare]=useState('');
  const [choice,retain]=useState('');
  const [album,change] = useState<Album>({photos:[],position:0});
  const [details,expand]=useState(false);
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{onEdit();return true;});
    return ()=>back.remove();
  },[onEdit]);
  const list=result.candidats.filter(v=>!removed.includes(v.parcel.idu));
  const retained = list.find(v=>v.parcel.idu===choice);
  const index=Math.max(0,list.findIndex(v=>v.parcel.idu===selected));
  const second=autreIndice(list.length,index,list.findIndex(v=>v.parcel.idu===other));
  const active=list[index];
  const pair=[active,list[second]].filter(Boolean);
  const strip = useRef<FlatList<Candidate>>(null);
  useEffect(()=>{
    if(mode==='Galerie' && active) strip.current?.scrollToOffset({offset:Math.max(0,index-1)*104,animated:false});
  },[mode,index,active]);
  const go=(i:number)=>{select(list[i].parcel.idu);expand(false);};
  const line={borderTopWidth:1,borderTopColor:c.borderStrong,paddingTop:10};
  const heading={fontFamily:serif,fontSize:24,fontWeight:'700',color:c.text} as const;
  const saved=active && fav.isFavorite(active.parcel.idu);
  const location=active && (publishedId===active.parcel.idu && point ? point : pointOnSurface(active.parcel.geometry));
  return <ScrollView {...scroll} contentContainerStyle={{paddingHorizontal:14,paddingTop:9,paddingBottom:36,gap:12}}>
    <View style={[row,line]}>
      <View style={{flex:1}}>
        <Text style={[ui.h1,{fontSize:36}]}>{commune.nom}</Text>
        <Text style={ui.sub}>{[commune.codePostal,list.length+' piste'+(list.length>1?'s':'')].filter(Boolean).join(' · ')}{!result.complete?' · Analyse partielle':''}</Text>
      </View>
      <Pressable onPress={onEdit} accessibilityRole="button" style={{minHeight:46,justifyContent:'center'}}>
        <Text style={{color:c.primary,fontWeight:'700'}}>Modifier</Text>
      </Pressable>
    </View>
    {annonce.type==='maison' && list.length>0 && <SynthesePistes
      key={list.map(v=>v.parcel.idu).join('|')+'-'+(album.photos.length===0?'vide':album.photos.some(p=>p.indice!==undefined)?'modele':'local')}
      publishedId={publishedId} liste={list} photos={album.photos} partiel={!result.complete}
      ouvrir={i=>{go(i);setMode('Galerie');}}/>}
    {retained && retained!==active && <Button variant="secondary" title={'Revoir la piste retenue · '+refOf(retained)} onPress={()=>{go(list.indexOf(retained));setMode('Galerie');}}/>}
    {!!active && <>
      <View style={[row,{gap:0,borderBottomWidth:1,borderBottomColor:c.borderStrong}]}>
        {tabs.map(t=><Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:t===mode}}
          onPress={()=>setMode(t)} style={[row,{flex:1,justifyContent:'center',gap:4,minHeight:47,borderBottomWidth:3,borderBottomColor:t===mode?c.primary:'transparent'}]}>
          {t==='Plan'?<IconMap size={17}/>:t==='Comparer'?<IconLayers size={17}/>:<Text style={{color:c.primary,fontSize:18}}>▧</Text>}
          <Text style={{fontSize:14,flexShrink:1,fontWeight:t===mode?'700':'500',color:c.text}}>{t}</Text>
        </Pressable>)}
      </View>
      {mode==='Comparer' ? second<0 ? <Note>Il faut deux pistes pour comparer. Réaffichez les parcelles écartées ou élargissez la recherche.</Note> : <>
        <View style={[row,{alignItems:'flex-start'}]}>
          {pair.map((v,k)=><Pressable key={v.parcel.idu} accessibilityRole="button" accessibilityLabel={'Afficher '+refOf(v)+' dans la galerie'}
            style={{flex:1,gap:7}} onPress={()=>{if(k)compare(active.parcel.idu); go(k?second:index);setMode('Galerie');}}>
            <Thumbnail item={v} large/><Text style={heading}>{refOf(v)}</Text><Match item={v}/>
          </Pressable>)}
        </View>
        {[...metrics,...extra].map(name=>{
          const value = name==='Terrain' ? surface(annonce.terrain) : name==='Habitable' ? surface(annonce.habitable)
            : name==='DPE' ? annonce.dpe : name==='GES' ? annonce.ges : name==='Emprise' ? null
            : name===extra[1] ? annonce.kwh : name===extra[2] ? annonce.co2 : annonce.dateDpe?.split('-').reverse().join('/');
          return <View key={name} style={{gap:4}}>
          <View style={row}><View style={[line,{flex:1,paddingTop:0}]}/><Text style={[ui.sub,{flexShrink:1,textAlign:'center'}]}>{name==='Emprise'?'Emprise totale IGN':name}{value!=null && value!=='—'?' · annonce '+value:''}</Text><View style={[line,{flex:1,paddingTop:0}]}/></View>
          <View style={row}>{pair.map(v=><Metric key={v.parcel.idu} item={v} name={name}/>)}</View>
        </View>;})}
        <View style={row}>{pair.map((v,k)=><Button key={v.parcel.idu} style={{flex:1}} variant={k?'secondary':'primary'} title={'Voir '+refOf(v)} onPress={()=>onPick(v.parcel)}/>)}</View>
        {list.length>2 && <>
          <Text style={ui.h2}>Comparer {refOf(active)} avec</Text>
          <ScrollView horizontal contentContainerStyle={{gap:8}}>{list.filter(v=>v!==active).map(v=>
            <Button key={v.parcel.idu} title={refOf(v)} variant={v===list[second]?'primary':'secondary'} onPress={()=>compare(v.parcel.idu)}/>)}</ScrollView>
        </>}
      </> : <>
        {mode==='Plan' && <PlanHeritage key={active.parcel.idu} parcel={active.parcel}/>}
        <PhotoRue point={location} compact/>
        {mode==='Galerie' && <FlatList ref={strip} horizontal data={list} keyExtractor={v=>v.parcel.idu}
          initialNumToRender={4} windowSize={3} maxToRenderPerBatch={3} contentContainerStyle={{gap:6}}
          renderItem={({item,index:i})=><Pressable accessibilityRole="button" accessibilityState={{selected:i===index}} onPress={()=>go(i)}
            style={{width:98,padding:3,borderRadius:8,borderWidth:2,borderColor:i===index?c.primary:'transparent'}}>
            <Thumbnail item={item}/><Text numberOfLines={1} style={{color:c.text,textAlign:'center',fontSize:13,paddingTop:3}}>{refOf(item)}</Text>
          </Pressable>}/>}
        <View style={row}>
          <Pressable onPress={()=>go((index+list.length-1)%list.length)} disabled={list.length===1} accessibilityRole="button" accessibilityLabel="Parcelle précédente" style={{minWidth:40,minHeight:44}}>
            <Text style={[heading,{fontSize:30}]}>{list.length>1?'‹':''}</Text>
          </Pressable>
          <View style={{flex:1,alignItems:'center'}}>
            <Text style={heading}>Parcelle {refOf(active)}</Text>
            <Text style={ui.sub}>{index+1} / {list.length}</Text>
          </View>
          <Pressable onPress={()=>go((index+1)%list.length)} disabled={list.length===1} accessibilityRole="button" accessibilityLabel="Parcelle suivante" style={{minWidth:40,minHeight:44,alignItems:'center'}}>
            <Text style={[heading,{fontSize:30}]}>{list.length>1?'›':''}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={saved?'Retirer des favoris':'Ajouter aux favoris'} onPress={()=>fav.toggle(active.parcel,commune.nom+' · '+refOf(active))} style={{width:44,height:44,justifyContent:'center',alignItems:'center'}}>
            <IconHeart filled={saved}/>
          </Pressable>
        </View>
        {publishedId===active.parcel.idu && <Text style={ui.sub}>Adresse publiée dans le contour · {address}</Text>}
        <View style={[row,line]}>
          <View style={{flex:1}}><Match item={active}/></View>
          <Pressable onPress={()=>expand(!details)} accessibilityRole="button" accessibilityState={{expanded:details}} style={{minHeight:44,justifyContent:'center'}}>
            <Text style={{color:c.primary,fontWeight:'700'}}>{details?'Masquer':'Détails'} {details?'−':'+'}</Text>
          </Pressable>
        </View>
        {active.criteres.some(k=>k.etat==='a_verifier') && <Text style={{color:c.warn,fontWeight:'600'}}>
          À vérifier · {active.criteres.filter(k=>k.etat==='a_verifier').map(k=>k.nom).join(', ')}
        </Text>}
        {details && active.criteres.map(k=><View key={k.nom} style={line}>
          <Text style={{fontWeight:'700',color:k.etat==='a_verifier'?c.warn:c.text}}>{k.nom} · {k.etat==='proche'?'Compatible':k.etat==='inconnu'?'Non évalué':'À vérifier'}</Text>
          <Text style={ui.sub}>{k.detail}</Text>
        </View>)}
        <View style={[row,line]}>{metrics.map(name=><View key={name} style={{flex:name.length>4?1.5:1,gap:5}}>
          <Text style={[ui.sub,{textAlign:'center',fontSize:13}]}>{name}</Text>
          <View style={row}><Metric item={active} name={name}/></View>
        </View>)}</View>
        <Button title="Voir la parcelle  →" onPress={()=>onPick(active.parcel)}/>
        <Text style={ui.sub}>Emprise totale au sol · {surface(active.bati)}</Text>
        {mode==='Galerie' && annonce.type==='maison' && <>
          <ApercuBati key={'plan-'+active.parcel.idu} plan={active.plan ?? null}/>
          <PhotoCompare parcel={active.parcel} plan={active.plan ?? null} secondaire={active.secondaire ?? null} key={active.parcel.idu} point={location} album={album} update={change}/>
        </>}
        {retained===active && <Note>Piste retenue pour cette recherche. Utilisez le cœur pour la garder dans vos favoris.</Note>}
        <View style={row}>
          <Button style={{flex:1}} variant="secondary" title={choice===active.parcel.idu?'Retenue ✓':'Retenir'} onPress={()=>retain(choice===active.parcel.idu?'':active.parcel.idu)}/>
          <Button style={{flex:1}} variant="secondary" title="Écarter" onPress={()=>{
            if(choice===active.parcel.idu)retain('');
            exclude([...removed,active.parcel.idu]);select(list[(index+1)%list.length].parcel.idu);expand(false);
          }}/>
        </View>
      </>}
    </>}
    {!active && <Note>{removed.length?'Toutes les pistes ont été écartées.':!result.complete?'Recherche incomplète. Réessayez dans quelques instants.':'Aucune piste trouvée. Vérifiez la commune et les critères ou élargissez la tolérance.'}</Note>}
    {!!removed.length && <Button title={'Réafficher les pistes écartées ('+removed.length+')'} variant="secondary" onPress={()=>exclude([])}/>}
    <Source>— Donnée indisponible. Les vues des environs et les points d’adresse ne confirment pas le bien.</Source>
    <Source>{result.chargees} parcelles repérées · {result.examinees} examinées en détail · bâti disponible pour {result.batiDisponibles}. {result.diagnostics}</Source>
    <Source>Cadastre et bâti IGN · Diagnostics ADEME · Street View Google selon disponibilité · Vignettes Panoramax ou contours cadastraux.</Source>
  </ScrollView>;
}
