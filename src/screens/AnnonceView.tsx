import { useBottomScroll } from '../components/BottomScroll';
// Retrouver la parcelle d'une annonce : on colle le texte de l'annonce, l'appli en tire la commune
// et les surfaces, puis cherche les parcelles du cadastre qui correspondent.
import { useEffect, useRef, useState } from "react";
import { requireOptionalNativeModule } from "expo";
import { rechercheEnergie } from "../geo/diagnosticAnnonce";
import { lireEnergie } from "../geo/annonceIndices";
import { AnnonceBrowser } from "../components/AnnonceBrowser";
import { type LngLat } from "../geo/geometry";
import { AssistantError, extraitsIA, verifierAdressePubliee } from "../api/assistant";
import { adresseComplete, dateDpeISO, isolerTexteAnnonce } from "../geo/annonceIndices";
import type { Place } from "../api/geocode";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  chercherParcelles,
  communesPour,
  lireAnnonce,
  type Annonce,
  type Commune,
  type Recherche,
} from "../api/annonce";
import { parcelLabel, type Parcel } from "../api/cadastre";
import { type Palette } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import {
  Button,
  Card,
  ErrorText,
  Loading,
  Note,
  Source,
  useUI,
} from "../components/ui";
import { ApercuParcelle } from "../components/ApercuParcelle";
import { VerificationVisuelle } from "../components/VerificationVisuelle";
import { pointInGeometry } from "../api/calques";
import { Segment } from "./CriteresView";

type Props = {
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
  onPickParcel,
  onPickPlace,
  sharedUrl,
  onSharedHandled,
}: Props) {
  const bottomScroll = useBottomScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ui = useUI();
  const [texte, setTexte] = useState("");
  const [browserUrl, setBrowserUrl] = useState<string | null>(null);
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
  const [ecartes, setEcartes] = useState<string[]>([]);
  const [choix, setChoix] = useState("");
  const [infos, setInfos] = useState(vide);
  const [type, setType] = useState<"maison" | "terrain" | "appartement">("maison");
  const [terrain, setTerrain] = useState("");
  const [habitable, setHabitable] = useState("");
  const [communeQ, setCommuneQ] = useState("");
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [commune, setCommune] = useState<Commune | null>(null);
  const [tol, setTol] = useState("0.05");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [res, setRes] = useState<Recherche | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  };

  const lien = texte.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? null;
  const lienSeul = !!lien && texte.replace(lien, "").trim().length < 40;

  // Annonce partagée depuis une autre appli (Leboncoin → Partager → Parcelle360)
  useEffect(() => {
    if (!sharedUrl) return;
    changerTexte(sharedUrl);
    const u = sharedUrl.match(/https?:\/\/[^\s"'<>]+/i)?.[0];
    if (u) setBrowserUrl(u);
    onSharedHandled?.();
  }, [sharedUrl, onSharedHandled]);

  useEffect(() => {
    if (commune) return;
    const q = communeQ.trim();
    if (q.length < 2) return;
    let actif = true;
    const t = setTimeout(() => communesPour(q)
      .then(list => { if (actif) setCommunes(list); })
      .catch(() => { if (actif) setCommunes([]); }), 350);
    return () => { actif = false; clearTimeout(t); };
  }, [communeQ, commune]);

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
    setCommuneQ(q);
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

  useEffect(() => {
    rechercheVersion.current++;
    setRes(null);
    setError(null);
    setBusy(false);
    setProgress(null);
  }, [commune, type, terrain, habitable, tol, infos]);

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
    if (!commune || !suffisant || erreurSaisie) return;
    setEcartes([]); setChoix("");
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

  return (
    <ScrollView {...bottomScroll}
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={ui.sub}>
        Collez le lien ou le texte d’une annonce pour comparer ses informations au cadastre.
      </Text>

      <Card style={{ gap: 10 }}>
        <Text style={ui.h2}>Analyser une annonce</Text>
        <TextInput
          value={texte}
          onChangeText={changerTexte}
          multiline
          placeholder={
            "Collez ici le titre, le prix, la ville et les critères de l'annonce.\nEx. : Maison 5 pièces 120 m² · Le Rheu 35650 · Surface du terrain 486 m²"
          }
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { height: 130, paddingTop: 10, textAlignVertical: "top" },
          ]}
          accessibilityLabel="Texte de l'annonce"
        />
        {lien && (
          <Button
            title="Ouvrir l'annonce et la lire"
            onPress={() => setBrowserUrl(lien)}
          />
        )}
        {!lienSeul && (
          <Button
            title={lu ? "Relire et réinitialiser les champs" : "Lire les informations"}
            variant="secondary"
            disabled={texte.trim().length < 5}
            onPress={lire}
          />
        )}
        {!lien && (
          <Text style={{ fontSize: 12, color: colors.textMuted }}>
            Astuce : dans l’appli Leboncoin, touchez Partager puis Parcelle360
            sur une annonce, elle s’ouvrira directement ici.
          </Text>
        )}
        {!lienSeul && texte.trim().length >= 10 && (
          <>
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
          </>
        )}
        {lu && (
          <View style={{gap: 5}}>
            <Text style={styles.label}>Lecture de l’annonce</Text>
            {(lu.surfacesHabitables?.length ?? 0) > 1 && <Note>Surfaces habitables différentes : {lu.surfacesHabitables?.join(" / ")} m². Vérifiez le descriptif et renseignez la bonne valeur.</Note>}
            {(lu.surfacesTerrain?.length ?? 0) > 1 && <Note>Surfaces de terrain différentes : {lu.surfacesTerrain?.join(" / ")} m². Vérifiez et renseignez la bonne valeur.</Note>}
            {!!lu.conflitsDpe?.length && <Note>Plusieurs valeurs détectées pour {lu.conflitsDpe.join(", ")}. Vérifiez ces champs.</Note>}
            <Button title={sources ? "Masquer les extraits" : "Vérifier les extraits de l’annonce"} variant="secondary" onPress={() => setSources(!sources)} />
            {sources && <Text selectable style={ui.sub}>{texte.split(/\n/).filter(l => /m²|m2|DPE|GES|énergie|climat|kwh|co₂|co2|diagnostic|€|pièces|\d{5}/i.test(l)).join("\n") || texte}</Text>}
          </View>
        )}
        {lectureNote && <Note>{lectureNote}</Note>}
        {luDepuis && (
          <Note>
            Informations lues sur {luDepuis}. Vérifiez-les ci-dessous.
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
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={ui.h2}>Vérifier et corriger</Text>
        <Note>Pas d’adresse publique ? Comparez les caractéristiques cadastrales. Les résultats ne prouvent pas la localisation du logement.</Note>
        <Segment
          options={[
            ["maison", "Maison"],
            ["terrain", "Terrain"],
            ["appartement", "Appartement"],
          ]}
          value={type}
          onChange={(v) => setType(v as "maison" | "terrain" | "appartement")}
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={styles.field}>
            <Text style={styles.label}>Surface du terrain (m²)</Text>
            <TextInput
              value={terrain}
              onChangeText={setTerrain}
              keyboardType="decimal-pad"
              style={styles.input}
              placeholder="Ex. 486"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          {type === "maison" && (
            <View style={styles.field}>
              <Text style={styles.label}>Surface habitable (m²)</Text>
              <TextInput
                value={habitable}
                onChangeText={setHabitable}
                keyboardType="decimal-pad"
                style={styles.input}
                placeholder="Facultatif"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          )}
        </View>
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
          <Note>Indiquez les chiffres si vous les connaissez. Ils comptent davantage que les lettres. Laissez les valeurs inconnues vides.</Note>
          {(["dpe", "ges"] as const).map(key => (
            <View key={key} style={{gap: 6}}>
              <Text style={styles.label}>{key === "dpe" ? "Classe énergie (DPE)" : "Classe climat (GES)"} · {infos[key] || "À renseigner"}</Text>
              <View style={{flexDirection:"row", flexWrap:"wrap", gap:5}}>
                {["A","B","C","D","E","F","G",""].map(letter => (
                  <Pressable key={letter} accessibilityRole="button" accessibilityState={{selected:infos[key] === letter}}
                    accessibilityLabel={key.toUpperCase() + " " + (letter || "inconnu")}
                    onPress={() => setInfos(prev => ({...prev,[key]:letter}))}
                    style={{minWidth:44,minHeight:44,paddingHorizontal:9,borderRadius:10,alignItems:"center",justifyContent:"center",
                      backgroundColor:infos[key] === letter ? colors.primary : colors.surfaceAlt}}>
                    <Text style={{fontWeight:"700",color:infos[key] === letter ? colors.surface : colors.text}}>{letter || "Inconnu"}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          {champs.map(([key,label,exemple]) => (
            <View key={key} style={{gap:5}}>
              {key === "emprise" && <Text style={ui.h2}>Autres informations</Text>}
              <Text style={styles.label}>{label}</Text>
              <TextInput value={infos[key]} style={styles.input} accessibilityLabel={label}
                keyboardType={key === "dateDpe" ? "default" : "decimal-pad"}
                onChangeText={v => setInfos(prev => ({...prev,[key]:v}))}
                placeholder={exemple} placeholderTextColor={colors.textMuted} />
            </View>
          ))}
          <Note>Le prix et les pièces restent des repères pour votre comparaison. Ils ne changent pas le classement.</Note>
        </>}
        {erreurSaisie && <ErrorText>{erreurSaisie}</ErrorText>}
        <View style={{ gap: 6 }}>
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
                  fontSize: 15,
                  fontWeight: "600",
                  color: colors.text,
                }}
              >
                {commune.nom} ({commune.codePostal})
              </Text>
              <Pressable onPress={() => { version.current++; setCommune(null); }} hitSlop={10}>
                <Text style={{ color: colors.primary, fontWeight: "700" }}>
                  Changer
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              <TextInput
                value={communeQ}
                onChangeText={(v) => { version.current++; setCommunes([]); setCommuneQ(v); }}
                style={styles.input}
                placeholder="Nom ou code postal"
                placeholderTextColor={colors.textMuted}
              />
              {communes.map((c) => (
                <Pressable
                  key={c.code}
                  style={styles.suggestion}
                  onPress={() => { version.current++; setCommune(c); }}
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
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>
            Écart accepté sur la surface du terrain
          </Text>
          <Segment options={TOLERANCES} value={tol} onChange={setTol} />
        </View>
        <Button
          title="Comparer les parcelles"
          onPress={lancer}
          disabled={busy || !!erreurSaisie || type === "appartement" || !commune || !suffisant}
        />
      </Card>

      <Card style={{gap: 10}}>
        <Text style={ui.h2}>Adresse du bien publiée ?</Text>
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
      </Card>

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

      {res && !busy && (
        <>
          <Card style={{ gap: 8 }}>
            <Text style={ui.h2}>
              {res.total === 0 && res.complete
                ? "Aucune parcelle compatible trouvée"
                : res.candidats.length === 0
                  ? "Aucune parcelle exploitable dans les données reçues"
                  : `${res.candidats.length} parcelle${res.candidats.length > 1 ? "s" : ""} affichée${res.candidats.length > 1 ? "s" : ""}`}
            </Text>
            <Text style={ui.sub}>
              {res.total === null ? "Nombre de pistes inconnu."
                : `${res.total} parcelle${res.total > 1 ? "s" : ""} repérée${res.total > 1 ? "s" : ""} avant classement.`}
            </Text>
            <Text style={ui.sub}>{res.examinees} parcelles examinées · bâti disponible pour {res.batiDisponibles}/{res.examinees}</Text>
            {res.diagnostics && <Note>{res.diagnostics}</Note>}
            {!res.complete && <Note>Analyse partielle : le service a limité les résultats ou certaines données manquent. Réduisez l’écart ou réessayez. Les parcelles affichées ne représentent pas nécessairement toutes les possibilités.</Note>}
            {!!terrain && res.total === 0 && res.complete && <Note>Essayez un écart plus large : les annonces arrondissent souvent la surface et un terrain peut couvrir plusieurs parcelles.</Note>}
            {res.candidats.length > 0 && <Text style={ui.sub}>Classement selon le terrain, le bâti et les critères disponibles.</Text>}
          </Card>
          {!!ecartes.length && <Button variant="secondary" title={"Réafficher les parcelles écartées (" + ecartes.length + ")"} onPress={() => setEcartes([])} />}
          {res.candidats.filter(c => !ecartes.includes(c.parcel.idu)).map((c) => {
            const compatibles = c.criteres.filter(k => k.etat === "proche").length;
            const mesures = c.criteres.filter(k => k.etat !== "inconnu").length;
            const niveau =
              c.niveau === "proche" && res.complete
                ? ["Caractéristiques proches", colors.greenDark, colors.greenSoft]
                : c.niveau === "insuffisant"
                  ? ["Données insuffisantes", colors.textMuted, colors.surfaceAlt]
                  : ["À vérifier", colors.warn, colors.warnSoft];
            const adresseDansParcelle = idAdresse === c.parcel.idu ? adresseResultat : null;
            return (
              <View key={c.parcel.idu} style={styles.cand}>
                <ApercuParcelle key={c.parcel.idu + (adresseDansParcelle ? ':adresse' : ':plan')}
                  geometry={c.parcel.geometry} adressePubliee={adresseDansParcelle?.center ?? null} />
                <View style={{gap: 6}}>
                  <Text style={styles.candTitle}>Parcelle {parcelLabel(c.parcel)}</Text>
                  <View style={[styles.badge, {backgroundColor: niveau[2], alignSelf: "flex-start"}]}>
                    <Text style={{fontSize: 12, fontWeight: "700", color: niveau[1]}}>{niveau[0]}</Text>
                  </View>
                  {adresseDansParcelle && <Text style={ui.sub}>Adresse publiée dans cette parcelle : {adresseDansParcelle.label}</Text>}
                  <View style={styles.metrics}>
                    <View style={styles.metric}>
                      <Text style={styles.metricValue}>{Math.round(c.terrain).toLocaleString("fr-FR")} m²</Text>
                      <Text style={styles.metricLabel}>Terrain cadastral</Text>
                    </View>
                    <View style={styles.metric}>
                      <Text style={styles.metricValue}>{c.bati === null ? "Non disponible" : Math.round(c.bati).toLocaleString("fr-FR") + " m²"}</Text>
                      <Text style={styles.metricLabel}>Emprise bâtie au sol</Text>
                    </View>
                  </View>
                  <Text style={styles.label}>{compatibles} sur {mesures} critères vérifiés concordent</Text>
                  {c.criteres.map((critere) => (
                    <View key={critere.nom} style={styles.critere}>
                      <View style={{flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6}}>
                        <Text style={styles.label}>{critere.nom}</Text>
                        <Text style={{fontSize: 12, fontWeight: "700", color: critere.etat === "proche" ? colors.greenDark : colors.textMuted}}>
                          {critere.etat === "proche" ? "Compatible" : critere.etat === "inconnu" ? "Non évalué" : "À vérifier"}
                        </Text>
                      </View>
                      <Text style={{fontSize: 13, lineHeight: 18, color: colors.textMuted}}>{critere.detail}</Text>
                    </View>
                  ))}
                </View>
                <Button variant="secondary" title={choix === c.parcel.idu ? "Mon choix · annuler" : "Retenir cette parcelle"}
                  onPress={() => setChoix(choix === c.parcel.idu ? "" : c.parcel.idu)} />
                <Button variant="secondary" title="Écarter de cette recherche" onPress={() => {
                  if (choix === c.parcel.idu) setChoix("");
                  setEcartes(prev => [...prev,c.parcel.idu]);
                }} />
                <Button title="Voir la parcelle sur la carte" onPress={() => onPickParcel(c.parcel)} />
              </View>
            );
          })}
          {res.candidats.length > 0 && (
            <Note>Les vues de rue montrent les environs publics et ne changent pas le classement. Les surfaces proches ne prouvent pas l’adresse de l’annonce.</Note>
          )}
          <Source>
            Recherche sur la surface cadastrale (Parcellaire Express, IGN) et le
            bâti (BD TOPO), avec les diagnostics ADEME des logements existants depuis juillet 2021. Les annonces donnent des surfaces approximatives :
            le résultat est une piste, pas une certitude. Aucun nom de
            propriétaire n’est affiché.
          </Source>
        </>
      )}
      {browserUrl && (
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
            changerTexte(a.texte);
            setSourceUrl(a.pageUrl || browserUrl);
            setLectureNote([a.suggestionsIgnorees ? "Les annonces suggérées ont été écartées." : null, a.partial ? "Lecture partielle : vérifiez et complétez les champs manquants." : null].filter(Boolean).join(" ") || null);
            appliquer(a, null, host);
          }}
        />
      )}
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
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  field: { flex: 1, gap: 6, minWidth: 0 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text },
  suggestion: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cand: {
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 12,
  },
  badge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  candTitle: {fontSize: 19, fontWeight: "800", color: colors.text},
  critere: {gap: 3, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 7},
  metrics: {flexDirection: "row", gap: 8, flexWrap: "wrap"},
  metric: {flex: 1, minWidth: 105, backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 10, gap: 3},
  metricValue: {fontSize: 15, fontWeight: "800", color: colors.primary},
  metricLabel: {fontSize: 11, color: colors.textMuted},
});
