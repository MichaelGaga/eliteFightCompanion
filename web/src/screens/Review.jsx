// After the round: watch each call again and say whether the camera was right. That is the whole point of this first test.
import { useEffect, useRef, useState } from 'react';
import { CALLS, WHY, score } from '../model/calls.js';
import { saveRound } from '../model/store.js';
import { Body } from '../ui/Body.jsx';
import { Bar, Button, Card, Icon } from '../ui/parts.jsx';

function Replay({ call, shots, lead, size }) {
  const clip = useRef([]), img = useRef(null), [i, setI] = useState(0), [W, H] = size;
  useEffect(() => {
    const urls = [], mine = shots.filter((s) => s.t >= call.at - 0.2 && s.t <= call.at + Math.max(2.2, (call.hit ?? 2.2) + 0.7) && s.pic); clip.current = mine.map((s) => { const url = URL.createObjectURL(s.pic); urls.push(url); return { ...s, url }; }); setI(0);
    let from = performance.now(), n = 0; // plays at real speed, over and over
    const timer = setInterval(() => { const c = clip.current; if (!c.length) return; const at = (performance.now() - from) / 1000 + c[0].t; while (n < c.length - 1 && c[n + 1].t <= at) n++; if (at > c.at(-1).t + 0.5) { n = 0; from = performance.now(); } setI(n); }, 30);
    return () => { clearInterval(timer); urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [call, shots]);
  const s = clip.current[i], punch = call.hit !== null && s && Math.abs(s.t - call.at - call.hit) < 0.12;
  return <div className={`replay ${punch ? 'hit' : ''}`} style={{ aspectRatio: `${W} / ${H}` }}>{s ? <><img ref={img} src={s.url} alt="" /><div className="flip"><Body p={s.p} W={W} H={H} lead={lead} /></div></> : <p>No picture for this one</p>}</div>;
}

export function Review({ round, shots, kept, onAgain, onHome }) {
  const [checked, setChecked] = useState({}), [at, setAt] = useState(0), calls = round.calls, s = score({ calls, checked }), c = calls[at], left = s.all - s.checked;
  const save = (next) => { setChecked(next); saveRound({ ...round, checked: next }).catch(() => {}); };
  const answer = (agree) => { const next = { ...checked, [c.n]: agree }; save(next); const on = calls.findIndex((x, i) => i > at && !(x.n in next)), first = calls.findIndex((x) => !(x.n in next)); if (on >= 0) setAt(on); else if (first >= 0) setAt(first); };
  const rest = () => save(Object.fromEntries(calls.map((x) => [x.n, checked[x.n] ?? true])));
  const rate = s.checked ? s.agreed / s.checked : 0, pass = !left && rate >= 0.9;
  if (!calls.length) return <main className="home"><Card><h1>No calls in that round</h1><p className="note">It could not see you long enough to call anything.</p><div className="row"><Button onClick={onAgain}>Go again</Button><Button look="line" onClick={onHome}>Home</Button></div></Card></main>;
  return <main className="review">
    <section className="card">
      <div className="row"><h1 className="grow">{c.n}. Called {CALLS[c.call].name.toLowerCase()}</h1><span className={`badge ${c.ok ? 'yes' : 'no'}`}><Icon name={c.ok ? 'check' : 'cross'} />{WHY[c.why]}</span></div>
      <Replay call={c} shots={shots} lead={round.lead} size={round.size} />
      <h2 className="center">Was the {c.ok ? 'tick' : 'cross'} right?</h2>
      <div className="row two"><Button className="large" icon="check" look={checked[c.n] === true ? 'dark' : 'main'} onClick={() => answer(true)}>Yes, it was right</Button><Button className="large" icon="cross" look={checked[c.n] === false ? 'dark' : 'line'} onClick={() => answer(false)}>No, it was wrong</Button></div>
    </section>
    <div className="col">
      <Card>
        <div className="figures"><div className="fig"><b>{s.ticks}<i> of {s.all}</i></b><span>ticks this round</span></div><div className="fig"><b>{s.agreed}<i> of {s.checked}</i></b><span>you agreed with</span></div></div>
        <Bar value={(100 * s.checked) / s.all} color="#00C896" />
        <p className={left ? 'note' : pass ? 'leaf' : 'bold'}>{left ? `${left} still to check. It passes if you agree with 9 in 10.` : pass ? `It passed. You agreed with ${Math.round(100 * rate)}%.` : `Not there yet. You agreed with ${Math.round(100 * rate)}%, and it needs 90%.`}</p>
        {left > 0 && s.checked > 0 && <Button look="line" onClick={rest}>The other {left} are right</Button>}
        {!kept && <p className="strip">This round could not be saved to disk.</p>}
      </Card>
      <div className="row two"><Button icon="play" onClick={onAgain}>Go again</Button><Button look="line" onClick={onHome}>Home</Button></div>
      <Card className="grow">
        <h2>Every call</h2>
        <div className="callGrid">{calls.map((x, i) => <button type="button" key={x.n} className={`callChip ${x.ok ? 'yes' : 'no'} ${i === at ? 'on' : ''}`} aria-label={`Call ${x.n}, ${CALLS[x.call].name}, ${x.ok ? 'tick' : 'cross'}`} onClick={() => setAt(i)}><Icon name={x.ok ? 'check' : 'cross'} size={16} /><span>{CALLS[x.call].name}</span>{x.n in checked && <i>{checked[x.n] ? 'agreed' : 'disagreed'}</i>}</button>)}</div>
      </Card>
    </div>
  </main>;
}
