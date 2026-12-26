// Garde les fichiers de ventes dans l'espace temporaire du téléphone : un fichier de grande ville
// pèse plusieurs Mo et ne change que deux fois par an. Android peut vider cet espace s'il manque de place.
import { Directory, File, Paths } from 'expo-file-system';
import { brancherCache } from '../api/ventes';

const JOUR = 86400_000, DUREE = 30 * JOUR, MAX_OCTETS = 120e6;

try {
  const dossier = new Directory(Paths.cache, 'ventes');
  if (!dossier.exists) dossier.create({ intermediates: true });
  let total = 0;
  const fichiers = dossier.list().filter((f): f is File => f instanceof File)
    .sort((a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0));
  for (const f of fichiers) {
    total += f.size;
    if (total > MAX_OCTETS || Date.now() - (f.modificationTime ?? 0) > 6 * DUREE) f.delete();
  }
  brancherCache({
    async lire(nom) {
      const f = new File(dossier, nom);
      return f.exists ? { texte: await f.text(), recent: Date.now() - (f.modificationTime ?? 0) < DUREE } : null;
    },
    async ecrire(nom, texte) {
      const f = new File(dossier, nom);
      if (!f.exists) f.create();
      await f.write(texte);
    },
  });
} catch {
  // Sans cet espace, les fichiers sont simplement retéléchargés.
}
