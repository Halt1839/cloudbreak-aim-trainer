// The end-of-round score for every drill except the fly trainer, which counts its own points (src/fly.js).
// gunKills leaves out melee kills, so shots per kill only measures the gun.
export function roundScore({ kills, gunKills, shots, hits, heads }) {
  const accuracy = shots ? kills * (hits / shots) : 0;
  const headshots = hits ? kills * 2 * (heads / hits) : 0;
  const shotsPerKill = gunKills ? shots / gunKills : 0;
  return { accuracy, headshots, shotsPerKill, total: Math.round((accuracy + headshots) * shotsPerKill) };
}
