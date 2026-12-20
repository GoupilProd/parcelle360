import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Text, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { photoVers, type PhotoRue } from '../api/panoramax';
import { communs } from '../geo/indicesPhoto';
import type { LngLat } from '../geo/geometry';
import { Button, Card, Note, Source, useUI } from './ui';

export type Reference = { jpeg:string; labels:string[] };
const vision = requireOptionalNativeModule<{
  photo(): Promise<Reference | null>;
  vueRue(url:string): Promise<Reference>;
}>('LectureDpe');

type Props = { point: LngLat|null; reference: Reference|null; change: (v:Reference|null)=>void };
export function PhotoCompare({point,reference,change}: Props) {
  const ui = useUI();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [busy, setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [street,setStreet] = useState<PhotoRue|null>(null);
  if (!vision?.photo || !vision.vueRue || !point) return null;
  const compare = async (choose:boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const ref = choose ? await vision.photo() : reference;
      if (!ref || !mounted.current) return;
      change(ref);
      setMessage('');
      setStreet(null);
      const photo = await photoVers(point);
      if (!mounted.current) return;
      if (!photo) {
        setMessage('Aucune photo Panoramax à proximité. Vous pouvez vérifier la façade dans Street View.');
        return;
      }
      setStreet(photo);
      const scene = await vision.vueRue(photo.thumb);
      const shared = communs(ref.labels, scene.labels);
      setMessage(shared.length ? 'Éléments en commun détectés par l’IA · ' + shared.join(', ') :
        'Aucun indice commun détecté. L’angle de vue ou la végétation peuvent masquer la façade.');
    } catch {
      setMessage('Analyse indisponible. Vérifiez les images ou essayez une autre photo.');
    } finally { setBusy(false); }
  };
  if (!reference && !busy && !message) return <>
    <Button title="Comparer avec une photo de l’annonce" variant="secondary" onPress={()=>compare(true)}/>
    <Source>Choisissez une photo extérieure. L’IA la compare sur ce téléphone avec une vue Panoramax. Votre photo reste sur l’appareil.</Source>
  </>;
  return <Card style={{gap:9}}>
    <Text style={ui.h2}>Comparaison photo · bêta</Text>
    {reference && <View style={{flexDirection:'row',gap:8}}>
      <View style={{flex:1,gap:5}}>
        <Image accessibilityLabel="Photo choisie" source={{uri:'data:image/jpeg;base64,'+reference.jpeg}} style={{width:'100%',height:144,borderRadius:6}} resizeMode="contain"/>
        <Text style={ui.sub}>Annonce</Text>
      </View>
      {street && <View style={{flex:1,gap:5}}>
        <Image accessibilityLabel="Vue des environs" source={{uri:street.thumb}} style={{width:'100%',height:144,borderRadius:6}} resizeMode="contain"/>
        <Text style={ui.sub}>À {street.distance} m du point{street.date?' · '+street.date:''}</Text>
        <Text accessibilityRole="link" style={[ui.sub,{textDecorationLine:'underline'}]} onPress={()=>Linking.openURL(street.lien).catch(()=>setMessage('Ouverture impossible.'))}>© {street.auteur || 'Panoramax'} · {street.licence || 'Voir la licence'} ↗</Text>
      </View>}
    </View>}
    {!!message && <Note>{message}</Note>}
    <Source>La vue peut montrer une maison voisine. Comparez les ouvertures, la toiture et la clôture. Ces indices ne changent pas le classement.</Source>
    {(busy || reference) && <Button disabled={busy} title={busy?'Analyse en cours…':'Comparer cette parcelle'} onPress={()=>compare(false)}/>}
    {!busy && <Button variant="secondary" title={reference?'Changer la photo':'Réessayer'} onPress={()=>compare(true)}/>}
    {!busy && reference && <Button variant="secondary" title="Effacer ma photo" onPress={()=>{change(null);setStreet(null);setMessage('');}}/>}
  </Card>;
}
