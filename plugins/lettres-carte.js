// Copie les lettres de la carte dans l'appli Android : la carte n'a plus besoin d'un site extérieur pour écrire.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const varint = (n) => (n > 127 ? [(n & 127) | 128, ...varint(n >> 7)] : [n]);
const champ = (no, octets) => Buffer.concat([Buffer.from([(no << 3) | 2, ...varint(octets.length)]), octets]);

module.exports = (config) =>
  withDangerousMod(config, ['android', (c) => {
    const source = path.join(c.modRequest.projectRoot, 'assets/glyphs');
    const cible = path.join(c.modRequest.platformProjectRoot, 'app/src/main/assets/glyphs');
    fs.cpSync(source, cible, { recursive: true });
    // Un caractère rare (hors des plages dessinées) est ignoré au lieu de faire disparaître toute l'étiquette.
    for (const police of fs.readdirSync(cible)) {
      for (let i = 0; i < 65536; i += 256) {
        const plage = `${i}-${i + 255}`;
        const f = path.join(cible, police, `${plage}.pbf`);
        if (!fs.existsSync(f)) fs.writeFileSync(f, champ(1, Buffer.concat([champ(1, Buffer.from(police)), champ(2, Buffer.from(plage))])));
      }
    }
    return c;
  }]);
