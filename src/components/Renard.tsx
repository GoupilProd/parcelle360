// Le Pisteur : une tête de renard en forme de repère de carte, dont le museau montre l'endroit.
import Svg, { Circle, Path } from 'react-native-svg';

const ROUX = '#EE7A33', CREME = '#FFF6EA', ENCRE = '#141F4C';

/** `contour` détache le renard du fond : encre le jour, clair la nuit. */
export function Renard({ taille = 64, contour = ENCRE }: { taille?: number; contour?: string }) {
  return (
    <Svg width={taille} height={taille * 1.12} viewBox="0 0 100 112" accessible={false}>
      <Path d="M12 6C9 22 8 34 9 47C11 68 30 84 50 107C70 84 89 68 91 47C92 34 91 22 88 6C77 10 68 16 61 23C54 21 46 21 39 23C32 16 23 10 12 6z" fill={ROUX} stroke={contour} strokeWidth={5} strokeLinejoin="round" />
      <Path d="M18 15C17 23 16 30 17 37L32 27C28 22 23 18 18 15zM82 15C83 23 84 30 83 37L68 27C72 22 77 18 82 15z" fill={ENCRE} />
      <Path d="M12 52C22 52 34 57 39 70C42 78 46 84 50 88C54 84 58 78 61 70C66 57 78 52 88 52C85 69 69 82 50 103C31 82 15 69 12 52z" fill={CREME} />
      <Circle cx={33} cy={49} r={5} fill={ENCRE} /><Circle cx={67} cy={49} r={5} fill={ENCRE} />
      <Path d="M42 89C46 86 54 86 58 89C57 95 53 99 50 102C47 99 43 95 42 89z" fill={ENCRE} />
    </Svg>
  );
}
