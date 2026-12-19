// Distances en points logiques. La barre laisse les petits mouvements aux onglets.
export function verticalDrag(dx: number, dy: number, fingers: number) {
  return fingers === 1 && Math.abs(dy) >= 9 && Math.abs(dy) > Math.abs(dx) * 1.3;
}

export function scrollTarget(start: number, dy: number, limit: number, velocity = 0) {
  const momentum = Number.isFinite(velocity) && Math.abs(velocity) >= 0.25
    ? Math.max(-320, Math.min(320, velocity * 160)) : 0;
  return Math.max(0, Math.min(Math.max(0, limit), start - dy - momentum));
}
