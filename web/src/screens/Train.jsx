import { clock, formText, split, stanceName, whyText } from '../model/calls.js';
import { Button, Icon, Mark, Tags } from '../ui/parts.jsx';
import { Sequence } from '../ui/Sequence.jsx';
import { PUNCH } from '../model/calls.js';

const TIPS = { back: ['Step back', 'I need to see you from head to feet.'], closer: ['Come closer', 'You are too small in the picture.'], side: ['Turn side on', 'Face the bag, with the camera to your side.'], hold: ['Hold it there', 'I can see you.'] };
const TROUBLE = {
  off: ['The camera is switched off for this app', 'Press Try again, then press Allow when it asks. If it does not ask: Windows Settings, Privacy and security, Camera, and turn on camera access for desktop apps.'],
  none: ['No camera found', 'Plug a webcam in, then press Try again.'], busy: ['Another app is using the camera', 'Close Zoom, Teams, OBS or the Camera app, then press Try again.'],
  gone: ['The camera was unplugged', 'Plug it back in, then press Try again.'], other: ['The camera did not start', 'Press Try again. If it keeps happening, send me the line below.'],
};

function Big({ v }) {
  const say = (title, text) => <><h1>{title}</h1>{text && <p>{text}</p>}</>;
  if (v.at === 'camera') return say('Press Allow', 'Your browser asks once if this app may use the camera.');
  if (v.at === 'loading' && v.hear === 'asking') return say('Press Allow', 'If it asks about the microphone. It is only to hear your punches land.');
  if (v.at === 'loading') return say('Getting ready', 'Starting the body tracker.');
  if (v.step === 'calibrate') return <>{say(...v.instruction)}<p>{v.saveError || v.warn}</p></>;
  if (v.step === 'find') return say(...(TIPS[v.tip] || TIPS.hold));
  if (v.step === 'stretch') return say('Arms out straight', 'Both of them, in front of you. Hold it for a second.');
  if (v.step === 'bend') return say('Guard up, chin\u00a0down', 'Gloves by your chin. Hold it for a second.');
  if (v.step === 'jabs') return say('Throw 3 jabs', 'One at a time, at the bag.');
  if (v.step === 'crosses') return say('Now 3 crosses', 'One at a time, at the bag.');
  if (v.step === 'gloves') return say('Both gloves up', 'Lift them above your head to start.');
  if (v.step === 'count') return <h1 className="count">{v.countdown || 1}</h1>;
  if (v.step === 'done') return say('Time', 'Packing up your round.');
  if (v.lost) return say('I can’t see you', 'The clock is stopped. Step back into the picture.');
  if (v.waiting) return <>
    <b className="eyebrow">Guard check</b><h1>Hands up</h1>
    <p>{v.waiting==='hidden' ? 'Show both gloves beside your face. Turn slightly.' : 'Bring both gloves to your cheeks.'}</p>
    <p className="small">The clock is still running.</p>
    <div className="guardList">{v.hands?.map((s,i)=><div key={i} className={s}>
      {i?'Right':'Left'} glove · {s==='down'?'Raise to cheek':s==='ready'?'Ready':'Out of view'}</div>)}</div>
  </>;
  const c = v.call; if (!c) return say('Here we go', 'Listen for the first call.');
  const keys = split(c.call);
  return <><b className="eyebrow">Combo {c.n}</b>
    <Sequence punches={keys} hits={c.hits}/>
    <h1 className={`callName n${keys.length}`}>{keys.map((k,i)=><span className={c.hits[i]?'landed':c.done?'miss':''} key={i}>{PUNCH[k].name} </span>)}</h1><div className={`mark2 ${c.done ? (c.ok ? 'yes' : 'no') : ''}`}>{c.done ? <Icon name={c.ok ? 'check' : 'cross'} size={150} /> : <span>…</span>}</div><p className="why">{c.done ? whyText(c) : ' '}</p><div className="formRow"><Tags of={formText(c.form)} /></div>
    {v.nextCombo && <div className="row upcoming"><b className="eyebrow">Next</b><Sequence punches={split(v.nextCombo)}/></div>}</>;
}

// What holds it back: a camera in the dark takes fewer pictures, and other programs take power away from the tracker.
const slow = ({ perSecond: n, fps: camera }) => (n >= 22 ? '' : camera && camera < 24 && n > camera * 0.8 ? ', the camera needs more light' : ', close other apps');

export function Train({ session, onStop, onCamera, onRetry }) {
  const { view: v, video, lines } = session, [W, H] = v.size || [1280, 720], live = v.step === 'round', c = v.call;
  const q=v.quality, setup=v.step==='calibrate';
  const tint = live && !v.lost && c?.done ? (c.ok ? 'yes' : 'no') : '';
  const rows = v.checks && [['In view', v.checks.seen], ['Side on', v.checks.side], ['Arms out', v.checks.stretch], ['Guard up', v.checks.bend], [`Jab ${v.checks.jab} of 3`, v.checks.jab >= 3], [`Cross ${v.checks.cross} of 3`, v.checks.cross >= 3], ...(v.bag ? [['Sees your bag', true]] : []), ...(v.hears ? [['Hears you hit', true]] : [])];
  return <div className={`train ${tint} ${setup ? "calibrating" : ""}`}>
    <header className="top"><Mark /><p className="grow">{setup ? 'Calibration · '+Math.max(0,v.progress)+' / 12 punches' : v.lead ? stanceName(v.lead) : '2 minute round'}</p>
      {v.cameras?.length > 1 && !live && v.step !== 'count' && <label className="row">Camera<select className="field" value={v.camera} onChange={(e) => onCamera(e.target.value)}>{v.cameras.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
      {v.filming && <p className="filming"><i />Recording</p>}
      <Button look="ondark" icon="stop" onClick={onStop}>Stop</Button></header>
    {live && <div className="roundBar"><strong>{clock(Math.ceil(v.left))}</strong>
      <progress aria-label="Round progress" value={v.seconds-v.left} max={v.seconds} />
      {v.handsUp && <b className="eyebrow">Hands Up · On</b>}</div>}
    <div className={`stage ${v.at === 'trouble' ? 'alone' : ''}`}>
      <section className="cam" hidden={v.at === 'trouble'} style={{ aspectRatio: `${W} / ${H}` }}><video ref={video} muted playsInline /><canvas ref={lines} hidden={v.at !== 'on'} aria-hidden="true" /></section>
      <section className={v.waiting && !v.lost ? "says guardPanel" : "says"} aria-live="polite">
        {v.at === 'trouble' ? <><h1 className="oops">{TROUBLE[v.why][0]}</h1><p>{TROUBLE[v.why][1]}</p>{v.why === 'other' && <p className="small">{v.said}</p>}<Button className="huge" onClick={onRetry}>Try again</Button></> : <Big v={v} />}
        {setup && <div className="sets">{v.complete
          ? <button className="on" onClick={()=>{if(v.saved || session.saveProfile()) onStop();}}>{v.saved?'Done':'Retry save'}</button>
          : <button onClick={session.retryStep}>Retry step</button>}
          <button onClick={onRetry}>Start over</button></div>}
      </section>
    </div>
    {q && !live && !['count','done'].includes(v.step) && <div className="quality">
      {q.profile && <b>{q.profile} profile loaded</b>}
      <span>{q.left?'✓':'?'} Left wrist</span><span>{q.right?'✓':'?'} Right wrist</span>
      <span>{q.gloves?'✓ Gloves':'Learning glove colour'}</span>
      <span>{q.light==null?'Checking light':q.light<45?'Add light':q.light>225?'Reduce glare':'✓ Light'}</span>
      <span>{v.bag?'✓ Bag':'Bag checked on contact'}</span>
      {v.checks && (!v.checks.stretch || !v.checks.bend && v.step!=='bend') && ['bend','jabs','crosses','gloves'].includes(v.step) && <button onClick={onRetry}>Calibration incomplete · retry setup</button>}
    </div>}
    {setup && <div className="phases">{['Reach','Guard','Punches','Save'].map((name,i)=>
      <b className={i<=(v.complete?3:v.progress<0?v.progress+2:2)?'active':''} key={name}>{i+1} · {name}</b>)}</div>}
    <footer>
      {live || v.step === 'done' ? <><div className="fig"><b>{clock(Math.ceil(v.left))}</b><span>left</span></div><div className="fig"><b>{v.ticks}<i> of {v.count}</i></b><span>ticks</span></div>{[['chin', 'chin down'], ['guard', 'guard up']].map(([k, name]) => <div className="fig" key={k}><b>{v.form[k].right}<i> of {v.form[k].all}</i></b><span>{name}</span></div>)}<p className="keys"><span className="dot lead" />Lead hand<span className="dot rear" />Rear hand{v.bag && <><span className="dot bag" />Your bag</>}{v.hears && <><Icon name="sound" />Hearing your punches</>}</p></>
        : rows ? rows.map(([name, ok]) => <p key={name} className={`checkRow ${ok ? 'ok' : ''}`}><Icon name={ok ? 'check' : 'next'} />{name}</p>) : <p className="note">The video stays on this PC.</p>}
      {v.perSecond > 0 && <p className={`speed ${slow(v) ? 'slow' : ''}`}>{v.perSecond} pictures a second{slow(v)}</p>}
    </footer>
  </div>;
}
