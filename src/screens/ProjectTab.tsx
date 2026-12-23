import { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Pressable, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../components/Texte';
import type { Parcel } from '../api/cadastre';
import type { ParcelData } from '../state/useParcelData';
import { roadsNear, type RoadResult } from '../api/voirie';
import { buildingGroups, type BdnbResult } from '../api/bdnb';
import { daylightAtSolstices, rentalScenario, simulatePlacement } from '../geo/projet';
import { pointOnSurface } from '../geo/geometry';
import { ParcelShape } from '../components/ParcelShape';
import { Button, Card, Kpi, Loading, Note, Row, Source, useUI } from '../components/ui';
import { useTheme } from '../ThemeProvider';

type Target='infos'|'relief'|'urba'|'risques'|'energie'|'ventes';
type Goal='acheter'|'terrain'|'construire'|'agrandir'|'diviser'|'renover'|'louer';
const goals:{id:Goal;label:string}[]=[
  {id:'acheter',label:'Acheter un bien'},{id:'terrain',label:'Acheter un terrain'},
  {id:'construire',label:'Construire'},{id:'agrandir',label:'Agrandir'},
  {id:'diviser',label:'Diviser'},{id:'renover',label:'Rénover'},{id:'louer',label:'Étudier une location'},
];
const fmt=(n:number,dec=1)=>n.toLocaleString('fr-FR',{maximumFractionDigits:dec});
const euros=(n:number)=>fmt(n,0)+' €';
type Step={title:string;description:string;target:Target};
const checks:Record<Goal,Step[]>={
  acheter:[{title:'Prix réellement pratiqués',description:'Consulter les mutations enregistrées autour du bien.',target:'ventes'},{title:'Énergie et diagnostics',description:'Identifier les diagnostics disponibles, puis demander celui du logement.',target:'energie'},{title:'Points de vigilance',description:'Consulter les risques et les documents applicables.',target:'risques'}],
  terrain:[{title:'Règles locales',description:'Consulter les zones et le règlement d’urbanisme.',target:'urba'},{title:'Relief et dimensions',description:'Étudier la forme et le dénivelé du terrain.',target:'relief'},{title:'Risques connus',description:'Examiner les risques recensés et demander les études utiles.',target:'risques'}],
  construire:[{title:'Règlement d’urbanisme',description:'Vérifier usages, emprise, reculs et hauteurs.',target:'urba'},{title:'Relief et dimensions',description:'Étudier la topographie avant de positionner le bâtiment.',target:'relief'},{title:'Risques et contraintes',description:'Consulter les informations publiques et demander un avis spécialisé.',target:'risques'}],
  agrandir:[{title:'Règles locales',description:'Vérifier le règlement et les extensions permises.',target:'urba'},{title:'Surface et forme',description:'Examiner le plan et les dimensions cadastrales.',target:'infos'},{title:'Risques',description:'Consulter les risques recensés avant les travaux.',target:'risques'}],
  diviser:[{title:'Règles de division',description:'Consulter le document d’urbanisme.',target:'urba'},{title:'Dimensions',description:'Étudier la géométrie des futurs lots.',target:'relief'},{title:'Risques',description:'Vérifier les contraintes connues.',target:'risques'}],
  renover:[{title:'Diagnostic énergétique',description:'Demander le DPE exact, un audit ou les factures du bien.',target:'energie'},{title:'Travaux extérieurs',description:'Vérifier les règles locales avant toute modification visible.',target:'urba'},{title:'Risques et état du bâti',description:'Compléter les données publiques par une visite.',target:'risques'}],
  louer:[{title:'Marché local',description:'Voir les prix de vente observés ; le loyer est à renseigner séparément.',target:'ventes'},{title:'DPE du logement',description:'Vérifier le diagnostic exact et les obligations applicables.',target:'energie'},{title:'Risques',description:'Consulter les informations du secteur.',target:'risques'}],
};
function Toggle({title,onPress,selected}:{title:string;onPress:()=>void;selected:boolean}){
  const { colors } = useTheme();
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{selected}}
    style={{padding:12,borderRadius: 8,borderWidth:1,borderColor:selected?colors.primary:colors.border,backgroundColor:selected?colors.accentSoft:colors.surface,minHeight:46,justifyContent:'center'}}>
    <Text style={{color:colors.primary,fontWeight:selected?'800':'600',fontSize:14}}>{title}</Text>
  </Pressable>;
}
export function ProjectTab({parcel,data,onOpen,onDivision}:{parcel:Parcel;data:ParcelData|null;onOpen:(target:Target)=>void;onDivision:()=>void}){
  const { colors } = useTheme();
  const ui = useUI();
  const [goal,setGoal]=useState<Goal|null>(null);
  const selected=useRef(false);
  const key='parcelle360:projet:'+parcel.idu;
  useEffect(()=>{
    let active=true;
    AsyncStorage.getItem(key).then(saved=>{if(active&&!selected.current&&goals.some(g=>g.id===saved))setGoal(saved as Goal);}).catch(()=>{});
    return()=>{active=false;};
  },[key]);
  const choose=(g:Goal)=>{selected.current=true;setGoal(g);setShowTools(false);AsyncStorage.setItem(key,g).catch(()=>{});};
  const [showTools,setShowTools]=useState(false);
  const land=goal==='terrain'||goal==='construire'||goal==='agrandir'||goal==='diviser';
  return <>
    <Card>
      <Text style={ui.h2}>Quel est votre projet ?</Text>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
        {goals.map(g=><Toggle key={g.id} title={g.label} selected={goal===g.id} onPress={()=>choose(g.id)}/>)}
      </View>
      {!goal&&<Text style={ui.sub}>Choisissez votre objectif pour accéder aux vérifications et outils adaptés.</Text>}
    </Card>
    {goal&&<>
      <Card>
        <Text style={ui.h2}>À vérifier avant de décider</Text>
        {checks[goal].map(step=><Pressable key={step.target} onPress={()=>onOpen(step.target)} accessibilityRole="button"
          style={{paddingVertical:12,borderTopWidth:1,borderTopColor:colors.border,gap:5}}>
          <View style={{flexDirection:'row',justifyContent:'space-between',gap:10}}>
            <Text style={{color:colors.primary,fontWeight:'700',fontSize:15,flex:1}}>{step.title}</Text>
            <Text style={{color:colors.primary,fontSize:18}}>›</Text>
          </View><Text style={ui.sub}>{step.description}</Text>
        </Pressable>)}
      </Card>
      {land&&<RoadCard parcel={parcel}/>}
      {land&&<SunCard parcel={parcel}/>}
      {land&&<>
        <Button title={showTools?'Masquer le simulateur':'Simuler l’emplacement d’une maison'} onPress={()=>setShowTools(x=>!x)} variant="secondary"/>
        {showTools&&<PlacementCard parcel={parcel} data={data}/>}
        {goal==='diviser'&&<Button title="Ouvrir le simulateur de division" onPress={onDivision}/>}
      </>}
      {(goal==='acheter'||goal==='renover'||goal==='louer')&&<BuildingCard parcel={parcel}/>}
      {goal==='renover'&&<Card><Text style={ui.h2}>Préparer une rénovation</Text>
        <Text style={ui.sub}>Relever l’état de l’enveloppe, du chauffage et de la ventilation lors de la visite. Demandez un diagnostic ou un audit adapté avant de choisir les travaux.</Text>
        <Button title="France Rénov’" variant="secondary" onPress={()=>Linking.openURL('https://france-renov.gouv.fr/').catch(()=>{})}/>
      </Card>}
      {goal==='louer'&&<BudgetCard/>}
    </>}
  </>;
}

function RoadCard({parcel}:{parcel:Parcel}){
  const { colors } = useTheme();
  const ui = useUI();
  const [state,setState]=useState<RoadResult|null>(null);
  const [error,setError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;
    roadsNear(parcel.geometry).then(v=>{if(active)setState(v)}).catch(()=>{if(active)setError(true)});
    return()=>{active=false};
  },[parcel.idu,parcel.geometry,attempt]);
  return <Card>
    <Text style={ui.h2}>Voies à proximité</Text>
    {!state&&!error&&<Loading label="Recherche de la voirie…"/>}
    {error&&<><Note>Voirie indisponible pour le moment.</Note><Button title="Réessayer" variant="secondary" onPress={()=>{setError(false);setState(null);setAttempt(n=>n+1)}}/></>}
    {state&&<>
      {state.roads.length?state.roads.map((r,i)=><View key={i} style={{gap:4,borderTopWidth:1,borderTopColor:colors.border,paddingTop:10}}>
        <Text style={{fontWeight:'700',fontSize:15,color:colors.text}}>{r.name} · {r.distanceM<1?'À la limite ou sur la parcelle':`≈ ${fmt(r.distanceM,0)} m`}</Text>
        <Text style={ui.sub}>{r.nature}{r.access?` · Accès véhicules déclaré : ${r.access}`:''}</Text>
      </View>):<Text style={ui.sub}>Aucune voie cartographiée trouvée à moins de {state.radiusM} m dans la réponse.</Text>}
      {state.partial&&<Note>Résultats partiels : le réseau peut être incomplet.</Note>}
    </>}
    <Source>IGN BD TOPO : distance entre la parcelle et l’axe des voies, pas la distance à une entrée. Une voie proche ne garantit ni accès carrossable ni droit de passage.</Source>
  </Card>;
}

function SunCard({parcel}:{parcel:Parcel}){
  const { colors } = useTheme();
  const ui = useUI();
  const center=pointOnSurface(parcel.geometry);
  const sun=center?daylightAtSolstices(center[1]):null;
  if(!sun)return <Note>Orientation et durée du jour non déterminées.</Note>;
  const hours=(h:number)=>{const total=Math.round(h*60);return `${Math.floor(total/60)} h ${String(total%60).padStart(2,'0')}`;};
  return <Card><Text style={ui.h2}>Orientation et lumière du jour</Text>
    <View style={{flexDirection:'row',gap:8}}>
      <Kpi label="Vers le 21 juin" value={hours(sun.juneHours)}/>
      <Kpi label="Vers le 21 décembre" value={hours(sun.decemberHours)}/>
    </View>
    <View style={{alignItems:'center',gap:4}}>
      <Text style={{fontWeight:'800',color:colors.primary}}>↑ NORD</Text>
      <Text style={ui.sub}>Sur les plans du simulateur, le nord est en haut. L’est est à droite.</Text>
    </View>
    <Source>Durées astronomiques approximatives, horizon dégagé. Elles ne mesurent ni les heures de soleil effectives, ni l’ombre des bâtiments, arbres ou reliefs, ni le potentiel photovoltaïque.</Source>
  </Card>;
}

function PlacementCard({parcel,data}:{parcel:Parcel;data:ParcelData|null}){
  const { colors } = useTheme();
  const ui = useUI();
  const {width:screenWidth}=useWindowDimensions();
  const [width,setWidth]=useState(8),[depth,setDepth]=useState(10),[angle,setAngle]=useState(0);
  const [east,setEast]=useState(0),[north,setNorth]=useState(0);
  const origin=useMemo(()=>pointOnSurface(parcel.geometry),[parcel.geometry]);
  const buildings=data?.buildings.status==='ok'?data.buildings.data:null;
  const placement=useMemo(()=>origin?simulatePlacement(parcel.geometry,origin,east,north,width,depth,angle,buildings?.map(b=>b.geometry)??null):null,
    [parcel.geometry,origin,east,north,width,depth,angle,buildings]);
  if(!placement)return <Note>Simulation indisponible pour cette géométrie.</Note>;
  const conflict=!placement.inside||placement.buildingConflict===true;
  const chartWidth=Math.max(140,Math.min(520,screenWidth-68));
  const controls=(label:string,value:number,set:(n:number)=>void,min:number,max:number,step:number,unit:string)=>(
    <View style={{flexDirection:'row',gap:8,alignItems:'center'}}>
      <Text style={{flex:1,color:colors.text,fontWeight:'600'}}>{label}</Text>
      <Button title="−" variant="secondary" accessibilityLabel={`Diminuer ${label}`} onPress={()=>set(Math.max(min,value-step))}/>
      <Text style={{minWidth:58,textAlign:'center',fontWeight:'700',color:colors.text}}>{value}{unit}</Text>
      <Button title="+" variant="secondary" accessibilityLabel={`Augmenter ${label}`} onPress={()=>set(Math.min(max,value+step))}/>
    </View>);
  return <Card>
    <Text style={ui.h2}>Implantation indicative</Text>
    <Text style={ui.sub}>Rectangle à l’échelle. Ajustez ses dimensions et sa position avec les commandes.</Text>
    <View style={{alignItems:'center'}}>
      <Text style={{fontWeight:'700',color:colors.primary,fontSize:12,marginBottom:4}}>↑ NORD</Text>
      <ParcelShape parcel={parcel.geometry} width={chartWidth} height={220} padding={16} shapes={[
        ...(buildings??[]).map(b=>({geometry:b.geometry,fill:colors.built,opacity:0.8})),
        {geometry:placement.geometry,fill:conflict?colors.danger:colors.accent,stroke:conflict?colors.danger:colors.primary,strokeWidth:2,opacity:.85}
      ]}/>
    </View>
    <View style={{flexDirection:'row',gap:8}}><Kpi label="Emprise simulée" value={fmt(placement.areaM2,0)+' m²'} tone="green"/></View>
    <Note>{!placement.inside?'Le rectangle déborde ou touche une limite cadastrale.':placement.buildingConflict===true?'Le rectangle touche ou chevauche un bâtiment recensé.':placement.buildingConflict===null?'Position géométrique intérieure, mais données des bâtiments non disponibles.':'Rectangle à l’intérieur des limites dessinées, sans chevauchement repéré parmi les bâtiments chargés.'}</Note>
    {controls('Largeur',width,setWidth,2,40,1,' m')}
    {controls('Profondeur',depth,setDepth,2,40,1,' m')}
    {controls('Rotation',angle,setAngle,0,345,15,'°')}
    {controls('Décalage est',east,setEast,-200,200,2,' m')}
    {controls('Décalage nord',north,setNorth,-200,200,2,' m')}
    <Button title="Recentrer" variant="secondary" onPress={()=>{setEast(0);setNorth(0);setAngle(0)}}/>
    <Source>Outil géométrique uniquement : ne vérifie ni reculs, servitudes, réseaux, accès, sol, réglementation, ni limites bornées.</Source>
  </Card>;
}

function BuildingCard({parcel}:{parcel:Parcel}){
  const { colors } = useTheme();
  const ui = useUI();
  const [result,setResult]=useState<BdnbResult|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false);
  const fetch=()=>{setBusy(true);setError(false);buildingGroups(parcel.idu).then(setResult).catch(()=>setError(true)).finally(()=>setBusy(false));};
  return <Card>
    <Text style={ui.h2}>Carnet du bâtiment</Text>
    {!result&&!busy&&!error&&<Button title="Consulter les bâtiments associés" variant="secondary" onPress={fetch}/>}
    {busy&&<Loading label="Consultation de la BDNB…"/>}
    {error&&<><Note>La BDNB ne répond pas ou ne couvre pas ce secteur.</Note><Button title="Réessayer" variant="secondary" onPress={fetch}/></>}
    {result&&<>
      {!result.groups.length&&<Text style={ui.sub}>Aucun groupe de bâtiments relié à cet identifiant dans la réponse.</Text>}
      {result.groups.map((g,i)=><View key={g.id} style={{gap:6,borderTopWidth:1,borderTopColor:colors.border,paddingTop:10}}>
        <Text style={{fontWeight:'700',fontSize:16,color:colors.primary}}>{g.usage??`Groupe de bâtiments ${i+1}`}</Text>
        <Row k="Construction" v={g.year==null?'Non renseignée':String(g.year)}/>
        <Row k="Logements" v={g.homes==null?'Non renseigné':String(g.homes)}/>
        <Row k="Niveaux" v={g.floors==null?'Non renseigné':String(g.floors)}/>
        <Row k="Emprise déclarée" v={g.footprint==null?'Non renseignée':fmt(g.footprint)+' m²'}/>
        <Row k="Murs" v={g.wall??'Non renseignés'}/><Row k="Toit" v={g.roof??'Non renseigné'}/>
        {g.rnb.length>0&&<Text selectable style={ui.sub}>Identifiant(s) RNB : {g.rnb.join(', ')}</Text>}
      </View>)}
      {(result.partial||result.rnbUnavailable)&&<Note>Résultats ou identifiants RNB partiels : la réponse est limitée.</Note>}
    </>}
    <Source>CSTB, BDNB et liens RNB. Les caractéristiques sont agrégées par groupe de bâtiments associés à la parcelle, pas nécessairement par logement. Elles peuvent manquer ou être anciennes.</Source>
  </Card>;
}

function BudgetCard(){
  const { colors } = useTheme();
  const ui = useUI();
  const fields=[['purchase','Prix d’achat (€)'],['fees','Frais d’acquisition (€)'],['works','Travaux (€)'],['rent','Loyer mensuel envisagé (€)'],['expenses','Charges mensuelles non récupérées (€)'],['vacant','Mois sans loyer par an']] as const;
  const [v,setV]=useState({purchase:'',fees:'',works:'',rent:'',expenses:'',vacant:''});
  const result=Object.values(v).every(s=>s.trim()!=='')?rentalScenario({
    purchase:Number(v.purchase.replace(',','.')),fees:Number(v.fees.replace(',','.')),works:Number(v.works.replace(',','.')),
    rent:Number(v.rent.replace(',','.')),expenses:Number(v.expenses.replace(',','.')),vacant:Number(v.vacant.replace(',','.')),
  }):null;
  return <Card>
    <Text style={ui.h2}>Simuler un budget locatif</Text>
    <Text style={ui.sub}>Saisissez vos hypothèses. Entrez 0 pour les postes sans coût.</Text>
    {fields.map(([key,label])=><View key={key} style={{gap:6}}><Text style={{color:colors.text,fontSize:14,fontWeight:'600'}}>{label}</Text>
      <TextInput value={v[key]} onChangeText={s=>setV(old=>({...old,[key]:s}))} keyboardType="decimal-pad" placeholder="À renseigner" placeholderTextColor={colors.textMuted}
        accessibilityLabel={label} style={{borderRadius: 8,borderWidth:1,borderColor:colors.border,padding:12,minHeight:48,color:colors.text}}/>
    </View>)}
    {result?<View style={{gap:8}}>
      <Row k="Coût total renseigné" v={euros(result.total)}/>
      <Row k="Loyers annuels après vacance" v={euros(result.collected)}/>
      <Row k="Charges annuelles" v={euros(result.annualExpenses)}/>
      <Row k="Rendement brut sur coût renseigné" v={fmt(result.grossPct,2)+' %'}/>
      <Row k="Solde annuel avant crédit et impôts" v={euros(result.remaining)}/>
    </View>:<Text style={ui.sub}>Renseignez les six valeurs (prix positif, vacance de 0 à 12 mois).</Text>}
    <Source>Simple calcul à partir des hypothèses saisies, sans estimation du loyer, fiscalité, crédit, risque ou recommandation d’investissement.</Source>
  </Card>;
}
