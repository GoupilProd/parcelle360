import { useEffect, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { voirieProche } from '../api/voirieAbords';
import { decrireVoirie, type Voirie } from '../geo/voirie';
import { comparerAbords, lireAbords } from '../geo/abords';
import { anglesRue } from '../api/panoramax';
import { batimentsVoisins } from '../api/annonce';
import type { Parcel } from '../api/cadastre';
import { analyserVues, orientationRue, type Prise } from '../geo/streetView';
import { contexte, interetVue, type RepereVoisin } from '../geo/voisinage';
import { indiceScene, lireScene, choisirPhoto, retirerPhoto, maximumPhotos, type Album, type Reference } from '../geo/scenePhoto';
import { ApercuFacade } from './ApercuFacade';
import { proposerFacade, suggestion, type Facade } from '../geo/facade';
import { ReleveFacade } from './ReleveFacade';
import { analyserToit, comparerToit } from '../geo/toiture';
import { comparaisonPhoto, communs } from '../geo/indicesPhoto';
import { lireDetails, signature, scoresPrincipaux } from '../geo/signature';
import type { PlanBati } from '../geo/planBati';
import type { LngLat } from '../geo/geometry';
import { Button, Card, Note, Source, useUI } from './ui';

const vision = requireOptionalNativeModule<{
  photo(): Promise<Reference | null>;
  modelePresent?(): Promise<boolean>;
  installerModele?(): Promise<boolean>;
  retirerModele?(): Promise<boolean>;
  indicesVisuels?(jpeg:string): Promise<Record<string,number>>;
  vueRue(url:string): Promise<Reference>;
}>('LectureDpe');

async function enrichir(photo:Reference):Promise<Reference> {
  if (!vision?.indicesVisuels || !photo.jpeg || photo.indice!==undefined) return photo;
  const scores=await vision.indicesVisuels(photo.jpeg);
  const principaux=scoresPrincipaux(scores);
  const indice=indiceScene(principaux), toiture=analyserToit(principaux);
  const details=lireDetails(scores,indice,!!(toiture.materiau||toiture.silhouette));
  return {...photo,indice,toiture,details,abords:lireAbords(scores)};
}

type Props = { parcel:Parcel; plan:PlanBati|null; secondaire:number|null; point: LngLat|null; album:Album; update:(v:Album)=>void };
export function PhotoCompare({parcel,point,album,update,secondaire,plan}: Props) {
  const couverture=plan?.couverture ?? [];
  const [prises,setPrises]=useState<Prise<Reference>[]>([]);
  const [index,setIndex]=useState(0);
  const [voirie,setVoirie]=useState<Voirie|null|'erreur'>();
  const [voisins,setVoisins]=useState<RepereVoisin[]|null>();
  const requete=useRef<AbortController|null>(null);
  const street=prises[index]?.photo, vue=prises[index]?.scene, rue=vue?.facade;
  const setRue=(facade:Facade)=>setPrises(old=>old.map((v,i)=>i===index?{...v,scene:{...v.scene,facade}}:v));
  const effacerVues=()=>{
    requete.current?.abort();
    setPrises([]);
    setIndex(0);
    setVoisins(undefined);
    setVoirie(undefined);
  };
  const [developpe,setDeveloppe]=useState(false);
  const reference = album.photos[album.position];
  const change = (photo: Reference) => update({...album,
    photos:album.photos.map((v,i)=>i===album.position ? photo : v)});
  const ui = useUI();
  const mounted = useRef(false);
  const [installe, setInstalle] = useState<boolean|null>(null);
  const [operation, setOperation] = useState('');
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    mounted.current = true;
    vision?.modelePresent?.().then(v=>{ if (mounted.current) setInstalle(v); }).catch(()=>{});
    return () => { mounted.current = false; requete.current?.abort(); };
  }, []);
  const [busy, setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const estimation=suggestion(reference?.facade,rue);
  const abords=reference?comparerAbords(reference,vue,prises.filter((_,i)=>i!==index).map(p=>p.scene)):[];
  const lignes=signature(album.photos,album.position,vue,plan);
  if (!vision?.photo || !vision.vueRue || !point) return null;
  const afficher = (nouvelAlbum:Album) => {
    if (!nouvelAlbum.photos.length) {
      effacerVues();
    }
    setDeveloppe(false);
    setErreur('');
    setMessage('');
    update(nouvelAlbum);
  };
  const compare = async (choose:boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const ref = choose ? await vision.photo() : reference;
      if (!ref || !mounted.current) return;
      if (choose) {
        const {ouvertures,...photo}=ref;
        let ajout:Reference={...photo,facade:proposerFacade(ouvertures)};
        let echec=false;
        if (installe && !album.photos.some(p=>p.jpeg===photo.jpeg)) {
          setOperation('Analyse locale…');
          try { ajout=await enrichir(ajout); } catch { echec=true; }
        }
        if (!mounted.current) return;
        afficher(choisirPhoto(album,ajout));
        if (echec) setErreur('Analyse complémentaire indisponible. Les repères restent accessibles.');
        return;
      }
      setErreur('');
      setMessage('');
      effacerVues();

      const cible=plan?.cible ?? point;
      const ctrl=new AbortController();
      requete.current=ctrl;
      voirieProche(cible,ctrl.signal).catch(()=>'erreur' as const).then(v=>{
        if (mounted.current && !ctrl.signal.aborted) setVoirie(v);
      });
      batimentsVoisins(cible,parcel,ctrl.signal).catch(()=>null).then(v=>{
        if (mounted.current && !ctrl.signal.aborted) setVoisins(v);
      });
      setOperation('Recherche des angles de vue…');
      const vues=await anglesRue(cible,!!street);
      if (!mounted.current) return;
      if (!vues.length) {
        setMessage('Aucun angle Panoramax exploitable à proximité. Vous pouvez vérifier dans Street View.');
        return;
      }
      let n=0;
      const resultats=await analyserVues(vues,async photo=>{
        setOperation('Analyse des vues · '+(++n)+' / '+vues.length);
        const scene=await vision.vueRue(photo.thumb);
        const facade=proposerFacade(scene.ouvertures);
        const detail=installe && mounted.current ? await enrichir(scene).catch(()=>scene) : scene;
        return {jpeg:'',labels:detail.labels,facade,abords:detail.abords,details:detail.details,toiture:detail.toiture,indice:detail.indice};
      },interetVue,()=>mounted.current && !ctrl.signal.aborted,v=>setPrises([v]));
      if (!mounted.current || ctrl.signal.aborted) return;
      setPrises(resultats);
      if (!resultats.length) setMessage('Les vues sélectionnées sont indisponibles. Réessayez ou consultez Street View.');
      else if (resultats.length<vues.length) setMessage('Certaines vues sont indisponibles. Les autres restent consultables.');
    } catch {
      if (mounted.current) setMessage('Analyse indisponible. Vérifiez les images ou essayez une autre photo.');
    } finally { if (mounted.current) { setBusy(false); setOperation(''); } }
  };
  const analyser = async (retrait=false) => {
    if (!reference || busy || !vision.indicesVisuels || !vision.installerModele || !vision.retirerModele) return;
    setBusy(true);
    setErreur('');
    try {
      if (retrait) {
        setOperation('Suppression…');
        await vision.retirerModele();
        if (mounted.current) {
          setInstalle(false);
          setPrises(old=>old.map(v=>({...v,scene:{jpeg:'',labels:v.scene.labels,facade:v.scene.facade}})));
          update({...album,photos:album.photos.map(({jpeg,labels,facade})=>({jpeg,labels,facade}))});
        }
        return;
      }
      if (!installe) {
        setOperation('Téléchargement du modèle…');
        await vision.installerModele();
        if (!mounted.current) return;
        setInstalle(true);
      }
      const photos=[...album.photos];
      let erreurs=0;
      for (let i=0;i<photos.length;i++) {
        if (!mounted.current) return;
        if (photos[i].indice!==undefined) continue;
        setOperation('Analyse locale · '+(i+1)+' / '+photos.length);
        try { photos[i]=await enrichir(photos[i]); } catch { erreurs++; }
      }
      if (mounted.current) {
        update({...album,photos});
        if (erreurs) setErreur('Certaines vues n’ont pas pu être analysées.');
      }
    } catch {
      if (mounted.current) setErreur(retrait ? 'Suppression impossible.' : installe
        ? 'Analyse indisponible sur cet appareil. Vérifiez la mémoire disponible.'
        : 'Téléchargement ou analyse impossible. Vérifiez le réseau et l’espace libre.');
      const etat = await vision.modelePresent?.().catch(()=>null);
      if (mounted.current) setInstalle(etat ?? null);
    } finally {
      if (mounted.current) { setOperation(''); setBusy(false); }
    }
  };
  if (!reference && !busy && !message) return <>
    <Button title="Choisir une photo de l’annonce" variant="secondary" onPress={()=>compare(true)}/>
    <Source>Cadrez une seule façade. Les ouvertures sont recherchées automatiquement. Votre photo reste sur le téléphone. La comparaison recherche jusqu’à trois vues Panoramax ainsi que la voirie et le bâti voisins auprès de l’IGN.</Source>
  </>;
  return <Card style={{gap:9}}>
    <Text style={ui.h2}>Comparaison photo · bêta</Text>
    {album.photos.length > 1 && <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8}}>
      <Button title="Précédente" variant="secondary" disabled={busy || album.position===0}
        onPress={()=>afficher({...album,position:album.position-1})}/>
      <Text style={ui.sub}>{album.position+1} / {album.photos.length}</Text>
      <Button title="Suivante" variant="secondary" disabled={busy || album.position===album.photos.length-1}
        onPress={()=>afficher({...album,position:album.position+1})}/>
    </View>}
    {reference && <View style={{flexDirection:'row',gap:8}}>
      <View style={{flex:1,gap:5}}>
        <ApercuFacade key={album.position} label="Photo choisie" uri={'data:image/jpeg;base64,'+reference.jpeg} facade={reference.facade}/>
        <Text style={ui.sub}>Annonce</Text>
      </View>
      {street && <View style={{flex:1,gap:5}}>
        <ApercuFacade key={street.id} label="Vue des environs" uri={street.thumb} facade={rue}/>
        <Text style={ui.sub}>À {street.distance} m du point{street.date?' · '+street.date:''}</Text>
        <Text accessibilityRole="link" style={[ui.sub,{textDecorationLine:'underline'}]} onPress={()=>Linking.openURL(street.lien).catch(()=>setMessage('Ouverture impossible.'))}>© {street.auteur || 'Panoramax'} · {street.licence || 'Voir la licence'} ↗</Text>
      </View>}
    </View>}
    {street && <View style={{gap:6}}>
      {prises.length>1 && <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
        {prises.map((prise,i)=><Button key={prise.photo.id} title={'Vue '+(i+1)+' · '+prise.photo.distance+' m'}
          variant={i===index?'primary':'secondary'} disabled={busy || i===index}
          onPress={()=>{setIndex(i);setDeveloppe(false);}}/>)}
      </View>}
      <Source>{orientationRue(street)}{prises[index].qualite>=8?' · ouvertures détectées':''}</Source>
    </View>}
    {abords.length>0 && <View style={{gap:4}}>
      <Text style={ui.h2}>Abords possibles</Text>
      {abords.map(l=><Text key={l} style={ui.sub}>{l}</Text>)}
      <Source>Les éléments masqués ou hors cadre peuvent manquer.</Source>
    </View>}
    {(street || voisins!==undefined || voirie!==undefined) && <View style={{gap:6}}>
      <Text style={ui.h2}>Environnement à 40 m · IGN</Text>
      {voirie && voirie!=='erreur' ? <Text style={ui.sub}>{decrireVoirie(voirie)}</Text>
        : <Source>{voirie===undefined?'Recherche de la voirie…':voirie===null?'Axe routier non identifié.':'Voirie indisponible ou incomplète.'}</Source>}
      {voisins?.length ? <>
        <Text style={ui.sub}>{voisins.length} bâtiment{voisins.length>1?'s voisins relevés':' voisin relevé'} hors parcelle</Text>
        {contexte(street,voisins).map((ligne,i)=><Text key={voisins[i].id} style={ui.sub}>{ligne}</Text>)}
        <Source>Trois voisins au maximum sont détaillés. Positions estimées depuis {plan?.cible?'la maison':'le point de référence'}. Leur visibilité reste à vérifier.</Source>
      </> : <Source>{voisins===undefined?'Recherche en cours…':voisins===null?'Données indisponibles ou incomplètes.':'Aucun bâtiment voisin identifié dans les données retenues.'}</Source>}
    </View>}
    {!!operation && <Text accessibilityLiveRegion="polite" style={ui.sub}>{operation}</Text>}
    {reference && lignes.length>0 && <View style={{gap:5}}>
      <Text style={ui.h2}>Signature architecturale</Text>
      <Source>Hypothèses sur la vue sélectionnée et les équipements de l’album. Gauche et droite se lisent sur la photo.</Source>
      {lignes.slice(0,developpe?lignes.length:3).map(l=><Text key={l} style={ui.sub}>{l}</Text>)}
      {lignes.length>3 && <Button variant="secondary" title={developpe?'Réduire':'Voir les autres indices ('+(lignes.length-3)+')'} onPress={()=>setDeveloppe(!developpe)}/>}
    </View>}
    {reference && street && <View style={busy?{display:'none'}:undefined}>
      <Note>{estimation ?? 'Comparaison automatique incertaine. Vérifiez les repères si nécessaire.'}</Note>
      <ReleveFacade rueReleve={rue} modifier={setRue} key={street.id} jpeg={reference.jpeg} rue={street.thumb}
        annonce={reference.facade} memoriser={facade=>change({...reference,facade})}/>
    </View>}
    {street && vue && reference && !busy && (communs(reference.labels,vue.labels).length>0 || (!abords.length && (!rue || !reference.facade))) &&
      <Note>{comparaisonPhoto(reference.labels,vue.labels)}</Note>}
    {!!message && <Note>{message}</Note>}
    <Source>La comparaison utilise les coordonnées du bien auprès de Panoramax et de l’IGN. Panoramax peut montrer une maison voisine. Les indices ne modifient pas le classement.</Source>
    {!operation && (busy || reference) && <Button disabled={busy} title={busy?'Chargement…':street?'Actualiser la vue Panoramax':'Comparer avec Panoramax'} onPress={()=>compare(false)}/>}
    {reference && installe !== null && <View style={{gap:7}}>
      <Text style={ui.h2}>Autres indices · optionnel</Text>
      {reference.indice !== undefined && (reference.indice || (!reference.toiture?.materiau && !reference.toiture?.silhouette)) &&
        <Note>{lireScene(reference.indice,secondaire,reference.choix)}</Note>}
      {reference.toiture && (reference.toiture.materiau || reference.toiture.silhouette) && !busy &&
        <View style={{gap:6}}>
          <Text style={ui.sub}>Hypothèse de toiture · {[reference.toiture.silhouette,reference.toiture.materiau].filter(Boolean).join(' · ')}</Text>
          <Source>Vérifiez que le toit du bien est visible au centre de la photo.</Source>
          {reference.toiture.materiau && (reference.confirme===undefined ? <>
            <Button title="Je confirme le matériau" onPress={()=>change({...reference,confirme:true})}/>
            <Button title="Écarter le matériau" variant="secondary" onPress={()=>change({...reference,confirme:false})}/>
          </> : <>
            {reference.confirme && <Note>{comparerToit(reference.toiture.materiau,couverture)}</Note>}
            <Button title="Revoir le matériau" variant="secondary" onPress={()=>change({...reference,confirme:undefined})}/>
          </>)}
        </View>}
      {(reference.indice==='garage' || reference.indice==='abri') && !busy &&
        (reference.choix
          ? <Button title="Modifier mon observation" variant="secondary" onPress={()=>change({...reference,choix:undefined})}/>
          : <>
            <Button title="Je vois un garage fermé" variant="secondary" onPress={()=>change({...reference,choix:'garage'})}/>
            <Button title="Je vois un abri ouvert" variant="secondary" onPress={()=>change({...reference,choix:'ouvert'})}/>
            <Button title="Écarter cet indice" variant="secondary" onPress={()=>change({...reference,choix:'incertain'})}/>
          </>)}
      {!installe && <Source>Option locale · 89 Mo depuis Hugging Face. Après installation, analyse automatique de l’album et des vues Panoramax demandées. Android peut vider son cache.</Source>}
      {!!erreur && <Note>{erreur}</Note>}
      {!busy && (!installe || album.photos.some(p=>p.indice===undefined)) &&
        <Button title={installe?'Compléter l’analyse de l’album':'Télécharger et analyser · 89 Mo'} onPress={()=>analyser()}/>}
      {installe && !busy && <Button title="Supprimer le modèle de 89 Mo" variant="secondary" onPress={()=>analyser(true)}/>}
      <Source>Les côtés sont examinés si un équipement est repéré au centre. Une absence de détection ne permet pas d’exclure un équipement.</Source>
    </View>}
    {!busy && album.photos.length < maximumPhotos && <Button variant="secondary" title={reference?'Ajouter une photo':'Réessayer'} onPress={()=>compare(true)}/>}
    {!busy && reference && <Button variant="secondary" title="Effacer cette photo" onPress={()=>afficher(retirerPhoto(album))}/>}
    {!busy && album.photos.length>1 && <Button variant="secondary" title="Effacer toutes les photos"
      onPress={()=>afficher({photos:[],position:0})}/>}
  </Card>;
}
