// Retrouver la parcelle d'une annonce : on colle le texte de l'annonce, l'appli en tire la commune
// et les surfaces, puis cherche les parcelles du cadastre qui correspondent.
import { useEffect, useState } from "react";
import { AnnonceBrowser } from "../components/AnnonceBrowser";
import { PhotoRue } from "../components/PhotoRue";
import { pointOnSurface, type LngLat } from "../geo/geometry";
import {
  Linking,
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
import { colors } from "../theme";
import {
  Button,
  Card,
  ErrorText,
  Eyebrow,
  Loading,
  Note,
  Source,
  s as ui,
} from "../components/ui";
import { ParcelShape } from "../components/ParcelShape";
import { Segment } from "./CriteresView";

type Props = {
  onPickParcel: (p: Parcel) => void;
  sharedUrl?: string | null;
  onSharedHandled?: () => void;
};

const TOLERANCES: [string, string][] = [
  ["0.02", "± 2 %"],
  ["0.05", "± 5 %"],
  ["0.1", "± 10 %"],
];

export function AnnonceView({
  onPickParcel,
  sharedUrl,
  onSharedHandled,
}: Props) {
  const [texte, setTexte] = useState("");
  const [browserUrl, setBrowserUrl] = useState<string | null>(null);
  const [centre, setCentre] = useState<LngLat | null>(null);
  const [luDepuis, setLuDepuis] = useState<string | null>(null);
  const [lu, setLu] = useState<Annonce | null>(null);
  const [type, setType] = useState<"maison" | "terrain">("maison");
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

  const lien = texte.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? null;
  const lienSeul = !!lien && texte.replace(lien, "").trim().length < 40;

  // Annonce partagée depuis une autre appli (Leboncoin → Partager → Parcelle360)
  useEffect(() => {
    if (!sharedUrl) return;
    setTexte(sharedUrl);
    const u = sharedUrl.match(/https?:\/\/[^\s"'<>]+/i)?.[0];
    if (u) setBrowserUrl(u);
    onSharedHandled?.();
  }, [sharedUrl]);

  useEffect(() => {
    if (commune) return;
    const q = communeQ.trim();
    if (q.length < 2) {
      setCommunes([]);
      return;
    }
    const t = setTimeout(
      () =>
        communesPour(q)
          .then(setCommunes)
          .catch(() => setCommunes([])),
      350,
    );
    return () => clearTimeout(t);
  }, [communeQ, commune]);

  const lire = () => appliquer(lireAnnonce(texte), null, null);

  const appliquer = async (
    a: Annonce,
    c: LngLat | null,
    source: string | null,
  ) => {
    setCentre(c);
    setLuDepuis(source);
    setLu(a);
    setRes(null);
    setError(null);
    if (a.type === "terrain" || a.type === "maison") setType(a.type);
    setTerrain(a.terrain ? String(a.terrain) : "");
    setHabitable(a.habitable ? String(a.habitable) : "");
    const q = [a.ville, a.codePostal].filter(Boolean).join(" ");
    setCommune(null);
    setCommuneQ(q);
    if (q) {
      try {
        const list = await communesPour(q);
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

  const num = (v: string) => {
    const x = Number(v.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(x) && x > 0 ? Math.round(x) : null;
  };

  const lancer = async () => {
    if (!commune || !num(terrain)) return;
    setBusy(true);
    setError(null);
    setRes(null);
    setProgress(null);
    try {
      const r = await chercherParcelles(
        commune.code,
        {
          type,
          terrain: num(terrain),
          habitable: type === "maison" ? num(habitable) : null,
          pieces: null,
          prix: null,
          codePostal: null,
          ville: null,
        },
        Number(tol),
        (d, t) => setProgress([d, t]),
        centre,
      );
      setRes(r);
    } catch {
      setError(
        "Le cadastre ne répond pas pour le moment. Réessayez dans un instant.",
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={ui.sub}>
        Une annonce de maison ou de terrain (Leboncoin, SeLoger…) ? Collez son
        texte : l'appli cherche dans le cadastre les parcelles de la commune qui
        ont la même surface.
      </Text>

      <Card style={{ gap: 10 }}>
        <Eyebrow>1. L'ANNONCE</Eyebrow>
        <TextInput
          value={texte}
          onChangeText={setTexte}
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
            title="Lire le texte collé"
            variant="secondary"
            disabled={texte.trim().length < 5}
            onPress={lire}
          />
        )}
        {!lien && (
          <Text style={{ fontSize: 12, color: colors.textMuted }}>
            Astuce : dans l'appli Leboncoin, touchez Partager puis Parcelle360
            sur une annonce, elle s'ouvrira directement ici.
          </Text>
        )}
        {luDepuis && (
          <Note>
            Informations lues sur {luDepuis}. Vérifiez-les ci-dessous.
          </Note>
        )}
        {lu && !lu.terrain && lu.type !== "appartement" && (
          <Note>
            Aucune surface de terrain trouvée dans le texte : saisissez-la
            ci-dessous si l'annonce la donne.
          </Note>
        )}
        {lu?.type === "appartement" && (
          <Note>
            C'est un appartement : il partage la parcelle de son immeuble, la
            surface du terrain ne permet pas de le retrouver. Cherchez plutôt
            l'adresse dans « Adresse ».
          </Note>
        )}
      </Card>

      <Card style={{ gap: 12 }}>
        <Eyebrow>2. VÉRIFIEZ LES INFORMATIONS</Eyebrow>
        <Segment
          options={[
            ["maison", "Maison"],
            ["terrain", "Terrain à bâtir"],
          ]}
          value={type}
          onChange={(v) => setType(v as "maison" | "terrain")}
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={styles.field}>
            <Text style={styles.label}>Surface du terrain (m²)</Text>
            <TextInput
              value={terrain}
              onChangeText={setTerrain}
              keyboardType="numeric"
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
                keyboardType="numeric"
                style={styles.input}
                placeholder="Facultatif"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          )}
        </View>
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
              <Pressable onPress={() => setCommune(null)} hitSlop={10}>
                <Text style={{ color: colors.primary, fontWeight: "700" }}>
                  Changer
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              <TextInput
                value={communeQ}
                onChangeText={setCommuneQ}
                style={styles.input}
                placeholder="Nom ou code postal"
                placeholderTextColor={colors.textMuted}
              />
              {communes.map((c) => (
                <Pressable
                  key={c.code}
                  style={styles.suggestion}
                  onPress={() => setCommune(c)}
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
          title="Chercher la parcelle"
          onPress={lancer}
          disabled={busy || !commune || !num(terrain)}
        />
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
          <Text style={ui.h2}>
            {res.total === 0
              ? "Aucune parcelle de cette surface"
              : `${res.total} parcelle${res.total > 1 ? "s" : ""} de cette surface${res.total > res.candidats.length ? `, les ${res.candidats.length} plus probables` : ""}`}
          </Text>
          {res.total === 0 && (
            <Note>
              Essayez un écart plus large : les annonces arrondissent souvent la
              surface. Le terrain peut aussi être fait de plusieurs parcelles,
              ou se trouver dans une commune voisine.
            </Note>
          )}
          {res.trop && (
            <Note>
              Beaucoup de parcelles ont cette surface : réduisez l'écart pour un
              classement plus fiable.
            </Note>
          )}
          {res.candidats.map((c) => {
            const niveau =
              c.score >= 85
                ? ["Très probable", colors.greenDark, colors.greenSoft]
                : c.score >= 60
                  ? ["Possible", "#7A4700", "#FFF1DB"]
                  : ["Peu probable", colors.textMuted, "#F1F5F3"];
            return (
              <View key={c.parcel.idu} style={styles.cand}>
                <PhotoRue point={pointOnSurface(c.parcel.geometry)} />
                <Pressable
                  style={{
                    flexDirection: "row",
                    gap: 12,
                    alignItems: "center",
                  }}
                  onPress={() => onPickParcel(c.parcel)}
                  accessibilityLabel={`Voir la parcelle ${parcelLabel(c.parcel)}`}
                >
                  <ParcelShape
                    parcel={c.parcel.geometry}
                    width={64}
                    height={64}
                    padding={6}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: "700",
                          color: colors.text,
                        }}
                      >
                        Parcelle {parcelLabel(c.parcel)}
                      </Text>
                      <View
                        style={[styles.badge, { backgroundColor: niveau[2] }]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "800",
                            color: niveau[1],
                          }}
                        >
                          {niveau[0]}
                        </Text>
                      </View>
                    </View>
                    {c.raisons.map((r) => (
                      <Text
                        key={r}
                        style={{ fontSize: 13, color: colors.textMuted }}
                      >
                        {r}
                      </Text>
                    ))}
                    <Pressable
                      onPress={() => ouvrirGoogleMaps(c.parcel)}
                      hitSlop={8}
                      style={styles.gmaps}
                      accessibilityRole="link"
                      accessibilityLabel={`Ouvrir la parcelle ${parcelLabel(c.parcel)} dans Google Maps`}
                    >
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: "700",
                          color: colors.primary,
                        }}
                      >
                        Voir dans Google Maps ↗
                      </Text>
                    </Pressable>
                  </View>
                </Pressable>
              </View>
            );
          })}
          {res.candidats.length > 0 && (
            <Note>
              Comparez la photo de rue avec celles de l'annonce (façade, toit,
              portail). Touchez une parcelle pour la voir sur la carte et sa
              photo aérienne (bouton Satellite), ou la photo pour l'ouvrir en
              grand dans Panoramax.
            </Note>
          )}
          <Source>
            Recherche sur la surface cadastrale (Parcellaire Express, IGN) et le
            bâti (BD TOPO). Les annonces donnent des surfaces approximatives :
            le résultat est une piste, pas une certitude. Aucun nom de
            propriétaire n'est affiché.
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
              host = new URL(browserUrl).hostname.replace(/^www\./, "");
            } catch {
              // adresse illisible
            }
            setBrowserUrl(null);
            appliquer(a, a.centre, host);
          }}
        />
      )}
    </ScrollView>
  );
}

/** Ouvre Google Maps (appli ou site) centré sur la parcelle. */
function ouvrirGoogleMaps(p: Parcel) {
  const pt = pointOnSurface(p.geometry);
  if (!pt) return;
  const q = `${pt[1].toFixed(6)},${pt[0].toFixed(6)}`;
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`).catch(
    () => {},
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

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: "#FFFFFF",
  },
  field: { flex: 1, gap: 6, minWidth: 0 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text },
  suggestion: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#EEF1F0",
  },
  cand: {
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
  },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  gmaps: { alignSelf: "flex-start", minHeight: 36, justifyContent: "center" },
});
