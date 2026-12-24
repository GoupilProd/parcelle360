import { useBottomScroll } from '../components/BottomScroll';
// Retrouver la parcelle d'une annonce : on colle le texte de l'annonce, l'appli en tire la commune
// et les surfaces, puis cherche les parcelles du cadastre qui correspondent.
import { suggererHabitable } from "../geo/indicesSurface";
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requireOptionalNativeModule } from "expo";
import { rechercheEnergie } from "../geo/diagnosticAnnonce";
import { lireEnergie, adresseComplete, dateDpeISO, isolerTexteAnnonce } from "../geo/annonceIndices";
import { AnnonceBrowser } from "../components/AnnonceBrowser";
import { type LngLat } from "../geo/geometry";
import { AssistantError, extraitsIA, verifierAdressePubliee } from "../api/assistant";
import type { Place } from "../api/geocode";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { GrandChamp, PlanInconnu, Pli, Regle, RegleUsage } from '../components/Annonce';
import { IconBack } from '../components/icons';
import { useRetour } from '../state/retour';
import { chiffres } from '../theme';
import type { ChampTexte } from '../components/Texte';
import { Text, TextInput } from '../components/Texte';
import {
  chercherParcelles,
  communesPour,
  lireAnnonce,
  type Annonce,
  type Commune,
  type Recherche,
} from "../api/annonce";
import { type Parcel } from "../api/cadastre";
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import {
  Button,
  Card,
  ErrorText,
  Loading,
  Note,
  Row,
  Segment,
  Source,
  useUI,
} from "../components/ui";
import { HeritageResults } from "../components/HeritageResults";
import { VerificationVisuelle } from "../components/VerificationVisuelle";
import { pointInGeometry } from "../api/calques";

type Props = {
  actif: boolean;
  onPleinEcran: (plein: boolean) => void;
  onExemple: () => void;
  onPickParcel: (p: Parcel) => void;
  onPickPlace: (p: Place) => void;
  sharedUrl?: string | null;
  onSharedHandled?: () => void;
};

const TOLERANCES: [string, string][] = [
  ["0.02", "± 2 %"],
  ["0.05", "± 5 %"],
  ["0.1", "± 10 %"],
];

const lecteur = requireOptionalNativeModule<{ choisir(): Promise<string | null> }>("LectureDpe");
const vide = { dpe: "", ges: "", kwh: "", co2: "", dateDpe: "", emprise: "", prix: "", pieces: "" };
const champs = [
  ["kwh", "Énergie primaire (kWh/m²/an)", "Ex. 219,1"],
  ["co2", "Émissions (kg CO₂/m²/an)", "Ex. 8"],
  ["dateDpe", "Date du DPE", "JJ/MM/AAAA"],
  ["emprise", "Emprise au sol de la maison (m²)", "Si précisée"],
  ["pieces", "Pièces", "Ex. 5"],
  ["prix", "Prix (€)", "Ex. 250 000"],
] as const;
function mesure(v: string) {
  const clean = v.replace(/\s/g, "").replace(",", ".");
  return /^\d+(?:\.\d+)?$/.test(clean) && Number.isFinite(Number(clean)) ? Number(clean) : null;
}

export function AnnonceView({
  actif,
  onPleinEcran,
  onExemple,
  onPickParcel,
  onPickPlace,
  sharedUrl,
  onSharedHandled,
}: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const { width } = useWindowDimensions();
  // Deux étapes : coller l’annonce, puis vérifier ce qui a été lu.
  const [etape, setEtape] = useState<"coller" | "verifier">("coller");
  // Annonce bien lue : un résumé suffit. Le détail s'ouvre pour corriger.
  const [corriger, setCorriger] = useState(false);
  const [communeBusy, setCommuneBusy] = useState(false);
  const [communeManque, setCommuneManque] = useState(false);
  const champCommune = useRef<ChampTexte>(null);
  const defile = useRef<ComponentRef<typeof ScrollView>>(null);
  const yCommune = useRef(0);
  const yBloc = useRef(0);
  const { ref: attacher } = bottomScroll;
  const refDefile = useCallback((vue: ComponentRef<typeof ScrollView> | null) => { defile.current = vue; attacher(vue); }, [attacher]);
  const [texte, setTexte] = useState(sharedUrl ?? "");
  const [browserUrl, setBrowserUrl] = useState<string | null>(() => sharedUrl?.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? null);
  const [adresse, setAdresse] = useState("");
  const [adresseResultat, setAdresseResultat] = useState<Place | null>(null);
  const [adresseBusy, setAdresseBusy] = useState(false);
  const [adresseMessage, setAdresseMessage] = useState<string | null>(null);
  const [iaBusy, setIaBusy] = useState(false);
  const [iaCode, setIaCode] = useState("");
  const [iaCodeRequis, setIaCodeRequis] = useState(false);
  const [iaMessage, setIaMessage] = useState<string | null>(null);
  const [extraits, setExtraits] = useState<string[]>([]);
  const version = useRef(0);
  const adresseVersion = useRef(0);
  const iaVersion = useRef(0);
  const rechercheVersion = useRef(0);
  const [lectureNote, setLectureNote] = useState<string | null>(null);
  const [luDepuis, setLuDepuis] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [lu, setLu] = useState<Annonce | null>(null);
  const [scan, setScan] = useState("");
  const [lecture, setLecture] = useState(false);
  const [sources, setSources] = useState(false);
  const [infos, updateInfos] = useState(vide);
  const [type, updateType] = useState<"maison" | "terrain" | "appartement">("maison");
  const [terrain, updateTerrain] = useState("");
  const [habitable, updateHabitable] = useState("");
  const [communeQ, setCommuneQ] = useState("");
  const [manualQuery, setManualQuery] = useState(false);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [commune, updateCommune] = useState<Commune | null>(null);
  const [tol, updateTol] = useState("0.05");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [res, setRes] = useState<Recherche | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Invalider dès la saisie, avant que la réponse précédente puisse arriver.
  function critere<T>(update: (value: T) => void) {
    return (value: T) => {
      rechercheVersion.current++;
      if (busy) setBusy(false);
      if (progress) setProgress(null);
      if (res) setRes(null);
      if (error) setError(null);
      update(value);
    };
  }
  const setCommune = critere(updateCommune);
  const setType = critere(updateType);
  const setTerrain = critere(updateTerrain);
  const setHabitable = critere(updateHabitable);
  const setTol = critere(updateTol);
  const setInfos = critere(updateInfos);

  const [ignoreSurface, setIgnoreSurface] = useState(false);
  const proposition = useMemo(() => {
    if (!lu || type !== "maison" || ignoreSurface || habitable.trim()) return null;
    if (luDepuis) return lu.habitablePossible ? { valeur: lu.habitablePossible, extrait: null } : null;
    const suggestion = suggererHabitable(isolerTexteAnnonce(texte).texte, lu);
    if (suggestion && suggestion.valeur === Number(terrain.replace(",", "."))) return null;
    return suggestion;
  }, [lu, type, ignoreSurface, habitable, texte, terrain, luDepuis]);

  const changerTexte = (value: string) => {
    version.current++;
    iaVersion.current++;
    adresseVersion.current++;
    rechercheVersion.current++;
    setTexte(value);
    setLu(null);
    setInfos(vide);
    setScan(""); setSources(false);
    setType("maison");
    setLectureNote(null);
    setLuDepuis(null);
    setSourceUrl(null);
    setAdresse("");
    setAdresseResultat(null);
    setAdresseMessage(null);
    setAdresseBusy(false);
    setExtraits([]);
    setIaMessage(null);
    setIaBusy(false);
    setRes(null);
    setError(null);
    setBusy(false);
    setProgress(null);
    setTerrain("");
    setHabitable("");
    setCommuneQ("");
    setCommune(null);
    setCommunes([]);
    setCommuneBusy(false);
    setCommuneManque(false);
  };

  // Texte retiré d'un coup, gardé le temps de pouvoir revenir en arrière.
  const [efface, setEfface] = useState<string | null>(null);
  const champTexte = useRef<ChampTexte>(null);
  const toutEffacer = () => {
    if (texte.trim()) setEfface(texte);
    changerTexte("");
    setCorriger(false);
    setIgnoreSurface(false);
    setEtape("coller");
  };

  const lien = texte.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? null;
  const lienSeul = !!lien && texte.replace(lien, "").trim().length < 40;

  // Annonce partagée depuis une autre appli (Leboncoin → Partager → Le Pisteur)
  useEffect(() => {
    if (!sharedUrl) return;
    onSharedHandled?.();
  }, [sharedUrl, onSharedHandled]);

  useEffect(() => {
    if (commune || !manualQuery) return;
    const q = communeQ.trim();
    if (q.length < 2) return;
    let actif = true;
    const t = setTimeout(() => communesPour(q)
      .then(list => { if (actif) setCommunes(list); })
      .catch(() => { if (actif) setCommunes([]); }), 350);
    return () => { actif = false; clearTimeout(t); };
  }, [communeQ, commune, manualQuery]);

  const lire = () => {
    const isolation = isolerTexteAnnonce(texte);
    if (isolation.suggestionsIgnorees) {
      changerTexte(isolation.texte);
      setLectureNote("Les annonces suggérées ont été écartées.");
    }
    appliquer(lireAnnonce(isolation.texte), null, null);
  };

  const appliquer = async (
    a: Annonce,
    _c: LngLat | null,
    source: string | null,
  ) => {
    const id = ++version.current;
    adresseVersion.current++;
    setAdresse(a.adresse ?? "");
    setAdresseResultat(null);
    setAdresseBusy(false);
    setAdresseMessage(null);
    setLuDepuis(source);
    setLu(a);
    setEtape("verifier");
    setCorriger(false);
    setCommuneManque(false);
    setIgnoreSurface(false);
    setScan("");
    setRes(null);
    setError(null);
    setType(a.type ?? "maison");
    setInfos({ dpe: a.dpe ?? "", ges: a.ges ?? "", dateDpe: a.dateDpe?.split("-").reverse().join("/") ?? "",
      kwh: String(a.kwh ?? ""), co2: String(a.co2 ?? ""), prix: String(a.prix ?? ""),
      pieces: String(a.pieces ?? ""), emprise: String(a.emprise ?? "") });
    setTerrain(a.terrain ? String(a.terrain) : "");
    setHabitable(a.habitable ? String(a.habitable) : "");
    const q = [a.ville, a.codePostal].filter(Boolean).join(" ");
    setCommune(null);
    setCommunes([]);
    setManualQuery(false);
    setCommuneQ(q);
    setCommuneBusy(!!q);
    if (q) {
      try {
        const list = await communesPour(q);
        if (id !== version.current) return;
        // Si la ville et le code postal désignent une seule commune, on la prend directement
        const exact = list.filter(
          (c) =>
            (!a.codePostal || c.codePostal === a.codePostal) &&
            (!a.ville || sameName(c.nom, a.ville)),
        );
        if (exact.length === 1) setCommune(exact[0]);
        else setCommunes(list);
      } catch {
        // l'utilisateur choisira à la main
      } finally {
        if (id === version.current) setCommuneBusy(false);
      }
    }
  };

  const verifier = async () => {
    const id = ++adresseVersion.current;
    setAdresseBusy(true);
    setAdresseResultat(null);
    setAdresseMessage(null);
    try {
      const p = await verifierAdressePubliee(adresse);
      if (id !== adresseVersion.current) return;
      setAdresseResultat(p);
      if (!p) setAdresseMessage("Aucune correspondance exacte dans la Base Adresse Nationale. Vérifiez le numéro, la voie, le code postal et la commune.");
    } catch {
      if (id === adresseVersion.current) setAdresseMessage("La Base Adresse Nationale ne répond pas. Réessayez plus tard.");
    } finally { if (id === adresseVersion.current) setAdresseBusy(false); }
  };

  const analyserIA = async () => {
    const id = ++iaVersion.current;
    setIaBusy(true);
    setExtraits([]);
    setIaMessage(null);
    try {
      const items = await extraitsIA(texte, iaCode);
      if (id !== iaVersion.current) return;
      setExtraits(items);
      if (!items.length) setIaMessage("Aucun extrait complémentaire trouvé. Vous pouvez ajuster les critères à la main.");
    } catch (e) {
      if (id === iaVersion.current) {
        if (e instanceof AssistantError && e.status === 401) {
          setIaCodeRequis(true);
          setIaMessage("Cette bêta est privée. Saisissez votre code d’accès.");
        } else if (e instanceof AssistantError && e.status === 429) {
          setIaMessage("Quota IA atteint. Réessayez plus tard, ou utilisez la lecture locale.");
        } else setIaMessage("IA distante non disponible. La lecture locale et la vérification d’adresse restent utilisables.");
      }
    } finally { if (id === iaVersion.current) setIaBusy(false); }
  };



  const num = (v: string) => (mesure(v) ?? 0) > 0 ? mesure(v) : null;
  const invalide = type === "maison" && champs.find(([key]) => {
    const v = infos[key].trim();
    if (!v) return false;
    if (key === "dateDpe") return !dateDpeISO(v);
    if (key === "pieces") return !num(v) || !Number.isInteger(num(v));
    return (key === "co2" || key === "kwh" ? mesure(v) : num(v)) === null;
  });
  const erreurSaisie = invalide ? "Vérifiez le champ « " + invalide[1] + " »." :
    type === "maison" && habitable.trim() && !num(habitable) ? "Vérifiez la surface habitable." :
    terrain.trim() && !num(terrain) ? "Vérifiez la surface du terrain." : null;

  const criteres: Annonce = {
    type, terrain: num(terrain), habitable: type === "maison" ? num(habitable) : null,
    ...(type === "maison" ? { dpe: infos.dpe || null, ges: infos.ges || null,
      kwh: mesure(infos.kwh), co2: mesure(infos.co2), emprise: num(infos.emprise),
      dateDpe: dateDpeISO(infos.dateDpe) } : {}),
    pieces: num(infos.pieces), prix: num(infos.prix), codePostal: null, ville: null,
  };
  const suffisant = !!criteres.terrain || rechercheEnergie(criteres);
  const lireCapture = async () => {
    if (!lecteur || lecture) return;
    const id = version.current;
    setLecture(true); setScan("");
    try {
      const t = await lecteur.choisir();
      if (id === version.current && t != null) setScan(t.trim() || "Aucun texte détecté.");
    } catch { if (id === version.current) setScan("Lecture impossible. Saisissez les valeurs à la main."); }
    finally { setLecture(false); }
  };
  const energie = lireEnergie(scan);
  const valeurs = { dpe: energie.dpe, ges: energie.ges, kwh: energie.kwh, co2: energie.co2,
    dateDpe: energie.dateDpe?.split("-").reverse().join("/") };
  const lancer = async () => {
    if (!commune) {
      // Montrer le champ à remplir plutôt que bloquer le bouton sans explication.
      setCorriger(true);
      setCommuneManque(true);
      setTimeout(() => {
        defile.current?.scrollTo({ y: Math.max(0, yBloc.current + yCommune.current - 12), animated: true });
        champCommune.current?.focus();
      }, 60);
      return;
    }
    if (!suffisant || erreurSaisie) return;
    const id = ++rechercheVersion.current;
    setBusy(true);
    setError(null);
    setRes(null);
    setProgress(null);
    try {
      const r = await chercherParcelles(
        commune.code,
        criteres,
        Number(tol),
        (d, t) => { if (id === rechercheVersion.current) setProgress([d, t]); },
        null,
      );
      if (id === rechercheVersion.current) setRes(r);
    } catch {
      if (id === rechercheVersion.current) setError(
        "Les données nécessaires sont indisponibles pour le moment. Réessayez dans un instant.",
      );
    } finally {
      if (id === rechercheVersion.current) { setBusy(false); setProgress(null); }
    }
  };

  // Seul le point d'une adresse publiée, vérifiée dans la BAN et inclus
  // dans une unique parcelle de la liste, est relié à cette carte de résultat.
  const contenantAdresse = adresseResultat && res?.candidats.filter(c =>
    (!adresseResultat.citycode || c.parcel.codeInsee === adresseResultat.citycode) &&
    pointInGeometry(adresseResultat.center, c.parcel.geometry)
  );
  const idAdresse = contenantAdresse && contenantAdresse.length === 1 ? contenantAdresse[0].parcel.idu : null;

  const showing = !!res && !busy && !!commune;
  // Le bouton retour d’Android revient d’abord au collage de l’annonce.
  const modifier = useCallback(() => { setRes(null); setCorriger(true); }, []);
  const recoller = useCallback(() => setEtape("coller"), []);
  useRetour(actif && etape === "verifier" && !showing, recoller);
  const plein = showing || etape === "verifier";
  useEffect(() => { onPleinEcran(plein); }, [onPleinEcran, plein]);
  if (res && !busy && commune) return (
    <HeritageResults actif={actif} annonce={criteres} result={res} commune={commune} onPick={onPickParcel}
      onEdit={modifier} onNouvelle={toutEffacer} publishedId={idAdresse} point={adresseResultat?.center} address={adresseResultat?.label}/>
  );

  const navigateur = browserUrl && (
        <AnnonceBrowser
          url={browserUrl}
          onClose={() => setBrowserUrl(null)}
          onRead={(a) => {
            let host = "la page";
            try {
              host = new URL(a.pageUrl || browserUrl).hostname.replace(/^www\./, "");
            } catch {
              // adresse illisible
            }
            setBrowserUrl(null);
            // Le champ garde le lien, jamais le texte de l’annonce.
            changerTexte(a.pageUrl || browserUrl);
            setSourceUrl(a.pageUrl || browserUrl);
            setLectureNote([a.suggestionsIgnorees ? "Les annonces suggérées ont été écartées." : null, a.partial ? "Lecture partielle : vérifiez et complétez les champs manquants." : null].filter(Boolean).join(" ") || null);
            appliquer(a, null, host);
            if (a.partial) setCorriger(true);
          }}
        />
  );
  const terrainLu = criteres.terrain;
  const conflits = !!lu && ((lu.surfacesHabitables?.length ?? 0) > 1 || (lu.surfacesTerrain?.length ?? 0) > 1 || !!lu.conflitsDpe?.length);
  const resume = !!lu && !corriger && type !== "appartement" && suffisant && !erreurSaisie && !conflits && !proposition && (!!commune || communeBusy);
  const marge = terrainLu ? Math.max(3, terrainLu * Number(tol)) : null;

  if (etape === "coller") return (
    <ScrollView key="coller" {...bottomScroll} contentContainerStyle={{ paddingBottom: 44 }} keyboardShouldPersistTaps="handled">
      <View style={styles.plan}><PlanInconnu width={width} /></View>
      <View style={{ padding: 18, gap: 14 }}>
        <Text style={ui.h1} accessibilityRole="header">Quel terrain se cache derrière l’annonce ?</Text>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 44 }}>
            <Text style={[styles.label, { flexShrink: 1 }]}>Lien ou texte de l’annonce</Text>
            {!!texte && <Pressable onPress={() => { toutEffacer(); champTexte.current?.focus(); }} accessibilityRole="button" accessibilityLabel="Effacer tout le texte de l’annonce"
              style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 12, borderWidth: 2, borderColor: colors.borderStrong, borderRadius: 8, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>Tout effacer</Text>
            </Pressable>}
            {!texte && !!efface && <Pressable onPress={() => { changerTexte(efface); setEfface(null); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingLeft: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.text, textDecorationLine: "underline" }}>Remettre le texte</Text>
            </Pressable>}
          </View>
          <TextInput
            ref={champTexte}
            value={texte}
            onChangeText={(v) => { setEfface(null); changerTexte(v); }}
            multiline
            placeholder={"Collez le lien ou tout le texte. Exemple :\nMaison 120 m²\nLe Rheu 35650\nTerrain 486 m²"}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { height: 122, paddingTop: 12, textAlignVertical: "top" }]}
            accessibilityLabel="Lien ou texte de l’annonce"
          />
        </View>
        {lien && <Button title="Ouvrir l’annonce" onPress={() => setBrowserUrl(lien)} />}
        {!lienSeul && <Button title="Lire les informations" variant={lien ? "secondary" : "primary"} disabled={texte.trim().length < 5} onPress={lire} />}
        <Button title="Voir un exemple" variant="secondary" onPress={onExemple} />
        {lectureNote && <Note>{lectureNote}</Note>}
        <View style={styles.astuce}>
          <Svg width={40} height={40} viewBox="0 0 48 48" fill="none" stroke={colors.primary} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round">
            <Path d="M8 22v20h32V22M24 32V6M14 15l10-10 10 10" />
          </Svg>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>Plus rapide depuis Leboncoin</Text>
            <Text style={ui.sub}>Touchez Partager, puis Le Pisteur. L’annonce s’ouvre ici et vous relevez ses chiffres.</Text>
          </View>
        </View>
        <Button title={lu ? "Revenir aux informations lues" : "Remplir à la main"} variant="secondary" onPress={() => setEtape("verifier")} />
        <Pli titre="Bien utiliser cette recherche">
          <RegleUsage />
        </Pli>
      </View>
      {navigateur}
    </ScrollView>
  );

  const attente = <>
      {busy && (
        <Loading
          label={
            progress
              ? `Analyse des bâtiments ${progress[0]}/${progress[1]}…`
              : "Recherche dans le cadastre…"
          }
        />
      )}
      {error && <ErrorText>{error}</ErrorText>}
  </>;
  const avertissements = <>
        {lectureNote && <Note>{lectureNote}</Note>}
        {luDepuis && (
          <Note>
            Chiffres relevés sur {luDepuis}. Vérifiez-les avant de chercher.
          </Note>
        )}
        {lu && !terrain && type !== "appartement" && (
          <Note>
            Terrain inconnu ? Pour une maison, indiquez au moins deux éléments parmi la surface habitable, la consommation, les émissions et la date du diagnostic.
          </Note>
        )}
        {type === "appartement" && (
          <Note>
            C’est un appartement : il partage la parcelle de son immeuble, la
            surface du terrain ne permet pas de le retrouver. Cherchez plutôt
            l’adresse dans « Adresse ».
          </Note>
        )}
        {lu && <>
            {(lu.surfacesHabitables?.length ?? 0) > 1 && <Note>Surfaces habitables différentes : {lu.surfacesHabitables?.join(" / ")} m². Vérifiez le descriptif et renseignez la bonne valeur.</Note>}
            {(lu.surfacesTerrain?.length ?? 0) > 1 && <Note>Surfaces de terrain différentes : {lu.surfacesTerrain?.join(" / ")} m². Vérifiez et renseignez la bonne valeur.</Note>}
            {!!lu.conflitsDpe?.length && <Note>Plusieurs valeurs détectées pour {lu.conflitsDpe.join(", ")}. Vérifiez ces champs.</Note>}
        </>}
  </>;
  const enTete = <View style={styles.entete}>
    <Pressable onPress={recoller} accessibilityRole="button" accessibilityLabel="Revenir au collage de l’annonce" style={styles.retour}><IconBack /></Pressable>
    <Text style={[ui.h1, { flex: 1, fontSize: 24, lineHeight: 28 }]} accessibilityRole="header">{resume ? "Informations lues" : "Vérifiez les informations"}</Text>
  </View>;

  if (resume) return (
    <ScrollView key="resume" {...bottomScroll} contentContainerStyle={{ paddingBottom: 40 }}>
      {enTete}
      <View style={styles.bloc}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 28, rowGap: 10 }}>
          {([["Terrain", criteres.terrain], ["Surface habitable", criteres.habitable]] as const).map(([nom, v]) => v ? <View key={nom}>
            <Text style={styles.label}>{nom}</Text>
            <Text style={{ fontFamily: chiffres, fontWeight: "800", fontSize: 54, lineHeight: 60, color: colors.text }}>{v.toLocaleString("fr-FR")} m²</Text>
          </View> : null)}
        </View>
        <View>
          <Row k="Bien" v={type === "terrain" ? "Terrain" : "Maison"} />
          <Row k="Commune" v={commune ? commune.nom + ", " + commune.codePostal : "Recherche en cours…"} />
          {infos.dpe || infos.ges ? <Row k="Lettres du diagnostic" v={[infos.dpe && "énergie " + infos.dpe, infos.ges && "climat " + infos.ges].filter(Boolean).join(", ")} /> : null}
          {infos.kwh ? <Row k="Énergie" v={infos.kwh + " kWh/m² par an"} /> : null}
          {infos.co2 ? <Row k="Émissions" v={infos.co2 + " kg de CO₂/m² par an"} /> : null}
          {infos.dateDpe ? <Row k="Date du diagnostic" v={infos.dateDpe} /> : null}
          {terrainLu && marge ? <Row k="Terrains cherchés" v={"de " + Math.ceil(terrainLu - marge).toLocaleString("fr-FR") + " à " + Math.floor(terrainLu + marge).toLocaleString("fr-FR") + " m²"} /> : null}
        </View>
        {avertissements}
        <Button title={busy ? "Recherche en cours…" : "C’est bon, chercher"} onPress={lancer} disabled={busy || communeBusy} />
        <Button title="Corriger ou compléter" variant="secondary" onPress={() => setCorriger(true)} />
        {attente}
        <Source>Les résultats sont des pistes tirées du cadastre et des diagnostics publics. Ils ne prouvent pas l’emplacement du logement.</Source>
      </View>
      {navigateur}
    </ScrollView>
  );

  return (
    <ScrollView key="verifier" {...bottomScroll} ref={refDefile} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {enTete}
      <View style={styles.bloc} onLayout={(e) => { yBloc.current = e.nativeEvent.layout.y; }}>
        {avertissements}
        <Segment
          options={[["maison", "Maison"], ["terrain", "Terrain"], ["appartement", "Appartement"]]}
          value={type}
          onChange={(v) => setType(v as "maison" | "terrain" | "appartement")}
        />
        <View style={{ flexDirection: "row", gap: 20 }}>
          <GrandChamp label="Terrain" value={terrain} onChange={setTerrain} placeholder="Ex. 486" />
          {type === "maison" && <GrandChamp label="Surface habitable" value={habitable} onChange={setHabitable} placeholder="Facultatif" />}
        </View>
        {type === "maison" && <>
          {proposition && <View style={{gap:8}}>
            <Text style={ui.h2}>Surface habitable possible · {proposition.valeur.toLocaleString("fr-FR")} m²</Text>
            <Text style={ui.sub}>{proposition.extrait ? "Le modèle a repéré cet extrait. Vérifiez qu’il concerne bien le logement." : "Ce chiffre vient du titre de l’annonce. Vérifiez qu’il concerne bien le logement."}</Text>
            {proposition.extrait && <Text selectable style={styles.label}>« {proposition.extrait} »</Text>}
            <Button title="Utiliser cette surface" onPress={() => {
              setHabitable(String(proposition.valeur));
              setIgnoreSurface(true);
            }} />
            <Button variant="secondary" title="Ignorer" onPress={() => setIgnoreSurface(true)} />
          </View>}
        </>}
        <View style={{ gap: 6 }} onLayout={(e) => { yCommune.current = e.nativeEvent.layout.y; }}>
          <Text style={styles.label}>Commune</Text>
          {commune ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  fontSize: 22,
                  fontWeight: "700",
                  color: colors.text,
                }}
              >
                {commune.nom} ({commune.codePostal})
              </Text>
              <Button title="Changer" variant="secondary" onPress={() => { version.current++; setManualQuery(true); setCommune(null); }} />
            </View>
          ) : (
            <>
              <TextInput
                ref={champCommune}
                accessibilityLabel="Commune"
                value={communeQ}
                onChangeText={(v) => { version.current++; setManualQuery(true); setCommunes([]); setCommuneQ(v); }}
                style={[styles.input, communeManque && { borderColor: colors.danger, borderWidth: 3 }]}
                placeholder="Nom ou code postal"
                placeholderTextColor={colors.textMuted}
              />
              {communeManque && <ErrorText>Indiquez la commune du bien, puis choisissez-la dans la liste.</ErrorText>}
              {communeBusy && <Loading label="Recherche de la commune…" />}
              {communes.map((c) => (
                <Pressable
                  key={c.code}
                  style={styles.suggestion}
                  onPress={() => { version.current++; setCommuneBusy(false); setCommuneManque(false); setCommune(c); }}
                >
                  <Text style={{ fontSize: 15, color: colors.text }}>
                    {c.nom}{" "}
                    <Text style={{ color: colors.textMuted }}>
                      ({c.codePostal})
                    </Text>
                  </Text>
                </Pressable>
              ))}
            </>
          )}
        </View>
      </View>

      {type !== "appartement" && <View style={styles.bande}>
        <Text style={ui.h2}>{terrainLu && marge ? "Terrains cherchés : de " + Math.ceil(terrainLu - marge).toLocaleString("fr-FR") + " à " + Math.floor(terrainLu + marge).toLocaleString("fr-FR") + " m²" : "Écart accepté sur le terrain"}</Text>
        <Regle ecart={Number(tol)} />
        <Segment options={TOLERANCES} value={tol} onChange={setTol} />
        <Text style={{ fontSize: 16, lineHeight: 22, color: colors.text }}>Les annonces arrondissent souvent. Élargissez si rien ne sort.</Text>
      </View>}

      <View style={styles.bloc}>
        {type === "maison" && <>
          <Text style={ui.h2}>Diagnostic énergétique</Text>
          {!!lecteur && <Button title={lecture ? "Lecture en cours…" : "Lire une capture du DPE"} variant="secondary" disabled={lecture} onPress={lireCapture} />}
          {!!scan && <Card style={{gap:8}}>
            <Text style={styles.label}>Lecture sur le téléphone · touchez une valeur pour la reprendre</Text>
            {Object.entries(valeurs).filter(([,v]) => v != null).map(([k,v]) =>
              <Button key={k} variant="secondary" title={({dpe:"DPE",ges:"GES",kwh:"kWh/m²/an",co2:"kg CO₂/m²/an",dateDpe:"Date"}[k] ?? k) + " · " + v}
                onPress={() => setInfos(prev => ({...prev,[k]:String(v)}))} />)}
            <Text selectable style={ui.sub}>{scan}</Text>
            <Button title="Fermer la lecture" variant="secondary" onPress={() => setScan("")} />
          </Card>}
          {(["dpe", "ges"] as const).map(key => (
            <View key={key} style={{gap: 6}}>
              <Text style={styles.label}>{key === "dpe" ? "Lettre énergie (DPE)" : "Lettre climat (gaz à effet de serre, GES)"} : {infos[key] || "inconnue"}</Text>
              <View style={{flexDirection:"row", gap:5}}>
                {["A","B","C","D","E","F","G"].map(letter => (
                  <Pressable key={letter} accessibilityRole="button" accessibilityState={{selected:infos[key] === letter}}
                    accessibilityLabel={key.toUpperCase() + " " + letter}
                    onPress={() => setInfos(prev => ({...prev,[key]:prev[key] === letter ? "" : letter}))}
                    style={{flex:1,minHeight:46,borderRadius:8,borderWidth:2,borderColor:colors.borderStrong,alignItems:"center",justifyContent:"center",
                      backgroundColor:infos[key] === letter ? colors.primary : colors.surface}}>
                    <Text style={{fontSize:17,fontWeight:"700",color:infos[key] === letter ? colors.surface : colors.text}}>{letter}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          <Text style={ui.sub}>Les chiffres départagent mieux que les lettres. Laissez vide ce que vous ne savez pas.</Text>
          {champs.filter(([key]) => (["kwh","co2","dateDpe"] as string[]).includes(key)).map(([key,label,exemple]) => (
            <View key={key} style={{gap:5}}>
              <Text style={styles.label}>{label}</Text>
              <TextInput value={infos[key]} style={styles.input} accessibilityLabel={label}
                keyboardType={key === "dateDpe" ? "default" : "decimal-pad"}
                onChangeText={v => setInfos(prev => ({...prev,[key]:v}))}
                placeholder={exemple} placeholderTextColor={colors.textMuted} />
            </View>
          ))}
        </>}
        {erreurSaisie && <ErrorText>{erreurSaisie}</ErrorText>}
        <Button
          title={busy ? "Recherche en cours…" : "Comparer les parcelles"}
          onPress={lancer}
          disabled={busy || communeBusy || !!erreurSaisie || type === "appartement" || !suffisant}
        />
        {!suffisant && !erreurSaisie && type !== "appartement" && <Text style={ui.sub}>Indiquez la surface du terrain{type === "maison" ? ", ou deux informations du diagnostic" : ""}.</Text>}
        {attente}
        <View>
          {type === "maison" && <Pli titre="Autres informations">
          {champs.filter(([key]) => (["emprise","pieces","prix"] as string[]).includes(key)).map(([key,label,exemple]) => (
            <View key={key} style={{gap:5}}>
              <Text style={styles.label}>{label}</Text>
              <TextInput value={infos[key]} style={styles.input} accessibilityLabel={label}
                keyboardType={key === "dateDpe" ? "default" : "decimal-pad"}
                onChangeText={v => setInfos(prev => ({...prev,[key]:v}))}
                placeholder={exemple} placeholderTextColor={colors.textMuted} />
            </View>
          ))}
            <Note>Le prix et les pièces restent des repères pour votre comparaison. Ils ne changent pas le classement.</Note>
          </Pli>}
          {lu && !luDepuis && <Pli titre="Ce qui a été lu dans l’annonce">
            <Button title={sources ? "Masquer les extraits" : "Vérifier les extraits de l’annonce"} variant="secondary" onPress={() => setSources(!sources)} />
            {sources && <Text selectable style={ui.sub}>{texte.split(/\n/).filter(l => /m²|m2|DPE|GES|énergie|climat|kwh|co₂|co2|diagnostic|€|pièces|\d{5}/i.test(l)).join("\n") || texte}</Text>}
          </Pli>}
          <Pli titre="L’annonce donne l’adresse du bien">
        <Text style={ui.sub}>Si l’annonce indique une adresse complète, vérifiez-la sur la carte. Ne saisissez pas l’adresse de l’agence.</Text>
        <TextInput value={adresse} onChangeText={(v) => {
          adresseVersion.current++;
          setAdresse(v); setAdresseResultat(null); setAdresseMessage(null); setAdresseBusy(false);
        }} placeholder="N° voie, code postal commune" placeholderTextColor={colors.textMuted} style={styles.input}
          accessibilityLabel="Adresse complète publiée dans l’annonce" />
        <Button title={adresseBusy ? "Vérification…" : "Confirmer l’adresse publiée et vérifier"} disabled={adresseBusy || !adresseComplete(adresse)} onPress={verifier} />
        {adresseMessage && <Note>{adresseMessage}</Note>}
        {adresseResultat && (
          <View style={{gap: 6}}>
            <Text style={styles.label}>Adresse trouvée dans la BAN</Text>
            <Text style={ui.sub}>{adresseResultat.label}</Text>
            <Note>La BAN confirme l’existence de cette adresse, pas que le bien est effectivement à vendre à cet endroit.</Note>
            <VerificationVisuelle key={adresseResultat.label + adresseResultat.center.join(',')} point={adresseResultat.center}
              annonceDisponible={!!(sourceUrl || lien)} onOuvrirAnnonce={() => setBrowserUrl(sourceUrl || lien)} />
            {idAdresse && <Text style={ui.sub}>Cette adresse figure aussi dans une parcelle de la liste cadastrale ci-dessous.</Text>}
            <Button title="Voir l’adresse sur la carte" onPress={() => onPickPlace(adresseResultat)} />
          </View>
        )}
          </Pli>
          {!lienSeul && texte.trim().length >= 10 && <Pli titre="Aide de l’IA, facultative">
            <Note>Facultatif : l’IA distante peut repérer les passages utiles du texte. Le bouton envoie au maximum 6 000 octets de texte à Cloudflare, après retrait automatique des liens, e-mails et numéros de téléphone courants. Ne collez pas de données personnelles.</Note>
            {iaCodeRequis && <TextInput value={iaCode} onChangeText={setIaCode} placeholder="Code d’accès privé" secureTextEntry autoCapitalize="none" style={styles.input} />}
            <Button title={iaBusy ? "Analyse en cours…" : "Repérer les indices avec l’IA"} variant="secondary" disabled={iaBusy} onPress={analyserIA} />
            {iaMessage && <Note>{iaMessage}</Note>}
            {extraits.length > 0 && (
              <Card style={{ gap: 6 }}>
                <Text style={styles.label}>Passages repérés par l’IA</Text>
                {extraits.map((e, i) => <Text key={i} style={ui.sub}>« {e} »</Text>)}
                <Note>Ces extraits proviennent du texte. Vérifiez le lien avec le bien avant de les utiliser.</Note>
                <Button title="Compléter les champs vides" variant="secondary" onPress={() => {
                  const extra = lireAnnonce(extraits.join("\n"));
                  if (!lu) { appliquer(lireAnnonce(texte), null, luDepuis); return; }
                  if (!terrain && (lu.surfacesTerrain?.length ?? 0) < 2 && extra.terrain) setTerrain(String(extra.terrain));
                  if (!habitable && (lu.surfacesHabitables?.length ?? 0) < 2 && extra.habitable) setHabitable(String(extra.habitable));
                  setInfos(prev => ({ ...prev, prix: prev.prix || String(extra.prix ?? ""),
                    pieces: prev.pieces || String(extra.pieces ?? ""), emprise: prev.emprise || String(extra.emprise ?? "") }));
                }} />
              </Card>
            )}
          </Pli>}
        </View>
        <Source>Les résultats sont des pistes tirées du cadastre et des diagnostics publics. Ils ne prouvent pas l’emplacement du logement.</Source>
      </View>
      {navigateur}
    </ScrollView>
  );
}

function sameName(a: string, b: string): boolean {
  const n = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z]/gi, "")
      .toLowerCase();
  return n(a) === n(b);
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  input: {
    minHeight: 50,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 14,
    fontSize: 17,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  label: { fontSize: 16, fontWeight: "600", color: colors.text },
  suggestion: { minHeight: 48, justifyContent: "center", borderTopWidth: 1, borderTopColor: colors.border },
  plan: { borderBottomWidth: 2, borderColor: colors.borderStrong, overflow: "hidden" },
  astuce: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  entete: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderBottomWidth: 2, borderBottomColor: colors.borderStrong },
  retour: { width: 48, height: 48, borderRadius: 8, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  bloc: { padding: 18, gap: 16 },
  bande: { backgroundColor: colors.parcelFill, borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.borderStrong, padding: 18, gap: 12 },
});
