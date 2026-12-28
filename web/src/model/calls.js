// What can be called, and the words that go with it. lead and rear become left and right once he has shown his stance.
export const CALLS = { jab: { name: 'Jab', hands: ['lead'] }, cross: { name: 'Cross', hands: ['rear'] }, jabcross: { name: 'Jab, cross', hands: ['lead', 'rear'] } };
export const handsOf = (call, lead) => CALLS[call].hands.map((h) => (h === 'lead' ? lead : lead === 'L' ? 'R' : 'L'));
export const WHY = { clean: 'Clean', hand: 'Other hand', half: 'No cross after it', none: 'Did not see it' };
export const stanceName = (lead) => (lead === 'L' ? 'Orthodox, left hand leads' : 'Southpaw, right hand leads');
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const dateText = (ms) => new Date(ms).toLocaleString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// Two of each in every six, shuffled, and never the same call three times running.
export function* order(random = Math.random) {
  let past = [];
  for (;;) {
    const six = [...Object.keys(CALLS), ...Object.keys(CALLS)];
    for (let i = 5; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [six[i], six[j]] = [six[j], six[i]]; }
    for (let i = 0; i < 6; i++) {
      if (past.length === 2 && past[0] === past[1] && six[i] === past[0]) { const j = six.findIndex((x, k) => k > i && x !== six[i]); if (j > 0) [six[i], six[j]] = [six[j], six[i]]; }
      past = [...past, six[i]].slice(-2); yield six[i];
    }
  }
}

export const score = (round) => ({ all: round.calls.length, ticks: round.calls.filter((c) => c.ok).length, checked: Object.keys(round.checked || {}).length, agreed: Object.values(round.checked || {}).filter(Boolean).length });
