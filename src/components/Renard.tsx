// Le Pisteur : une tête de renard en forme de repère de carte, dont le museau montre l'endroit.
import Svg, { Circle, Path } from 'react-native-svg';

const ROUX = '#EE7A33', CREME = '#FFF6EA', ENCRE = '#141F4C';

/** `contour` détache le renard du fond : encre le jour, clair la nuit. */
export function Renard({ taille = 64, contour = ENCRE }: { taille?: number; contour?: string }) {
  return (
    <Svg width={taille} height={taille * 1.12} viewBox="0 0 100 112" accessible={false}>
      <Path d="M12 6C9 22 8 34 9 47C11 68 30 84 50 107C70 84 89 68 91 47C92 34 91 22 88 6C77 10 68 16 61 23C54 21 46 21 39 23C32 16 23 10 12 6z" fill={ROUX} stroke={contour} strokeWidth={5} strokeLinejoin="round" />
      <Path d="M18 15C17 23 16 30 17 37L32 27C28 22 23 18 18 15zM82 15C83 23 84 30 83 37L68 27C72 22 77 18 82 15z" fill={ENCRE} />
      <Path d="M12 52C23 51 35 56 41 66C44 70 47 71 50 71C53 71 56 70 59 66C65 56 77 51 88 52C85 69 69 82 50 103C31 82 15 69 12 52z" fill={CREME} />
      <Circle cx={33} cy={49} r={5} fill={ENCRE} /><Circle cx={67} cy={49} r={5} fill={ENCRE} />
      <Path d="M42.5 76C42.5 72.5 46 71.5 50 71.5C54 71.5 57.5 72.5 57.5 76C57.5 80 52.5 83.5 50 83.5C47.5 83.5 42.5 80 42.5 76z" fill={ENCRE} />
      <Path d="M50 83V87M50 87C48 90.5 44.5 90.5 42.5 88.5M50 87C52 90.5 55.5 90.5 57.5 88.5" fill="none" stroke={ENCRE} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}
