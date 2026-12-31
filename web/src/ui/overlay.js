// Draws what the tracker saw onto a picture: lines, glove dots, and the call with its tick or cross. For the videos that get saved.
import { punchLabel, formText, split } from '../model/calls.js';
import { BAG, HANDS, LINES, dot, headOf } from './Body.jsx';

export function overlay(g, W, H, p, lead, call, bag, chin, note) {
  const k = Math.min(W, H) / 100;
  if (bag) { g.strokeStyle = BAG; g.lineWidth = k * 0.6; g.setLineDash([k * 2, k * 1.4]); g.beginPath(); g.roundRect(bag[0] * W, bag[1] * H, bag[2] * W, bag[3] * H, k * 1.5); g.stroke(); g.setLineDash([]); }
  if (p) {
    g.strokeStyle = '#ffffffd9'; g.lineWidth = k * 0.9; g.lineCap = 'round'; g.beginPath(); for (const [a, b] of LINES) { g.moveTo(p[a][0], p[a][1]); g.lineTo(p[b][0], p[b][1]); } g.stroke();
    const o = headOf(p, chin); g.strokeStyle = o.color; g.beginPath(); g.arc(o.x, o.y, o.r, 0, 7); for (const [a, b, c, d] of [o.neck, o.look]) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
    for (const [i, h] of HANDS) { g.fillStyle = dot(h, lead); g.beginPath(); g.arc(p[i][0], p[i][1], k * 2.6, 0, 7); if (p[i][2] === 0) { g.strokeStyle = dot(h, lead); g.lineWidth = k * 0.7; g.stroke(); } else g.fill(); }
  }
  if (call) words(g, call, k, W, H);
  if (note) { g.font = `500 ${k * 2.6}px "Inter Variable", Inter, sans-serif`; g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffffcc'; g.fillText(note, k * 2, k * 4); }
}
// Chin and guard, in small tags above the call.
function tags(g, form, k, x0, y0) {
  let x = x0; const h = k * 6.4, y = y0 - h - k * 1.4; g.save(); g.font = `600 ${k * 3.6}px "Inter Variable", Inter, sans-serif`; g.textBaseline = 'middle';
  for (const [right, text] of formText(form)) { const w = g.measureText(text).width + k * 4; g.fillStyle = right ? '#007a5b' : '#b3202f'; g.beginPath(); g.roundRect(x, y, w, h, k * 1.6); g.fill(); g.fillStyle = '#fff'; g.fillText(text, x + k * 2, y + h / 2); x += w + k * 1.4; }
  g.restore();
}
function words(g, { call, hits, done, ok, form }, k, W, H) { // same colours as the screen: green as it lands, yellow for one it did not see
  const said = split(call).map((x) => punchLabel(x)), mark = done ? k * 7 : 0; let size = k * 5.5, wide;
  const font = () => { g.font = `700 ${size}px "Inter Variable", Inter, sans-serif`; wide = said.map((w) => g.measureText(w).width); return wide.reduce((a, b) => a + b, 0) + (said.length - 1) * size * 0.45 + mark + k * 5; };
  let all = font(); if (all > W * 0.94) { size *= (W * 0.94 - mark - k * 5) / (all - mark - k * 5); all = font(); }
  const x0 = k * 3, h = k * 10, y0 = H - h - k * 3, y = y0 + h / 2; g.fillStyle = !done ? '#16191de6' : ok ? '#007a5b' : '#b3202f'; g.beginPath(); g.roundRect(x0, y0, all, h, k * 2); g.fill();
  let x = x0 + k * 2.5; g.textBaseline = 'middle'; said.forEach((w, i) => { g.fillStyle = hits[i] ? (done ? '#fff' : '#4fe3be') : done && ok ? '#ffd166' : done ? '#ffffff99' : '#fff'; g.fillText(w, x, y); x += wide[i] + size * 0.45; });
  if (!done) return; tags(g, form, k, x0, y0); const m = k * 2; x = x0 + all - k * 2.5 - m * 2; g.strokeStyle = '#fff'; g.lineWidth = k; g.lineJoin = 'round'; g.beginPath();
  if (ok) { g.moveTo(x, y); g.lineTo(x + m * 0.7, y + m * 0.7); g.lineTo(x + m * 2, y - m * 0.8); } else { g.moveTo(x, y - m); g.lineTo(x + m * 2, y + m); g.moveTo(x + m * 2, y - m); g.lineTo(x, y + m); } g.stroke();
}
