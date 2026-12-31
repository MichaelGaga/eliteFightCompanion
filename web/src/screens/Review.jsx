// After the round: watch each call again and say whether the camera was right. That is the whole point of this first test.
import { useEffect, useState } from 'react';
import { clock, formScore, formText, nameOf, score, whyText } from '../model/calls.js';
import { changeRound } from '../model/store.js';
import { Body } from '../ui/Body.jsx';
import { Film } from '../ui/Film.jsx';
import { Bar, Button, Card, Icon, Tags } from '../ui/parts.jsx';

const clipOf = (c) => [c.at - 0.2, c.at + Math.max(2.2, (c.told ?? 2.2) + 0.6)];
function Replay({ call, shots, lead, size, chin }) {
  const [clip, setClip] = useState([]), [i, setI] = useState(0), [W, H] = size;
  useEffect(() => {
    const c = shots.filter((s) => s.t >= clipOf(call)[0] && s.t <= clipOf(call)[1] && s.pic).map((s) => ({ ...s, url: URL.createObjectURL(s.pic) }));  setClip(c); setI(0);
    let from = performance.now(), n = 0; // plays at real speed, over and over
    const timer = setInterval(() => { if (!c.length) return; const at = (performance.now() - from) / 1000 + c[0].t; while (n < c.length - 1 && c[n + 1].t <= at) n++; if (at > c.at(-1).t + 0.5) { n = 0; from = performance.now(); } setI(n); }, 30);
    return () => { clearInterval(timer); setClip([]); c.forEach((x) => URL.revokeObjectURL(x.url)); };
  }, [call, shots]);
  const s = clip[i], punch = call.hit !== null && s && Math.abs(s.t - call.at - call.hit) < 0.12;
  return <div className={`replay ${punch ? 'hit' : ''}`} style={{ aspectRatio: `${W} / ${H}` }}>{s ? <><img src={s.url} alt="" /><div className="flip"><Body p={s.p} W={W} H={H} lead={lead} chin={chin} /></div></> : <p>No picture for this one</p>}</div>;
}

export function Review({ round, shots, points, oops, whole: opened, drawing, made, onAgain, onHome }) {
  const [checked, setChecked] = useState(round.checked || {}), [at, setAt] = useState(0), [whole, setWhole] = useState(!!opened), calls = round.calls, s = score({ calls, checked }), f = formScore(calls), c = calls[at], left = s.all - s.checked;
  const save = (next) => { setChecked(next); changeRound(round.id, { checked: next }).catch(() => {}); };
  const answer = (agree) => { const next = { ...checked, [c.n]: agree }; save(next); const on = calls.findIndex((x, i) => i > at && !(x.n in next)), first = calls.findIndex((x) => !(x.n in next)); if (on >= 0) setAt(on); else if (first >= 0) setAt(first); };
  const rest = () => save(Object.fromEntries(calls.map((x) => [x.n, checked[x.n] ?? true])));
  const rate = s.checked ? s.agreed / s.checked : 0, pass = !left && rate >= 0.9;
  if (!calls.length) return <main className="home"><Card><h1>No calls in that round</h1><p className="note">{round.handsUp ? 'The coach needs to see both gloves beside your face before calling a combo.' : 'It could not see you long enough to call anything.'}</p><div className="row"><Button onClick={onAgain}>Go again</Button><Button look="line" onClick={onHome}>Home</Button></div></Card></main>;
  const percent = Math.round(100*s.ticks/s.all);
  const jump = i=>{setAt(i);setWhole(false);};
  return <main className="review">
    <div className="heading reviewHeading"><b className="eyebrow">My rounds · {new Date(round.at).toLocaleDateString()}</b><h1>Round review</h1></div>
    <section className="card">
      <div className="row"><h1 className="grow">{c.n}. {nameOf(c.call)}</h1><span className={`badge ${c.ok ? 'yes' : 'no'}`}><Icon name={c.ok ? 'check' : 'cross'} />{whyText(c)}</span></div>
      <div className="row above">{round.video && <div className="sets light" role="radiogroup" aria-label="What to play"><button type="button" role="radio" aria-checked={!whole} className={whole ? '' : 'on'} onClick={() => setWhole(false)}>This call</button><button type="button" role="radio" aria-checked={whole} className={whole ? 'on' : ''} onClick={() => setWhole(true)}>The whole round</button></div>}<Tags of={formText(c.form)} /></div>
      {whole ? <Film round={round} frames={points?.frames} onCall={(n) => setAt(calls.findIndex((x) => x.n === n))} /> : shots ? <Replay call={c} shots={shots} lead={round.lead} size={round.size} chin={round.chin} /> : <Film round={round} frames={points?.frames} clip={clipOf(c)} />}
      <div className="timeline">{calls.map((x,i)=><button key={i} aria-label={'Review call '+x.n} title={nameOf(x.call)} className={(x.ok?'hit':'miss')+(at===i?' current':'')} onClick={()=>jump(i)}/>)}</div>
      <h2 className="center">Was the {c.ok ? 'tick' : 'cross'} right?</h2>
      <div className="row two"><Button className="large" icon="check" look={checked[c.n] === true ? 'dark' : 'main'} onClick={() => answer(true)}>Yes, it was right</Button><Button className="large" icon="cross" look={checked[c.n] === false ? 'dark' : 'line'} onClick={() => answer(false)}>No, it was wrong</Button></div>
    </section>
    <div className="col">
      <Card>
        <div className="row scoreSummary"><div className="scoreRing" style={{'--score':percent+'%'}}><strong>{percent}%</strong></div>
          <div><h2>{s.ticks} of {s.all}</h2><p>Combos passed</p></div></div>
        {s.ticks<s.all && <div className="missed"><b className="eyebrow">Review missed calls</b>
          {calls.map((x,i)=>x.ok?null:<button key={x.n} onClick={()=>jump(i)}>
            <small>{clock(x.at)}</small><span className="grow">{nameOf(x.call)}</span><em>{whyText(x)}</em></button>)}</div>}
        <div className="figures"><div className="fig"><b>{s.ticks}<i> of {s.all}</i></b><span>ticks this round</span></div><div className="fig"><b>{s.agreed}<i> of {s.checked}</i></b><span>you agreed with</span></div>{f.chin.all > 0 && <div className="fig"><b>{f.chin.right}<i> of {f.chin.all}</i></b><span>chin down</span></div>}{f.guard.all > 0 && <div className="fig"><b>{f.guard.right}<i> of {f.guard.all}</i></b><span>guard up</span></div>}</div>
        <Bar value={(100 * s.checked) / s.all} color="#bbf854" />
        <p className={left ? 'note' : pass ? 'leaf' : 'bold'}>{left ? `${left} still to check. It passes if you agree with 9 in 10.` : pass ? `It passed. You agreed with ${Math.round(100 * rate)}%.` : `Not there yet. You agreed with ${Math.round(100 * rate)}%, and it needs 90%.`}</p>
        {left > 0 && s.checked > 0 && <Button look="line" onClick={rest}>The other {left} are right</Button>}
        {drawing !== null && <p className="small">Making the video with the tracker on it: {drawing}%</p>}{made && round.video && <p className="small">Both videos are in your videos folder.</p>}
        {oops && <p className="strip">{oops}</p>}
      </Card>
      <div className="row two">{onAgain && <Button icon="play" onClick={onAgain}>Go again</Button>}<Button look="line" onClick={onHome}>Home</Button></div>
      <Card className="grow">
        <h2>Every call</h2>
        <div className="callGrid">{calls.map((x, i) => <button type="button" key={x.n} className={`callChip ${x.ok ? 'yes' : 'no'} ${i === at ? 'on' : ''}`} aria-label={`Call ${x.n}, ${nameOf(x.call)}, ${x.ok ? 'tick' : 'cross'}`} onClick={() => { setAt(i); setWhole(false); }}><Icon name={x.ok ? 'check' : 'cross'} size={16} /><span>{nameOf(x.call)}</span>{x.n in checked && <i>{checked[x.n] ? 'agreed' : 'disagreed'}</i>}</button>)}</div>
      </Card>
    </div>
  </main>;
}
