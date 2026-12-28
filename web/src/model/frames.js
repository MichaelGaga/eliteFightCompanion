// What the tracker saw through a round, as saved: [seconds from the bell, 33 points as x, y, seen, the same in metres, where each glove was].
// Answers his 33 points at any moment, in picture sizes. Between two pictures it slides from one to the other, so it moves as smoothly as the video.
const read = (f) => { const p = Array.from({ length: 33 }, (_, i) => [f[1][i * 3], f[1][i * 3 + 1], f[1][i * 3 + 2]]); if (f[3]) [15, 16].forEach((i, n) => { p[i] = f[3].slice(n * 3, n * 3 + 3); }); return p; };
export function bodyAt(frames, t) {
  if (!frames?.length) return null; let a = 0, b = frames.length - 1; while (a < b) { const m = (a + b) >> 1; if (frames[m][0] < t) a = m + 1; else b = m; }
  const next = frames[a], last = frames[a - 1]; if (!last || next[0] <= t || next[0] - last[0] > 0.4) { const near = last && t - last[0] < Math.abs(next[0] - t) ? last : next; return Math.abs(near[0] - t) < 0.2 ? read(near) : null; }
  const k = (t - last[0]) / (next[0] - last[0]), P = read(last), Q = read(next); return P.map((p, i) => [p[0] + (Q[i][0] - p[0]) * k, p[1] + (Q[i][1] - p[1]) * k, k < 0.5 ? p[2] : Q[i][2]]);
}
// The bag's box at a moment, from the list of when it was found or moved.
export const boxAt = (boxes, t) => boxes?.findLast((b) => b[0] <= t)?.[1] || null;
