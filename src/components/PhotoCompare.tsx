import { useEffect, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { photoVers, type PhotoRue } from '../api/panoramax';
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
  return {...photo,indice,toiture,details};
}

type Props = { plan:PlanBati|null; secondaire:number|null; point: LngLat|null; album:Album; update:(v:Album)=>void };
export function PhotoCompare({point,album,update,secondaire,plan}: Props) {
  const couverture=plan?.couverture ?? [];
  const [vue,setVue]=useState<Reference>();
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
    return () => { mounted.current = false; };
  }, []);
  const [busy, setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [rue,setRue] = useState<Facade>();
  const estimation=suggestion(reference?.facade,rue);
  const [street,setStreet] = useState<PhotoRue|null>(null);
  const lignes=signature(album.photos,album.position,street && vue?{...vue,facade:rue}:undefined,plan);
  if (!vision?.photo || !vision.vueRue || !point) return null;
  const afficher = (nouvelAlbum:Album) => {
    if (!nouvelAlbum.photos.length || !vue) {
      setStreet(null);
      setVue(undefined);
      setRue(undefined);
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
      setStreet(null);
      setVue(undefined);
      setRue(undefined);

      const photo = await photoVers(point);
      if (!mounted.current) return;
      if (!photo) {
        setMessage('Aucune photo Panoramax à proximité. Vous pouvez vérifier la façade dans Street View.');
        return;
      }
      setRue(undefined);
      setStreet(photo);
      const scene = await vision.vueRue(photo.thumb);
      if (mounted.current) {
        const facade=proposerFacade(scene.ouvertures);
        setRue(facade);
        const detail=installe ? await enrichir(scene).catch(()=>scene) : scene;
        if (!mounted.current) return;
        setVue({jpeg:'',labels:detail.labels,details:detail.details,toiture:detail.toiture,indice:detail.indice});
      }
    } catch {
      setMessage('Analyse indisponible. Vérifiez les images ou essayez une autre photo.');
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
          if (vue) setVue({jpeg:'',labels:vue.labels});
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
    <Source>Cadrez une seule façade. Les ouvertures sont recherchées automatiquement. Votre photo reste sur le téléphone. La comparaison avec Panoramax se lance séparément.</Source>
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
        <ApercuFacade label="Vue des environs" uri={street.thumb} facade={rue}/>
        <Text style={ui.sub}>À {street.distance} m du point{street.date?' · '+street.date:''}</Text>
        <Text accessibilityRole="link" style={[ui.sub,{textDecorationLine:'underline'}]} onPress={()=>Linking.openURL(street.lien).catch(()=>setMessage('Ouverture impossible.'))}>© {street.auteur || 'Panoramax'} · {street.licence || 'Voir la licence'} ↗</Text>
      </View>}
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
    {street && vue && reference && !busy && (communs(reference.labels,vue.labels).length>0 || !rue || !reference.facade) &&
      <Note>{comparaisonPhoto(reference.labels,vue.labels)}</Note>}
    {!!message && <Note>{message}</Note>}
    <Source>Panoramax peut montrer une maison voisine. Les indices ne modifient pas le classement.</Source>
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
