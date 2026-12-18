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

export const ATTRIBUTION = '© IGN Géoplateforme · cadastre DGFiP';

// Style de base minimal : les fonds sont ajoutés comme sources dans la carte.
export const BASE_STYLE = {
  version: 8 as const,
  sources: {},
  layers: [{ id: 'fond', type: 'background' as const, paint: { 'background-color': '#F6EEE3' } }],
};
