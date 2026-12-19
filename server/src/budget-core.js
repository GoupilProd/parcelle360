// Une seule ligne persistante par journée UTC. Une réservation n'est jamais remboursée,
// même si l'inférence échoue : aucune course ni réessai ne peut dépasser le plafond.
export const DAILY_LIMIT = 15;
export function jourUTC(date = new Date()) { return date.toISOString().slice(0, 10); }
export function reserveSQL(sql, day, limit = DAILY_LIMIT) {
  const count = sql.exec(
    'INSERT INTO budget (day, used) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<? RETURNING used',
    day, limit
  ).toArray();
  return count.length === 1;
}
