// Page de confidentialité. Elle décrit ce que l'appli envoie vraiment :
// à relire à chaque nouveau service ajouté dans src/api.
import { View } from 'react-native';
import { Text } from '../components/Texte';
import { Pli } from '../components/Annonce';
import { Card, Note, useUI } from '../components/ui';

const PARTIES: [string, string[]][] = [
  ['Ce qui reste sur votre téléphone', [
    'Vos favoris, vos alertes, votre comparateur, vos projets et vos réglages. Nous ne les recevons pas.',
    'Les fichiers publics de ventes et de bâtiments déjà consultés, pour ne pas les retélécharger.',
    'Si la sauvegarde Android est activée, votre téléphone peut les copier dans votre compte Google. Désinstaller l’appli les efface du téléphone.',
  ]],
  ['Ce qui est envoyé pour vous répondre', [
    'Pour afficher une carte ou une fiche, l’appli interroge directement des services publics ou ouverts : IGN, data.gouv.fr, Géoportail de l’urbanisme, Géorisques, ADEME, ministère chargé du logement, CSTB et Panoramax.',
    'Ils reçoivent l’adresse, la zone de carte, la parcelle ou les critères demandés et, comme tout site consulté, l’adresse internet de votre appareil. Vos favoris ne leur sont pas envoyés.',
    'Pour les photos de rue, l’appli vérifie aussi auprès de son propre serveur, hébergé par Cloudflare, si la vue Google est disponible. Si vous ouvrez une vue Google, Mapillary ou KartaView, leurs propres règles s’appliquent.',
  ]],
  ['Votre position', [
    'Elle est lue seulement quand vous touchez « Me localiser », pour centrer la carte. Elle n’est pas enregistrée, mais les services de carte reçoivent la zone affichée autour de vous.',
  ]],
  ['Les annonces', [
    'Une annonce ouverte dans l’appli est chargée depuis son site, qui peut utiliser des cookies selon ses propres règles.',
    'L’appli y relève les chiffres utiles et la ville. La description, les photos et le nom du vendeur ne sont ni gardés ni envoyés. La ville, les surfaces et le diagnostic servent ensuite à interroger les services publics.',
  ]],
  ['L’aide de l’IA', [
    'Elle est facultative. Si vous la lancez, le texte que vous avez collé est envoyé au serveur de l’appli, chez Cloudflare, pour y repérer des indices. Retirez les noms et numéros de téléphone avant de l’utiliser.',
  ]],
  ['Ce que nous ne faisons pas', [
    'Pas de compte, pas de publicité, pas de mesure d’audience, pas de vente de données. Aucun nom de propriétaire n’est affiché.',
  ]],
  ['Vos droits', [
    'Vous pouvez demander quelles données vous concernent, les faire corriger ou effacer, et saisir la CNIL (cnil.fr).',
  ]],
];

export function ConfidentialiteCard() {
  const ui = useUI();
  return (
    <Card style={{ gap: 6 }}>
      <Text style={ui.h2}>Confidentialité</Text>
      <Text style={ui.sub}>Pas de compte, pas de publicité. Vos favoris restent sur votre téléphone. Votre position n’est lue que si vous touchez « Me localiser ».</Text>
      <View style={{ marginTop: 6 }}>
        {PARTIES.map(([titre, textes]) => (
          <Pli key={titre} titre={titre}>{textes.map((t) => <Text key={t} style={ui.sub}>{t}</Text>)}</Pli>
        ))}
      </View>
      <Note>Version de test privée. Le nom et l’adresse de contact de l’éditeur seront indiqués ici avant la publication.</Note>
    </Card>
  );
}
