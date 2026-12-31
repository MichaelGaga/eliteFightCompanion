// What can be called, and in which order. The words and combos themselves are in combos.json, which the voice is recorded from too.
import words from './combos.json' with { type: 'json' };
export const PUNCH = words.punches, SETS = { ...words.sets, custom: { name: 'My combos', note: 'Add up to five punches per combo. The coach repeats your list in order.', from: [] } };
export const validCombo = c => typeof c === 'string' && split(c).length <= 5 && split(c).every(k => Object.hasOwn(PUNCH, k));
export const split = (combo) => combo.split(' ');
export const combosIn = (set) => (SETS[set] || SETS.mix).from.flatMap((part) => words.combos[part]);
export const punchLabel = k => `${PUNCH[k].number} · ${PUNCH[k].name}`;
export const numbersOf = combo => split(combo).map(k => PUNCH[k].number).join('‑');
export const nameOf = (combo) => numbersOf(combo) + ' · ' + split(combo).map((k, i) => (i ? PUNCH[k].name.toLowerCase() : PUNCH[k].name)).join(', ');
// lead and rear become left and right once he has shown his stance
export const handsOf = (combo, lead) => split(combo).map((k) => (PUNCH[k].hand === 'lead' ? lead : lead === 'L' ? 'R' : 'L'));
export const whyText = (c) => {
  if (c.why === 'clean') return 'Clean';
  if (c.why === 'hand') return 'Other hand first';
  if (c.why === 'order') return 'Not in that order';
  if (c.why === 'none') return 'Did not see it';
  const lost = split(c.call).filter((_, i) => !(c.hits || [])[i]).map((k) => PUNCH[k].name.toLowerCase()); return lost.length > 2 ? `Saw ${split(c.call).length - lost.length} of ${split(c.call).length}` : `No ${lost.join(' or ')} seen`;
};
// His chin and his guard over one combo, as [right, words]. What could not be seen is left out.
export const formText = (f) => (!f ? [] : [f.chin === null ? null : [f.chin, f.chin ? 'Chin down' : 'Chin up'], f.guard === null ? null : [f.guard, f.guard ? 'Guard up' : `${f.hand === 'L' ? 'Left' : 'Right'} hand low`]].filter(Boolean));
export const formScore = (calls) => { const of = (k) => { const l = calls.filter((c) => c.form && c.form[k] !== null); return { right: l.filter((c) => c.form[k]).length, all: l.length }; }; return { chin: of('chin'), guard: of('guard') }; };
// In a recording: the call at that moment, t seconds from the bell, with only the punches that have landed by then lit.
export function callAt(calls, t) {
  const c = calls.findLast((x) => x.at <= t + 0.02); if (!c || t - c.at >= (c.told ?? 3) + 2.2) return null;
  const done = t - c.at >= (c.told ?? 9); let hits = c.hits || split(c.call).map(() => c.ok);
  if (!done) { let n = (c.seen || []).filter((x) => x.t + 0.2 <= t - c.at).length; hits = hits.map((h) => h && n-- > 0); }
  return { ...c, hits, done, form: done && t - c.at >= (c.told ?? 9) + 0.4 ? c.form : null };
}
export const stanceName = (lead) => (lead === 'L' ? 'Orthodox, left hand leads' : 'Southpaw, right hand leads');
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const dateText = (ms) => new Date(ms).toLocaleString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const sizeText = (bytes) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`);

// Picks the next combo. Short ones first, longer as the round goes on, every one gets a turn, and never the same twice running.
export class Order {
  constructor(set, random = Math.random) { if (Array.isArray(set)) {
      if (!set.length || !set.every(validCombo)) throw new Error('Add a combo first');
      this.custom = [...set]; this.index = 0; return;
    }
    this.all = combosIn(set); this.random = random; this.used = {}; this.last = null; this.short = Math.min(...this.all.map((c) => split(c).length)); }
  next(done) { // done: how far through the round, 0 to 1
    if (this.custom) return this.custom[this.index++ % this.custom.length];
    const most = Math.max(this.short, done < 0.25 ? 2 : done < 0.55 ? 3 : 5), least = done < 0.55 ? 1 : 2;
    let from = this.all.filter((c) => split(c).length <= most && split(c).length >= least && c !== this.last); if (!from.length) from = this.all.filter((c) => c !== this.last);
    const few = Math.min(...from.map((c) => this.used[c] || 0)); from = from.filter((c) => (this.used[c] || 0) === few);
    this.last = from[Math.floor(this.random() * from.length)]; this.used[this.last] = few + 1; return this.last;
  }
}

export const score = (round) => ({ all: round.calls.length, ticks: round.calls.filter((c) => c.ok).length, checked: Object.keys(round.checked || {}).length, agreed: Object.values(round.checked || {}).filter(Boolean).length });
