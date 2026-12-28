// The called punches as words, each lighting up as it lands.
import { PUNCH, split } from '../model/calls.js';
export const Words = ({ call, hits, done }) => <span className="words">{split(call).map((k, i) => <span key={i} className={hits[i] ? 'hit' : done ? 'miss' : ''}>{PUNCH[k].name}</span>)}</span>;
