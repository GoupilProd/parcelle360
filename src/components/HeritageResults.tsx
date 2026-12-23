// Résultats d'une recherche par annonce : toutes les pistes sur le plan, une piste en détail, ou deux côte à côte.
import { type ComponentRef, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from './Texte';
import type { Album } from '../geo/scenePhoto';
import { ApercuBati } from './PlanBati';
import { SynthesePistes } from './SynthesePistes';
import { PhotoCompare } from './PhotoCompare';
import { Jauge, Pli } from './Annonce';
import { PanneauTirable } from './PanneauTirable';
import { PlanPistes } from './PlanPistes';
import { ARRETS, type Arret } from '../geo/panneau';
import type { Annonce } from '../geo/annonceIndices';
import type { Candidate, Commune, Recherche } from '../api/annonce';
import { parcelLabel, type Parcel } from '../api/cadastre';
import { photoVers, type PhotoRue as Photo } from '../api/panoramax';
import { pointOnSurface, type LngLat } from '../geo/geometry';
import { autreIndice, surface } from '../geo/heritage';
import { departage, lignesComparaison, resumeCriteres, type Ligne } from '../geo/pistes';
import { useFavorites } from '../state/favorites';
import { chiffres } from '../theme';
import { useTheme } from '../ThemeProvider';
import { useRetour } from '../state/retour';
import { useBottomScroll } from './BottomScroll';
import { IconBack, IconHeart } from './icons';
import { echelleParcelle, ParcelShape } from './ParcelShape';
import { PhotoRue } from './PhotoRue';
import { PlanHeritage } from './PlanHeritage';
import { Button, Note, Source, useUI } from './ui';

const row = { flexDirection: 'row', alignItems: 'center', gap: 12 } as const;
const refOf = (item: Candidate) => parcelLabel(item.parcel);

function Thumbnail({item,large=false}: {item:Candidate;large?:boolean}) {
  const [photo,setPhoto] = useState<Photo|null>(null);
  const {colors:c} = useTheme();
  useEffect(()=>{
    let active=true;
    const point=pointOnSurface(item.parcel.geometry);
    if(point) photoVers(point).then(p=>{if(active)setPhoto(p);}).catch(()=>{});
    return ()=>{active=false;};
  },[item]);
  return <View style={{height:large?142:66,alignItems:'center',justifyContent:'center',overflow:'hidden',backgroundColor:c.parcelBackground}}>
    {photo ? <>
      <Image source={{uri:photo.thumb}} style={{width:'100%',height:'100%'}} resizeMode="cover" onError={()=>setPhoto(null)} />
      <Text numberOfLines={2} style={{position:'absolute',bottom:0,left:0,right:0,color:'#fff',backgroundColor:'rgba(0,0,0,.7)',fontSize:10,padding:2}}>
        © {photo.auteur || 'Panoramax'} {photo.licence || ''}
      </Text>
    </> : <ParcelShape parcel={item.parcel.geometry} width={large?135:88} height={large?130:62} padding={9}/>}
  </View>;
}

function Carre({ label, onPress, children, disabled }: { label: string; onPress: () => void; children: ReactNode; disabled?: boolean }) {
  const { colors: c } = useTheme();
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
    style={{ width: 48, height: 48, borderRadius: 8, borderWidth: 2, borderColor: c.borderStrong, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}>{children}</Pressable>;
}

function Etat({ etat }: { etat: Ligne['etat'] }) {
  const { colors: c } = useTheme();
  if (etat === 'inconnu') return <View style={{ width: 18 }} />;
  const ok = etat === 'proche';
  return <Svg width={18} height={18} viewBox="0 0 17 17" fill="none" stroke={ok ? c.text : c.textMuted} strokeWidth={ok ? 3 : 2} accessible={false}>
    <Path d={ok ? 'M2 9l4.500 4.500L15 3.500' : 'M2 6h13M2 11h13M12 1L5 16'} />
  </Svg>;
}

// Une ligne par critère : la valeur de l'annonce, puis celle de chaque piste avec son état.
function Tableau({ colonnes, annonce }: { colonnes: { titre: string; lignes: Ligne[] }[]; annonce: Annonce }) {
  const { colors: c } = useTheme();
  const noms = [...new Set(colonnes.flatMap((x) => x.lignes.map((l) => l.nom)))];
  const cellule = { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5, minWidth: 0 } as const;
  const entete = { flex: 1, textAlign: 'right', fontSize: 15, fontWeight: '600', color: c.text } as const;
  const dit = { proche: 'compatible', a_verifier: 'différent', inconnu: 'non évalué' };
  return <View>
    <View style={{ flexDirection: 'row', gap: 6, paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: c.borderStrong }}>
      <View style={{ flex: 1.1 }} /><Text style={entete}>Annonce</Text>
      {colonnes.map((x) => <Text key={x.titre} style={entete}>{x.titre}</Text>)}
    </View>
    {noms.map((nom) => {
      const lignes = colonnes.map((x) => x.lignes.find((l) => l.nom === nom));
      const lu = lignes.find((l) => l?.annonce)?.annonce ?? null;
      return <View key={nom} accessible accessibilityLabel={nom + ', annonce ' + (lu ?? 'non précisé') + ', ' + lignes.map((l, i) => colonnes[i].titre + ' ' + (l?.valeur ?? 'donnée absente') + ' ' + dit[l?.etat ?? 'inconnu']).join(', ')}
        style={{ flexDirection: 'row', gap: 6, minHeight: 46, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Text style={{ flex: 1.1, fontSize: 16, color: c.text }}>{nom}</Text>
        <Text style={{ flex: 1, textAlign: 'right', fontSize: 17, fontWeight: '700', color: c.text }} numberOfLines={1} adjustsFontSizeToFit>{lu ?? '—'}</Text>
        {lignes.map((l, i) => <View key={colonnes[i].titre} style={cellule}>
          <Text style={{ flexShrink: 1, fontSize: 17, fontWeight: l?.etat === 'proche' ? '700' : '400', color: l?.etat === 'proche' ? c.text : c.textMuted }} numberOfLines={1} adjustsFontSizeToFit>{l?.valeur ?? '—'}</Text>
          <Etat etat={l?.etat ?? 'inconnu'} />
        </View>)}
      </View>;
    })}
    <Text style={{ paddingTop: 8, fontSize: 15, lineHeight: 21, color: c.textMuted }}>Lettres du diagnostic : énergie (DPE) et climat (GES, gaz à effet de serre). Énergie en kWh/m² par an, émissions en kg de CO₂/m² par an.</Text>
  </View>;
}

function Legende() {
  const { colors: c } = useTheme();
  const t = { fontSize: 15, color: c.textMuted } as const;
  const etat = (nom: 'proche' | 'a_verifier' | 'inconnu') => [{ nom: '', etat: nom, detail: '' }];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 4, paddingHorizontal: 11, paddingBottom: 6 }}>
    {([['proche', 'compatible'], ['a_verifier', 'différent'], ['inconnu', 'inconnu']] as const).map(([e, mot]) => <View key={e} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Jauge criteres={etat(e)} size={10} /><Text style={t}>{mot}</Text>
    </View>)}
  </View>;
}

type Props = { actif: boolean; annonce: Annonce; result: Recherche; commune: Commune; onEdit: () => void; onNouvelle: () => void; onPick: (p: Parcel) => void;
  publishedId: string | null; point?: LngLat; address?: string };

export function HeritageResults({ actif, annonce, result, commune, onEdit, onNouvelle, onPick, publishedId, point, address }: Props) {
  const { colors: c } = useTheme();
  const ui = useUI();
  const scroll = useBottomScroll();
  const fav = useFavorites();
  const [vue, setVue] = useState<'liste' | 'piste' | 'comparer'>('liste');
  const [removed, exclude] = useState<string[]>([]);
  const [selected, select] = useState('');
  const [other, compare] = useState('');
  const [choice, retain] = useState('');
  const [zoom, setZoom] = useState<{ rang: number; cle: number } | null>(null);
  const [album, change] = useState<Album>({ photos: [], position: 0 });
  const [largeur, setLargeur] = useState(0);
  const [zone, setZone] = useState<{ l: number; h: number } | null>(null);
  const [arret, setArret] = useState<Arret>('milieu');
  const defile = useRef<ComponentRef<typeof ScrollView>>(null);
  const lignesY = useRef<Record<string, number>>({});
  const { ref: attacher } = scroll;
  const refListe = useCallback((v: ComponentRef<typeof ScrollView> | null) => { defile.current = v; attacher(v); }, [attacher]);
  const retour = useCallback(() => { if (vue === 'liste') onEdit(); else setVue(vue === 'comparer' ? 'piste' : 'liste'); }, [vue, onEdit]);
  useRetour(actif, retour);

  // Le numéro d'une piste reste le même quand d'autres sont écartées.
  const rangs = useMemo(() => new Map(result.candidats.map((v, i) => [v.parcel.idu, i + 1])), [result]);
  const rang = (v: Candidate) => rangs.get(v.parcel.idu) ?? 0;
  const list = useMemo(() => result.candidats.filter((v) => !removed.includes(v.parcel.idu)), [result, removed]);
  const pistes = useMemo(() => list.map((v) => ({ rang: rangs.get(v.parcel.idu) ?? 0, parcel: v.parcel })), [list, rangs]);
  const index = Math.max(0, list.findIndex((v) => v.parcel.idu === selected));
  const active: Candidate | undefined = list[index];
  const second = autreIndice(list.length, index, list.findIndex((v) => v.parcel.idu === other));
  const autre: Candidate | undefined = second < 0 ? undefined : list[second];
  const go = (i: number) => select(list[i].parcel.idu);
  const entete = { ...row, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: c.borderStrong };
  const sources = <View style={{ gap: 6 }}>
    <Source>{result.chargees} parcelles repérées, {result.examinees} examinées en détail, bâti disponible pour {result.batiDisponibles}. {result.diagnostics}</Source>
    <Source>Cadastre et bâti IGN, diagnostics ADEME, vues Google Street View et Panoramax selon disponibilité. Une vue des environs ne confirme pas le bien.</Source>
  </View>;

  if (!active) return <View style={{ padding: 18, gap: 14 }}>
    <Text style={ui.h1} accessibilityRole="header">Aucune piste</Text>
    <Note>{removed.length ? 'Toutes les pistes ont été écartées.' : !result.complete ? 'Recherche incomplète. Réessayez dans quelques instants.' : 'Aucune piste trouvée. Vérifiez la commune et les critères ou élargissez l’écart de surface.'}</Note>
    {!!removed.length && <Button title={'Réafficher les pistes écartées (' + removed.length + ')'} onPress={() => exclude([])} />}
    <Button title="Modifier les critères" variant="secondary" onPress={onEdit} />
    <Button title="Chercher une autre annonce" variant="secondary" onPress={onNouvelle} />
    {sources}
  </View>;

  if (vue === 'liste') return <View style={{ flex: 1 }}>
    <View style={{ ...entete, paddingTop: 6 }}>
      <Carre label="Modifier les critères" onPress={onEdit}><IconBack /></Carre>
      <View style={{ flex: 1 }}>
        <Text style={[ui.h2, { fontSize: 21 }]} accessibilityRole="header">{list.length} piste{list.length > 1 ? 's' : ''}, {commune.nom}</Text>
        <Text style={ui.sub} numberOfLines={2}>{[annonce.terrain ? 'terrain ' + surface(annonce.terrain) : null, annonce.habitable ? 'maison ' + surface(annonce.habitable) : null, !result.complete ? 'analyse partielle' : null].filter(Boolean).join(', ')}</Text>
      </View>
    </View>
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setZone({ l: Math.round(width), h: Math.round(height) }); }}>
    {zone && <>
    <PlanPistes pistes={pistes} choisie={rang(active)} zoom={zoom} largeur={zone.l} hauteur={zone.h} masque={Math.round(zone.h * ARRETS[arret === 'haut' ? 'milieu' : arret])}
      onChoisir={(n) => {
        const i = list.findIndex((v) => rang(v) === n);
        if (i < 0) return;
        go(i);
        // La ligne de la piste touchée vient en haut de la liste.
        defile.current?.scrollTo({ y: Math.max(0, (lignesY.current[list[i].parcel.idu] ?? 0) - 6), animated: true });
      }} />
    <PanneauTirable hauteur={zone.h} arret={arret} onArret={setArret} titre={list.length > 1 ? 'La meilleure en premier' : 'Une piste'}>
    <ScrollView key="liste" {...scroll} ref={refListe} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 2, paddingBottom: 24 }}>
      <Legende />
      {list.map((v, i) => {
        const on = v === active;
        return <Pressable key={v.parcel.idu} accessibilityRole="button" accessibilityState={{ selected: on }}
          accessibilityLabel={'Piste ' + rang(v) + ', parcelle ' + refOf(v) + ', ' + surface(v.terrain) + ', critères : ' + resumeCriteres(v.criteres)}
          onLayout={(e) => { lignesY.current[v.parcel.idu] = e.nativeEvent.layout.y; }}
          onPress={() => { go(i); setZoom({ rang: rang(v), cle: Date.now() }); }}
          style={{ ...row, minHeight: 64, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 3, borderColor: on ? c.borderStrong : 'transparent' }}>
          <ParcelShape parcel={v.parcel.geometry} width={48} height={48} padding={4} background="transparent" />
          <Text style={{ width: 86, fontFamily: chiffres, fontSize: 30, fontWeight: '800', color: c.text }} numberOfLines={1} adjustsFontSizeToFit>{surface(Math.round(v.terrain))}</Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }} numberOfLines={1}>{rang(v)}. Parcelle {refOf(v)}{choice === v.parcel.idu ? ' (retenue)' : ''}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 3 }}>
              <Jauge criteres={v.criteres} size={10} />
              <Text style={{ fontSize: 15, color: c.textMuted }}>{resumeCriteres(v.criteres)}</Text>
            </View>
            {!!v.exAequo && v.exAequo > 1 && <Text style={{ fontSize: 14, color: c.warn }}>{v.exAequo} parcelles à égalité</Text>}
            {publishedId === v.parcel.idu && <Text style={{ fontSize: 14, fontWeight: '600', color: c.text }}>Contient l’adresse publiée</Text>}
          </View>
        </Pressable>;
      })}
      <View style={{ paddingTop: 12, gap: 12 }}>
        {!!removed.length && <Button title={'Réafficher les pistes écartées (' + removed.length + ')'} variant="secondary" onPress={() => exclude([])} />}
        {annonce.type === 'maison' && <SynthesePistes
          key={list.map((v) => v.parcel.idu).join('|') + '-' + (album.photos.length === 0 ? 'vide' : album.photos.some((p) => p.indice !== undefined) ? 'modele' : 'local')}
          publishedId={publishedId} liste={list} photos={album.photos} partiel={!result.complete}
          ouvrir={(i) => { go(i); setZoom(null); setVue('piste'); }} />}
        <Button title="Chercher une autre annonce" variant="secondary" onPress={onNouvelle} />
        {sources}
      </View>
    </ScrollView>
    </PanneauTirable>
    </>}
    </View>
    <View style={{ padding: 12, paddingBottom: 26, borderTopWidth: 1, borderTopColor: c.border }}>
      <Button title={'Examiner la piste ' + rang(active)} onPress={() => { setZoom(null); setVue('piste'); }} />
    </View>
  </View>;

  if (vue === 'comparer' && autre) {
    const cote = Math.floor(largeur / 2);
    const echelle = Math.min(...[active, autre].map((v) => echelleParcelle(v.parcel.geometry, cote, 170, 18)));
    const verdict = departage({ rang: rang(active), score: active.score, criteres: active.criteres }, { rang: rang(autre), score: autre.score, criteres: autre.criteres });
    return <ScrollView key="comparer" {...scroll} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={entete}>
        <Carre label="Revenir à la piste" onPress={retour}><IconBack /></Carre>
        <Text style={[ui.h1, { flex: 1, fontSize: 24, lineHeight: 28 }]} accessibilityRole="header">Départager deux pistes</Text>
      </View>
      <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', minHeight: 210, backgroundColor: c.surfaceAlt, borderBottomWidth: 2, borderBottomColor: c.borderStrong }}>
        {cote > 0 && [active, autre].map((v) => <View key={v.parcel.idu} style={{ width: cote, alignItems: 'center' }}>
          <ParcelShape parcel={v.parcel.geometry} width={cote} height={170} echelle={echelle} background="transparent" />
          <Text style={{ paddingBottom: 12, fontSize: 17, fontWeight: '700', color: c.text }}>{rang(v)}. {refOf(v)}</Text>
        </View>)}
      </View>
      <View style={{ padding: 18, gap: 16 }}>
        <Source>Les deux terrains sont dessinés à la même échelle.</Source>
        <Tableau annonce={annonce} colonnes={[active, autre].map((v) => ({ titre: 'Piste ' + rang(v), lignes: lignesComparaison(annonce, v) }))} />
        <Text style={{ fontSize: 17, lineHeight: 24, color: c.text }}><Text style={{ fontWeight: '700' }}>{verdict.titre}</Text> {verdict.detail}</Text>
        <View style={row}>
          {[active, autre].map((v, k) => <Button key={v.parcel.idu} style={{ flex: 1 }} variant={k ? 'secondary' : 'primary'} title={'Retenir la ' + rang(v)}
            onPress={() => { retain(v.parcel.idu); select(v.parcel.idu); setVue('piste'); }} />)}
        </View>
        {list.length > 2 && <View style={{ gap: 8 }}>
          <Text style={ui.h2}>Comparer la piste {rang(active)} avec</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {list.filter((v) => v !== active).map((v) => <Button key={v.parcel.idu} title={'Piste ' + rang(v)} variant={v === autre ? 'primary' : 'secondary'} onPress={() => compare(v.parcel.idu)} />)}
          </ScrollView>
        </View>}
      </View>
    </ScrollView>;
  }

  const saved = fav.isFavorite(active.parcel.idu);
  const location = publishedId === active.parcel.idu && point ? point : pointOnSurface(active.parcel.geometry);
  const reference = album.photos[album.position];
  return <View style={{ flex: 1 }}>
    <View style={entete}>
      <Carre label="Revenir au plan" onPress={retour}><IconBack /></Carre>
      <Text style={[ui.h2, { flex: 1, textAlign: 'center' }]} accessibilityRole="header">Piste {rang(active)}</Text>
      <Carre label="Piste précédente" disabled={index === 0} onPress={() => go(index - 1)}><IconFleche sens="avant" /></Carre>
      <Carre label="Piste suivante" disabled={index === list.length - 1} onPress={() => go(index + 1)}><IconFleche sens="apres" /></Carre>
    </View>
    <ScrollView key={'piste-' + active.parcel.idu} {...scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 28 }}>
    <View style={{ padding: 18, paddingBottom: 14 }}>
      <View style={row}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[ui.h1, { fontSize: 27 }]}>Parcelle {refOf(active)}</Text>
          <Text style={ui.sub}>{commune.nom}{publishedId === active.parcel.idu && address ? ', contient l’adresse publiée : ' + address : ''}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 10, rowGap: 5 }}>
            <Jauge criteres={active.criteres} size={14} />
            <Text style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{resumeCriteres(active.criteres)}</Text>
          </View>
          {!!active.exAequo && active.exAequo > 1 && <Text style={{ fontSize: 15, fontWeight: '600', color: c.warn }}>{active.exAequo} parcelles à égalité dans la recherche</Text>}
        </View>
        <ParcelShape parcel={active.parcel.geometry} width={84} height={104} padding={5} background="transparent" />
        <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          onPress={() => fav.toggle(active.parcel, commune.nom + ' · ' + refOf(active))} style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <IconHeart filled={saved} />
        </Pressable>
      </View>
    </View>
    {!!reference?.jpeg && <View style={{ flexDirection: 'row', gap: 2, backgroundColor: c.borderStrong, borderTopWidth: 2, borderTopColor: c.borderStrong, borderBottomWidth: 2, borderBottomColor: c.borderStrong }}>
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <Image source={{ uri: 'data:image/jpeg;base64,' + reference.jpeg }} style={{ width: '100%', height: 142 }} resizeMode="cover" accessibilityLabel="Photo de l’annonce" />
        <Text style={{ padding: 8, fontSize: 15, fontWeight: '600', color: c.text }}>Photo de l’annonce</Text>
      </View>
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <Thumbnail item={active} large />
        <Text style={{ padding: 8, fontSize: 15, fontWeight: '600', color: c.text }}>Vue de la rue</Text>
      </View>
    </View>}
    <View style={{ paddingHorizontal: 18, paddingTop: 4, gap: 16 }}>
      <Tableau annonce={annonce} colonnes={[{ titre: 'Cette piste', lignes: lignesComparaison(annonce, active) }]} />
      <Text style={ui.sub}>C’est une piste, pas une preuve. Comparez les photos avant de vous déplacer.</Text>
      <PhotoRue point={location} compact />
      <Button variant="secondary" title="Voir sur la carte" onPress={() => onPick(active.parcel)} />
      {!!autre && <Button variant="secondary" title="Départager avec une autre piste" onPress={() => setVue('comparer')} />}
      {choice === active.parcel.idu && <Note>Piste retenue pour cette recherche. Utilisez le cœur pour la garder dans vos favoris.</Note>}
      {annonce.type === 'maison' && <>
        <ApercuBati key={'plan-' + active.parcel.idu} plan={active.plan ?? null} />
        <PhotoCompare parcel={active.parcel} plan={active.plan ?? null} secondaire={active.secondaire ?? null} key={active.parcel.idu} point={location} album={album} update={change} />
      </>}
      <View>
        <Pli titre="D’où viennent ces critères">
          {active.criteres.map((k) => <View key={k.nom} style={{ gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: k.etat === 'a_verifier' ? c.warn : c.text }}>{k.nom} : {k.etat === 'proche' ? 'compatible' : k.etat === 'inconnu' ? 'non évalué' : 'à vérifier'}</Text>
            <Text style={ui.sub}>{k.detail}</Text>
          </View>)}
          <Text style={ui.sub}>Emprise totale au sol : {surface(active.bati)}</Text>
        </Pli>
        <Pli titre="Le terrain et ses voisins"><PlanHeritage key={active.parcel.idu} parcel={active.parcel} /></Pli>
      </View>
      {sources}
    </View>
    </ScrollView>
    <View style={{ ...row, padding: 12, paddingBottom: 26, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button style={{ flex: 2 }} variant="secondary" title="Écarter" onPress={() => {
          if (choice === active.parcel.idu) retain('');
          const suivante = list[index + 1] ?? list[index - 1];
          exclude([...removed, active.parcel.idu]);
          select(suivante?.parcel.idu ?? '');
          setVue('liste');
        }} />
      <Button style={{ flex: 3 }} title={choice === active.parcel.idu ? 'Piste retenue ✓' : 'Retenir cette piste'} onPress={() => retain(choice === active.parcel.idu ? '' : active.parcel.idu)} />
    </View>
  </View>;
}

function IconFleche({ sens }: { sens: 'avant' | 'apres' }) {
  const { colors: c } = useTheme();
  return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={sens === 'avant' ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} />
  </Svg>;
}
