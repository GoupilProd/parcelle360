import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { Text } from './Texte';
import type { Candidate } from '../api/annonce';
import { parcelLabel } from '../api/cadastre';
import { anglesRue } from '../api/panoramax';
import { decrireRue,vision } from '../api/visionPhoto';
import { pointOnSurface } from '../geo/geometry';
import { examiner,limiteVisuelle,rapprocher,type Dossiers } from '../geo/rapprochement';
import type { Reference } from '../geo/scenePhoto';
import { Button,Card,Source,useUI } from './ui';

type Props={publishedId:string|null;liste:Candidate[];photos:Reference[];ouvrir:(index:number)=>void;partiel:boolean};

export function SynthesePistes({publishedId,liste,photos,ouvrir,partiel}:Props) {
  const ui=useUI();
  const [visible,montrer]=useState(photos.length>0);
  const [dossiers,actualiser]=useState<Dossiers>(new Map());
  const [etape,progression]=useState(0);
  const [erreur,signaler]=useState('');
  const [detail,choisir]=useState('');
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current++;},[]);
  const n=Math.min(limiteVisuelle,liste.length);
  const annuler=()=>{generation.current++;progression(0);};
  const lancer=async()=>{
    if (etape) return;
    const numero=++generation.current;
    const actif=()=>numero===generation.current;
    progression(1);
    signaler('');
    try {
      const installe=await vision?.modelePresent?.().catch(()=>false);
      const resultat=await examiner(liste,c=>{
        const pt=c.plan?.cible??pointOnSurface(c.parcel.geometry);
        return pt?anglesRue(pt):Promise.resolve([]);
      },v=>decrireRue(v.thumb,!!installe,actif),actif,progression);
      if (actif() && resultat) {
        actualiser(resultat);
        choisir('');
      }
    } catch {
      if (actif()) signaler('Comparaison interrompue. La synthèse précédente reste affichée.');
    } finally { if (actif()) progression(0); }
  };
  if (!visible) return <Button variant="secondary" title="Synthèse des meilleures pistes" onPress={()=>montrer(true)}/>;
  const lignes=rapprocher(liste,photos,dossiers,publishedId);
  const avecVues=lignes.filter(l=>l.vue).length;
  const modifie=lignes.some((l,i)=>i!==l.i);
  const lacunes=lignes.filter(l=>l.statut==='partiel'||l.statut==='erreur').length;
  const egalite=lignes.length>3 && lignes[2].c.score+lignes[2].bonus===lignes[3].c.score+lignes[3].bonus;
  return <Card style={{gap:9}}>
    <Text style={ui.h2}>Pistes à examiner · expérimental</Text>
    <Source>{partiel?'Recherche partielle. ':''}Jusqu’à trois pistes parmi {liste.length}. La galerie garde son ordre initial.</Source>
    {!photos.length ? <Source>Ajoutez une photo de l’annonce dans la galerie pour croiser ces résultats avec les vues de rue.</Source> :
      vision?.vueRue && <>
        <Source>Panoramax reçoit les coordonnées des {n} premières pistes. Jusqu’à deux vues par piste. Les photos de l’album restent sur le téléphone.</Source>
        {etape>0 ? <>
          <Text accessibilityLiveRegion="polite" style={ui.sub}>Comparaison en cours · {etape} / {n}</Text>
          <Button title="Arrêter la comparaison" variant="secondary" onPress={annuler}/>
        </> : <Button title={dossiers.size?'Relancer la comparaison':'Comparer avec mon album'} onPress={lancer}/>}
      </>}
    {!!erreur && <Source>{erreur}</Source>}
    {!!dossiers.size && <Source>{avecVues} sur {dossiers.size} avec une vue de rue. {modifie?'Les indices visuels changent cet ordre provisoire.':'Ordre initial conservé.'}</Source>}
    {lacunes>0 && <Source>Des vues n’ont pas pu être analysées. Le départage est suspendu pour les pistes proches concernées.</Source>}
    {lignes.slice(0,3).map(l=>{
      const id=l.c.parcel.idu, v=l.vue;
      const egal=l.egalite>1;
      const rang=lignes.findIndex(r=>r.c.score+r.bonus===l.c.score+l.bonus)+1;
      return <View key={id} style={{gap:5}}>
        <Text style={ui.h2}>{rang}. {parcelLabel(l.c.parcel)}{egal?' · ex æquo ('+l.egalite+')':''}</Text>
        {publishedId===id && <Source>Adresse publiée dans le contour de cette parcelle.</Source>}
        <Text style={ui.sub}>{l.accords.length?'Concordances · '+l.accords.join(', '):'Aucun critère concordant renseigné'}</Text>
        {!!l.verifier.length && <Text style={ui.sub}>À vérifier · {l.verifier.join(', ')}</Text>}
        {!!l.contexte.length && <Source>{l.contexte.join('. ')}</Source>}
        {v ? <>
          <Text style={ui.sub}>{v.communs.length?'Photo '+v.numero+' · '+v.communs.join(', '):'Aucun rapprochement visuel net.'}</Text>
          <Source>{v.commun?'Vue partagée entre plusieurs pistes.':l.bonus?'Disposition des fenêtres et autre indice concordants. Départage provisoire.':
            !v.exploitable?'Angle ou ouvertures insuffisants pour départager.':
            v.appui?'Concordance visuelle, mais les conditions de départage ne sont pas réunies.':
            v.ecarts.length?'Les photos présentent des différences.':'Il manque un second indice distinctif.'}</Source>
        </> : !!dossiers.size && <Source>{l.statut==='absent'?'Aucune vue disponible.':l.statut==='erreur'?'Analyse de rue indisponible.':'Piste hors du lot visuel.'}</Source>}
        {detail===id && <>
          {l.c.criteres.map((k,j)=><Text key={j} style={ui.sub}>{k.nom} · {k.detail}</Text>)}
          {l.inconnus.length>0 && <Source>Données manquantes · {l.inconnus.join(', ')}</Source>}
          {l.bonus>0 && <Source>Le bonus de trois points est expérimental. Il ne représente pas une probabilité.</Source>}
          {!!v?.ecarts.length && <Source>{v.ecarts.join(' · ')}</Source>}
          {v && <Text accessibilityRole="link" style={[ui.sub,{textDecorationLine:'underline'}]}
            onPress={()=>Linking.openURL(v.photo.lien).catch(()=>signaler('Ouverture impossible.'))}>
            Panoramax · {v.photo.distance} m · {v.photo.date??'date inconnue'} · © {v.photo.auteur??'contributeur'} · {v.photo.licence??'voir licence'} ↗
          </Text>}
        </>}
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
          <Button variant="secondary" title={detail===id?'Réduire':'Pourquoi ?'} onPress={()=>choisir(detail===id?'':id)}/>
          <Button title="Voir la piste" variant="secondary" onPress={()=>{annuler();montrer(false);ouvrir(l.i);}}/>
        </View>
      </View>;
    })}
    {(egalite || lignes.slice(0,3).some(l=>l.tronque)) && <Source>D’autres pistes de même score peuvent rester hors de cette sélection.</Source>}
    <Button title="Replier la synthèse" variant="secondary" onPress={()=>{annuler();montrer(false);}}/>
  </Card>;
}
