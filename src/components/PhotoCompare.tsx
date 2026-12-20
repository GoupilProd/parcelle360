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

type Props = { couverture:string[]; secondaire:number|null; point: LngLat|null; album:Album; update:(v:Album)=>void };
export function PhotoCompare({point,album,update,secondaire,couverture}: Props) {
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
  if (!vision?.photo || !vision.vueRue || !point) return null;
  const afficher = (nouvelAlbum:Album) => {
    setStreet(null);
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
        afficher(choisirPhoto(album,{...photo,facade:proposerFacade(ouvertures)}));
        return;
      }
      setErreur('');
      setMessage('');
      setStreet(null);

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
        const indices=communs(ref.labels,scene.labels);
        setMessage(indices.length || !facade || !ref.facade ? comparaisonPhoto(ref.labels,scene.labels) : '');
      }
    } catch {
      setMessage('Analyse indisponible. Vérifiez les images ou essayez une autre photo.');
    } finally { if (mounted.current) setBusy(false); }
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
      setOperation('Analyse sur le téléphone…');
      const scores = await vision.indicesVisuels(reference.jpeg);
      if (mounted.current) change({...reference,indice:indiceScene(scores),toiture:analyserToit(scores),confirme:undefined,choix:undefined});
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
    {reference && street && <View style={busy?{display:'none'}:undefined}>
      <Note>{estimation ?? 'Comparaison automatique incertaine. Vérifiez les repères si nécessaire.'}</Note>
      <ReleveFacade rueReleve={rue} modifier={setRue} key={street.id} jpeg={reference.jpeg} rue={street.thumb}
        annonce={reference.facade} memoriser={facade=>change({...reference,facade})}/>
    </View>}
    {!!message && <Note>{message}</Note>}
    <Source>Panoramax peut montrer une maison voisine. Les indices ne modifient pas le classement.</Source>
    {!operation && (busy || reference) && <Button disabled={busy} title={busy?'Chargement…':'Comparer avec Panoramax'} onPress={()=>compare(false)}/>}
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
      {!installe && <Source>Option locale · 89 Mo depuis Hugging Face. Seul le modèle est téléchargé. Android peut vider son cache.</Source>}
      {!!erreur && <Note>{erreur}</Note>}
      {!!operation && <Text accessibilityLiveRegion="polite" style={ui.sub}>{operation}</Text>}
      {!busy && (!installe || reference.indice === undefined) &&
        <Button title={installe?'Analyser le centre de la photo':'Télécharger et analyser · 89 Mo'} onPress={()=>analyser()}/>}
      {installe && !busy && <Button title="Supprimer le modèle de 89 Mo" variant="secondary" onPress={()=>analyser(true)}/>}
      <Source>Les indices concernent le centre de l’image. Une absence de détection ne permet pas d’exclure un équipement.</Source>
    </View>}
    {!busy && album.photos.length < maximumPhotos && <Button variant="secondary" title={reference?'Ajouter une photo':'Réessayer'} onPress={()=>compare(true)}/>}
    {!busy && reference && <Button variant="secondary" title="Effacer cette photo" onPress={()=>afficher(retirerPhoto(album))}/>}
    {!busy && album.photos.length>1 && <Button variant="secondary" title="Effacer toutes les photos"
      onPress={()=>afficher({photos:[],position:0})}/>}
  </Card>;
}
