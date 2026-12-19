import { useState } from 'react';
import { Text } from 'react-native';
import type { Parcel } from '../api/cadastre';
import type { ParcelData } from '../state/useParcelData';
import { partagerRapport } from '../report/rapport';
import { useTheme } from '../ThemeProvider';
import { Button } from './ui';

/** Crée le rapport PDF de la parcelle et ouvre le partage (enregistrer, envoyer…). */
export function BoutonRapport({ parcel, data, ces }: { parcel: Parcel; data: ParcelData; ces?: number | null }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = [data.buildings, data.zoning, data.risks, data.ventes].some((x) => x.status === 'loading');
  return (
    <>
      <Button
        variant="secondary"
        title={busy ? 'Création du PDF…' : pending ? 'Rapport PDF (chargement des données…)' : 'Télécharger le rapport PDF'}
        disabled={busy || pending}
        onPress={async () => {
          setBusy(true);
          setError(null);
          try {
            await partagerRapport(parcel, data, ces);
          } catch {
            setError("Le PDF n'a pas pu être créé. Réessayez.");
          } finally {
            setBusy(false);
          }
        }}
      />
      {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}
    </>
  );
}

