// The called punches as words, each lighting up as it lands. seen and at: in a recording, only light a word once its moment has come.
import { PUNCH, split } from '../model/calls.js';
export function Words({ call, hits, done, seen, at }) {
  let lit = hits; if (seen && !done) { let n = seen.filter((x) => x.t + 0.2 <= at).length; lit = hits.map((h) => h && n-- > 0); }
  return <span className="words">{split(call).map((k, i) => <span key={i} className={lit[i] ? 'hit' : done ? 'miss' : ''}>{PUNCH[k].name}</span>)}</span>;
}
