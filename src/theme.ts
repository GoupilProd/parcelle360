// Parcelle360 · Atlas (clair) et Graphite (sombre).
// Les couleurs de carte et d'information sont distinctes des couleurs d'interface.
export const ATLAS = {
  primary: '#1D5943', primaryDark: '#153D30', onPrimary: '#FFFFFF',
  primarySub: '#D5EBDF', hero: '#1D5943', onHero: '#FFFFFF', heroMuted: '#D5EBDF',
  accent: '#82BAA0', accentSoft: '#E1EDE1', green: '#278357', greenDark: '#245C3E', greenSoft: '#E1F1E5',
  built: '#B96F43', blue: '#255DA2', blueSoft: '#E2EBFA', bg: '#F7F6F0', surface: '#FFFDF8',
  surfaceAlt: '#F0F1E9', border: '#DDE2D9', borderStrong: '#C4CCC2',
  text: '#19352C', textMuted: '#53645A', textSoft: '#3E5249', eyebrow: '#326647',
  warn: '#854514', warnSoft: '#F9E8D3', danger: '#A63128', dangerSoft: '#FBE5DF',
  selection: '#B56A43', selectionFill: '#D99C68', parcelFill: '#F6E5CB', parcelBackground: '#F0EFE5',
  switchOff: '#A6B0A8', onPhoto: '#FFFFFF',
};
export type Palette = typeof ATLAS;
export const GRAPHITE: Palette = {
  primary: '#7DE1C6', primaryDark: '#57C5AA', onPrimary: '#122B26',
  primarySub: '#215247', hero: '#183F38', onHero: '#F1FFF9', heroMuted: '#C0E5D8',
  accent: '#70CDB4', accentSoft: '#253E3B', green: '#73D4AA', greenDark: '#9AE3BC', greenSoft: '#243E34',
  built: '#E8A679', blue: '#94C4FF', blueSoft: '#263C54', bg: '#141D24', surface: '#202C35',
  surfaceAlt: '#273741', border: '#394A55', borderStrong: '#52646E',
  text: '#F1F6F4', textMuted: '#BBCBD2', textSoft: '#D7E2E5', eyebrow: '#9DDBC8',
  warn: '#F0C187', warnSoft: '#493728', danger: '#FFB4AA', dangerSoft: '#522F30',
  selection: '#7DE1C6', selectionFill: '#55C8A8', parcelFill: '#30534A', parcelBackground: '#26353C',
  switchOff: '#52646E', onPhoto: '#FFFFFF',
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

export const radius = { sm: 10, md: 14, lg: 18, xl: 24 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export function shadowFor(mode: 'light' | 'dark') {
  return {
    shadowColor: mode === 'dark' ? '#000000' : '#17372B',
    shadowOpacity: mode === 'dark' ? 0.3 : 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  };
}
