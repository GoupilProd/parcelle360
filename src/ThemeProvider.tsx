import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ATLAS, paletteFor, shadowFor, isThemePreference, resolveTheme, type Palette, type ThemePreference } from './theme';

const STORAGE_KEY = 'parcelle360:appearance:v1';
type Theme = {
  colors: Palette;
  shadow: ReturnType<typeof shadowFor>;
  mode: 'light' | 'dark';
  preference: ThemePreference;
  setPreference: (value: ThemePreference) => void;
};
const ThemeContext = createContext<Theme>({
  colors: ATLAS, shadow: shadowFor('light'), mode: 'light', preference: 'system', setPreference: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setValue] = useState<ThemePreference>('system');
  const chosen = useRef(false);
  const writes = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY).then(value => {
      if (alive && !chosen.current && isThemePreference(value)) setValue(value);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const mode = resolveTheme(preference, system);
  useEffect(() => { SystemUI.setBackgroundColorAsync(paletteFor(mode).bg).catch(() => {}); }, [mode]);
  const theme = useMemo<Theme>(() => ({
    colors: paletteFor(mode), shadow: shadowFor(mode), mode, preference,
    setPreference: value => {
      chosen.current = true;
      setValue(value);
      // Sérialise les écritures lors d'un changement rapide de thème.
      writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(STORAGE_KEY, value)).catch(() => {});
    },
  }), [mode, preference]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
export function useTheme() { return useContext(ThemeContext); }

// Les styles sont recréés seulement lorsque la palette change, non à chaque interaction.
export function useThemedStyles<T>(factory: (colors: Palette) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [factory, colors]);
}
