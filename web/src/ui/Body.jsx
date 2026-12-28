// The dots and lines the tracker sees, over the picture. p: points as [x, y], 0 to 1. A hand with 0 as its third number is hidden, and gets a ring.
export const LINES = [[11, 12], [12, 24], [24, 23], [23, 11], [23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16]];
export const dot = (h, lead) => (!lead ? '#fff' : h === lead ? '#00C896' : '#FFB800'), HANDS = [[15, 'L'], [16, 'R']];
export const BAG = '#7CC4FF';
export function Body({ p, W, H, lead, bag }) {
  if (!p) return null; const at = (i) => [p[i][0] * W, p[i][1] * H], k = H / 100;
  return <svg className="bodyLines" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
    {bag && <rect className="bagBox" x={bag[0] * W} y={bag[1] * H} width={bag[2] * W} height={bag[3] * H} rx={k * 1.5} fill="none" stroke={BAG} strokeWidth={k * 0.6} strokeDasharray={`${k * 2} ${k * 1.4}`} />}
    {LINES.map(([a, b]) => { const [x1, y1] = at(a), [x2, y2] = at(b); return <line key={a + '-' + b} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeOpacity=".85" strokeWidth={k * 0.9} strokeLinecap="round" />; })}
    {HANDS.map(([i, h]) => { const [x, y] = at(i); return <circle key={h} cx={x} cy={y} r={k * 2.6} fill={dot(h, lead)} {...(p[i][2] === 0 ? { fillOpacity: 0.15, stroke: dot(h, lead), strokeWidth: k * 0.7 } : {})} />; })}
  </svg>;
}
