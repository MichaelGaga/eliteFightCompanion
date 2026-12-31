import { PUNCH } from '../model/calls.js';

export function Sequence({ punches, hits = [] }) {
  return <span className="sequence">{punches.map((k,i) => {
    const p = PUNCH[k];
    return <b key={i} className={p.hand + (hits[i] ? ' landed' : '')} title={p.name} aria-label={p.name}>{p.number}</b>;
  })}</span>;
}
