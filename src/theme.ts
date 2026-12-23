// Parcelle360 · Plan de géomètre · jour et nuit.
// Une couleur, un sens : rose = bâti existant, jaune = encore constructible,
// vert = laissé libre, bleu = eau. Le jaune (buildable) ne sert à rien d'autre.
export const ATLAS = {
  primary: '#1D2B64', primaryDark: '#141F4C', onPrimary: '#FFFFFF',
  primarySub: '#DDE2F3', hero: '#1D2B64', onHero: '#FFFFFF', heroMuted: '#DDE2F3',
  accent: '#DCE9CB', accentSoft: '#EDF0F9', green: '#7FA65A', greenDark: '#2F5222', greenSoft: '#DCE9CB',
  built: '#F4BDB8', builtLine: '#A3243F', blue: '#1F6FA8', blueSoft: '#D3E8F6', bg: '#FFFFFF', surface: '#FFFFFF',
  surfaceAlt: '#EDF0F9', border: '#C3C8DC', borderStrong: '#1D2B64',
  text: '#1D2B64', textMuted: '#525C85', textSoft: '#3A4679', eyebrow: '#525C85',
  warn: '#7A4300', warnSoft: '#FBE7D6', danger: '#A3243F', dangerSoft: '#FBE4E3',
  selection: '#1D2B64', selectionFill: '#FFFFFF', parcelFill: '#DCE9CB', parcelBackground: '#FFFFFF',
  buildable: '#FFD642', onBuildable: '#141F4C', pin: '#A3243F', onPin: '#FFFFFF',
  switchOff: '#8B93B5', onPhoto: '#FFFFFF',
};
export type Palette = typeof ATLAS;
export const GRAPHITE: Palette = {
  primary: '#E9EDFB', primaryDark: '#C9D1F0', onPrimary: '#10183A',
  primarySub: '#2A3668', hero: '#1F2B62', onHero: '#E9EDFB', heroMuted: '#C5CDEE',
  accent: '#27493F', accentSoft: '#1C2750', green: '#6FA48F', greenDark: '#CFEBDD', greenSoft: '#27493F',
  built: '#8A4350', builtLine: '#F0A3A8', blue: '#7FC0EA', blueSoft: '#1B4160', bg: '#10183A', surface: '#10183A',
  surfaceAlt: '#1C2750', border: '#56639C', borderStrong: '#E9EDFB',
  text: '#E9EDFB', textMuted: '#A9B4DC', textSoft: '#CDD5F2', eyebrow: '#A9B4DC',
  warn: '#F6C48C', warnSoft: '#4A3322', danger: '#FFB0B8', dangerSoft: '#53262F',
  selection: '#E9EDFB', selectionFill: '#10183A', parcelFill: '#27493F', parcelBackground: '#10183A',
  buildable: '#FFD642', onBuildable: '#10183A', pin: '#EC5F7B', onPin: '#10183A',
  switchOff: '#56639C', onPhoto: '#FFFFFF',
};
export type ThemePreference = 'system' | 'light' | 'dark';
export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}
export function resolveTheme(preference: ThemePreference, system: string | null | undefined): 'light' | 'dark' {
  return preference === 'system' ? system === 'dark' ? 'dark' : 'light' : preference;
}
export function paletteFor(mode: 'light' | 'dark'): Palette {
  return mode === 'dark' ? GRAPHITE : ATLAS;
}

export const radius = { sm: 4, md: 8, lg: 8, xl: 12 };
// Polices embarquées (assets/fonts, licence OFL), déclarées dans app.json.
export const police = 'Sofia Sans';
export const chiffres = 'Sofia Sans Extra Condensed';
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export function shadowFor(mode: 'light' | 'dark') {
  return {
    shadowColor: mode === 'dark' ? '#000000' : '#141F4C',
    shadowOpacity: mode === 'dark' ? 0.22 : 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  };
}
