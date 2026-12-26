// Fonds de carte de la Géoplateforme IGN (WMTS, sans clé, Licence Ouverte 2.0).
const wmts = (layer: string, style: string, format: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=${encodeURIComponent(
    style,
  )}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${encodeURIComponent(format)}`;

export const TILES = {
  plan: wmts('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'normal', 'image/png'),
  ortho: wmts('ORTHOIMAGERY.ORTHOPHOTOS', 'normal', 'image/jpeg'),
  cadastre: wmts('CADASTRALPARCELS.PARCELLAIRE_EXPRESS', 'PCI vecteur', 'image/png'),
};

// Zones inondables (Géorisques, WMS) : enveloppes approchées (EAIP) et surfaces inondables
// des territoires à risque important (TRI), aléas faible, moyen et fort.
const INONDATION_LAYERS = ['MASQ_EAIP', 'ALEA_SYNT_01_04FAI_FXX', 'ALEA_SYNT_01_02MOY_FXX', 'ALEA_SYNT_01_01FOR_FXX', 'ALEA_SYNT_03_02MOY_FXX'];
export const INONDATION_TILES =
  'https://www.georisques.gouv.fr/services?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&FORMAT=image%2Fpng&TRANSPARENT=true' +
  `&LAYERS=${INONDATION_LAYERS.join(',')}&STYLES=&CRS=EPSG%3A3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}`;

export const ATTRIBUTION = '© IGN Géoplateforme · cadastre DGFiP';

// Style de base minimal : les fonds sont ajoutés comme sources dans la carte.
export const BASE_STYLE = {
  version: 8 as const,
  // Lettres des étiquettes, embarquées dans l'appli Android (scripts/lettres-carte.py, plugins/lettres-carte.js)
  glyphs: 'asset://glyphs/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'fond', type: 'background' as const, paint: { 'background-color': '#F6EEE3' } }],
};

export const LABEL_FONT = ['SofiaSans-600'];
