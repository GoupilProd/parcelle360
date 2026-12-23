import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';
import { police } from '../theme';

// Tous les textes de l'appli passent par ici pour garder la même police.
// Un style peut la remplacer (chiffres étroits).
const base = { fontFamily: police };
export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[base, style]} />;
}
export function TextInput({ style, ...props }: TextInputProps) {
  return <RNTextInput {...props} style={[base, style]} />;
}
