// The dots and lines the tracker sees, over the picture. p: points as [x, y], 0 to 1. A hand with 0 as its third number is hidden, and gets a ring.
import { neck } from '../model/form.js';
import { torso } from '../model/judge.js';
export const LINES = [[11, 12], [12, 24], [24, 23], [23, 11], [23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16]];
export const dot = (h, lead) => (!lead ? '#fff' : h === lead ? '#00C896' : '#FFB800'), HANDS = [[15, 'L'], [16, 'R']];
export const BAG = '#7CC4FF', WRONG = '#FF5C6C';
// His head: a ring, a neck, and a line from his ears out past his nose, so you can see it tip. p in picture sizes. line: how far his nose may sit above his shoulders before that counts as chin up, once he has shown his guard.
export function headOf(p, line) {
  const T = torso(p), ear = [(p[7][0] + p[8][0]) / 2, (p[7][1] + p[8][1]) / 2], n = p[0], c = [(ear[0] * 2 + n[0]) / 3, (ear[1] * 2 + n[1]) / 3 - T * 0.03], r = T * 0.25, s = [(p[11][0] + p[12][0]) / 2, (p[11][1] + p[12][1]) / 2], d = Math.hypot(s[0] - c[0], s[1] - c[1]) || 1;
  return { x: c[0], y: c[1], r, neck: [c[0] + ((s[0] - c[0]) * r) / d, c[1] + ((s[1] - c[1]) * r) / d, s[0], s[1]], look: [ear[0], ear[1], n[0] + (n[0] - ear[0]) * 0.35, n[1] + (n[1] - ear[1]) * 0.35], color: line && neck(p, T) > line ? WRONG : '#fff' };
}
export function Body({ p, W, H, lead, bag, chin }) {
  if (!p) return null; const at = (i) => [p[i][0] * W, p[i][1] * H], k = H / 100, h = headOf(p.map((q) => [q[0] * W, q[1] * H]), chin);
  return <svg className="bodyLines" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
    {bag && <rect className="bagBox" x={bag[0] * W} y={bag[1] * H} width={bag[2] * W} height={bag[3] * H} rx={k * 1.5} fill="none" stroke={BAG} strokeWidth={k * 0.6} strokeDasharray={`${k * 2} ${k * 1.4}`} />}
    {LINES.map(([a, b]) => { const [x1, y1] = at(a), [x2, y2] = at(b); return <line key={a + '-' + b} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeOpacity=".85" strokeWidth={k * 0.9} strokeLinecap="round" />; })}
    <g className="head" fill="none" stroke={h.color} strokeWidth={k * 0.9} strokeLinecap="round"><circle cx={h.x} cy={h.y} r={h.r} />{[h.neck, h.look].map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />)}</g>
    {HANDS.map(([i, h]) => { const [x, y] = at(i); return <circle key={h} cx={x} cy={y} r={k * 2.6} fill={dot(h, lead)} {...(p[i][2] === 0 ? { fillOpacity: 0.15, stroke: dot(h, lead), strokeWidth: k * 0.7 } : {})} />; })}
  </svg>;
}
