type Point = { rang: number; at: [number, number] };

// Position en pixels sur le plan entier, au zoom donné (tuiles de 512 px).
function pixels([lon, lat]: [number, number], zoom: number) {
  const monde = 512 * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [((lon + 180) / 360) * monde, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * monde];
}

/**
 * Pistes qui gardent leur numéro sans se chevaucher : la piste choisie, puis les mieux classées.
 * Les autres se réduisent à un point, jusqu'à ce qu'on zoome.
 */
export function reperesNumerotes(points: Point[], choisie: number, zoom: number, ecart = 38): Set<number> {
  const poses: number[][] = [];
  const numerotes = new Set<number>();
  for (const p of [...points].sort((a, b) => Number(b.rang === choisie) - Number(a.rang === choisie) || a.rang - b.rang)) {
    const [x, y] = pixels(p.at, zoom);
    if (poses.some(([a, b]) => Math.hypot(a - x, b - y) < ecart)) continue;
    poses.push([x, y]);
    numerotes.add(p.rang);
  }
  return numerotes;
}

/** Zoom qui fait tenir une zone dans un cadre. Sert avant le premier mouvement de carte. */
export function zoomPour([o, s, e, n]: [number, number, number, number], largeur: number, hauteur: number) {
  const [x1, y1] = pixels([o, n], 0);
  const [x2, y2] = pixels([e, s], 0);
  return Math.max(0, Math.min(19, Math.log2(Math.min(Math.max(1, largeur) / Math.max(1e-9, x2 - x1), Math.max(1, hauteur) / Math.max(1e-9, y2 - y1)))));
}
