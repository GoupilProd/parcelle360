// Parcelle360 · Héritage · ivoire et nuit.
// Les couleurs de carte et d'information sont distinctes des couleurs d'interface.
export const ATLAS = {
  primary: '#103D2B', primaryDark: '#153D30', onPrimary: '#FFFFFF',
  primarySub: '#D5EBDF', hero: '#103D2B', onHero: '#FFFFFF', heroMuted: '#D5EBDF',
  accent: '#82BAA0', accentSoft: '#E7ECD9', green: '#278357', greenDark: '#245C3E', greenSoft: '#E1F1E5',
  built: '#B96F43', blue: '#255DA2', blueSoft: '#E2EBFA', bg: '#FAF7EE', surface: '#FFFCF5',
  surfaceAlt: '#F1EFE4', border: '#D7D6C6', borderStrong: '#A4AF9D',
  text: '#0C3021', textMuted: '#53645A', textSoft: '#3E5249', eyebrow: '#326647',
  warn: '#854514', warnSoft: '#F9E8D3', danger: '#A63128', dangerSoft: '#FBE5DF',
  selection: '#185037', selectionFill: '#90AE74', parcelFill: '#D5E4BC', parcelBackground: '#FAF7EE',
  switchOff: '#A6B0A8', onPhoto: '#FFFFFF',
};
export type Palette = typeof ATLAS;
export const GRAPHITE: Palette = {
  primary: '#BFDEAE', primaryDark: '#A6CB96', onPrimary: '#10291C',
  primarySub: '#215247', hero: '#183F38', onHero: '#F1FFF9', heroMuted: '#C0E5D8',
  accent: '#BACC9D', accentSoft: '#253F2F', green: '#73D4AA', greenDark: '#9AE3BC', greenSoft: '#243E34',
  built: '#E8A679', blue: '#94C4FF', blueSoft: '#263C54', bg: '#0D1D17', surface: '#152B22',
  surfaceAlt: '#203B2E', border: '#375345', borderStrong: '#597663',
  text: '#FBF6E8', textMuted: '#C1CFBC', textSoft: '#E7E8D8', eyebrow: '#9DDBC8',
  warn: '#F0C187', warnSoft: '#493728', danger: '#FFB4AA', dangerSoft: '#522F30',
  selection: '#BFDEAE', selectionFill: '#90B57C', parcelFill: '#30534A', parcelBackground: '#14291F',
  switchOff: '#597663', onPhoto: '#FFFFFF',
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

export const radius = { sm: 5, md: 7, lg: 10, xl: 14 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export function shadowFor(mode: 'light' | 'dark') {
  return {
    shadowColor: mode === 'dark' ? '#000000' : '#17372B',
    shadowOpacity: mode === 'dark' ? 0.22 : 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  };
}
