import { Sequence } from '../ui/Sequence.jsx';
import { useState } from 'react';
import { PUNCH, SETS, combosIn, dateText, split, score, sizeText } from '../model/calls.js';
import { angles, readProfile, forget } from '../model/profile.js';
import { VOICES } from '../hooks/sound.js';
import { Button, Card, Icon } from '../ui/parts.jsx';

const STEPS = [['camera', 'Camera to your side', 'About 3 metres away, you and the bag both in the picture. From behind the bag it is blind.'], ['sound', 'Do what the voice says', 'Arms out, then guard up with your chin down, so it knows what right looks like on you. Then three jabs and three crosses, for your stance.'], ['check', 'Both gloves up to start', 'It calls for two minutes, ticks what you throw, and tells you when your chin comes up or a hand drops.']];

export function Home({ page, navigate, handsUp, onHandsUp, angle, onAngle, lead, onLead, onCalibrate, combos, saveCombos, rounds, set, onSet, record, onRecord, hear, onHear, voice, onVoice, space, drawing, onStart, onWatch, onFolder, onDelete, onPick, onDraw }) {
  const [, refresh]=useState(0), profile=readProfile(angle);
  const [draft, setDraft] = useState([]);
  const custom = set === 'custom';
  const [sure,setSure] = useState('');
  const start = <Button className="large" icon="play" disabled={custom && (!combos.length || !!draft.length)} onClick={onStart}>Start the round</Button>;
  const back = <Button look="line" onClick={()=>navigate('Train')}>Back to setup</Button>;
  const heading = (section,title,action) => <div className="row heading">
    <div className="grow"><b className="eyebrow">{section}</b><h1>{title}</h1></div>{action}</div>;
  const toggle = (label,note,on,change) => <div className="setting">
    <button type="button" role="switch" aria-checked={on} className={'switch '+(on?'on':'')} onClick={()=>change(!on)}>
      <span className="grow">{label}</span><i /></button><p>{note}</p></div>;
  const rotation = (list,editable=false) => <div className="rotation">
    {list.map((c,i)=><div className="comboRow" key={i}>
      <small>{String(i+1).padStart(2,'0')}</small>
      <div className="grow"><Sequence punches={split(c)} /><p>{split(c).map(k=>PUNCH[k].name).join(', ')}</p></div>
      {editable && <div className="tools">
        <button disabled={!i} aria-label={'Move combo '+(i+1)+' up'} onClick={()=>{
          const next=[...combos]; next.splice(i,1);next.splice(i-1,0,c);saveCombos(next);
        }}>↑</button>
        <button aria-label={'Remove combo '+(i+1)} onClick={()=>saveCombos(combos.filter((_,n)=>n!==i))}>×</button>
      </div>}</div>)}
    {!list.length && <p>Choose punches in order, then add your first combo.</p>}
  </div>;
  const history = (    <Card>
      <div className="row"><h2 className="grow">Your rounds</h2>{space > 0 && <p className="note">Videos take up {sizeText(space)}</p>}<Button look="line" icon="folder" className="tight" onClick={onFolder}>Open videos folder</Button></div>
      {!rounds.length && <p className="note">None yet. Each round lands here, ready to watch back.</p>}
      {rounds.map((r) => { const s = score(r), when = dateText(r.at); return <div className="item" key={r.id}>
        {sure === r.id ? <><p className="grow">Delete this round{r.video ? (r.drawn ? ' and its two videos' : ' and its video') : ''} for good?</p><Button look="line" className="tight" onClick={() => setSure('')}>Keep</Button><Button look="dark" className="tight" onClick={() => { setSure(''); onDelete(r.id); }}>Delete</Button></>
          : <><p className="grow"><b>{when}</b><br /><span className="small">{SETS[r.set || 'straights'].name}</span></p><p><b>{s.ticks}</b> of {s.all} ticks</p><p className={s.checked && s.agreed / s.checked >= 0.9 ? 'leaf' : 'note'}>{s.checked ? `You agreed with ${s.agreed} of ${s.checked}` : 'Not checked by you'}</p>
            {r.video ? <Button icon="play" className="tight" aria-label={`Watch the round from ${when}`} onClick={() => onWatch(r)}>Watch</Button> : <span className="small">No video</span>}{drawing?.id === r.id && <span className="small">Tracker video {drawing.percent}%</span>}{r.video && !r.drawn && !r.draw && <Button look="line" icon="film" className="tight" aria-label={`Add the tracker to the video from ${when}`} onClick={() => onDraw(r)}>Add tracker</Button>}<Button look="line" icon="trash" className="tight" aria-label={`Delete the round from ${when}`} onClick={() => setSure(r.id)}>Delete</Button></>}
      </div>; })}
    </Card>
);
  if (page==='My rounds') return <main className="home">{heading('Training history','My rounds',back)}{history}
    <Button look="line" icon="film" onClick={onPick}>Add the tracker to a video</Button></main>;
  if (page==='Calibration') return <main className="home">{heading('Fighter profile','Calibration',back)}
    <div className="desk"><Card className="profileBox"><h2>Camera and stance</h2>
        <p>Follow the voice prompts. Each punch starts on the beep. Completing calibration automatically saves or replaces this view on this device. Face the camera first, then turn to the selected angle for your guard and punches. Keep the camera beside the bag for scored rounds.</p>
        <div className="sets" aria-label="Camera angle">{Object.entries(angles).map(([id,name])=>
          <button key={id} aria-pressed={angle===id} className={angle===id?'on':''} onClick={()=>onAngle(id)}>{name}</button>)}</div>
        <div className="sets">{['L','R'].map(h=><button key={h} aria-pressed={lead===h} className={lead===h?'on':''} onClick={()=>onLead(h)}>{h==='L'?'Orthodox · left leads':'Southpaw · right leads'}</button>)}</div>
        {profile && <p>{profile.lead==='L'?'Orthodox':'Southpaw'} · {new Date(profile.date).toLocaleDateString()} · All six punches saved. {profile.lead!==lead && 'Select the saved stance to use this profile.'}</p>}
        <div className="sets"><button className="on" onClick={onCalibrate}>{profile?'Recalibrate':'Calibrate now'}</button>
          {profile && <button onClick={()=>{if(window.confirm('Remove this angle’s measurements?')) {forget(angle); refresh(n=>n+1);}}}>Forget this view</button>}</div>
    </Card><Card><b className="eyebrow">Your session</b><h2>Four steps to a profile</h2>
    {['Measure your reach','Check your guard','Throw six punches at two speeds','Save this view on this device'].map((s,i)=><p className="stepLine" key={s}><b>{i+1}</b>{s}</p>)}</Card></div></main>;
  if (page==='My combos') return <main className="home">{heading('My combos','Build a combo',back)}
    <div className="desk"><Card className="punchPad"><b className="eyebrow">Pick punches in order</b>
      <div className="pad">{Object.entries(PUNCH).map(([k,p])=><button key={k} disabled={draft.length>=5} onClick={()=>setDraft([...draft,k])}>
        <Sequence punches={[k]}/><span className="grow">{p.name}</span>+</button>)}</div>
      <div className="row wrap"><b className="eyebrow grow">Current combo · {draft.length} of 5</b>
        <Button look="line" disabled={!draft.length} onClick={()=>setDraft(draft.slice(0,-1))}>Undo</Button>
        <Button look="line" disabled={!draft.length} onClick={()=>setDraft([])}>Clear</Button></div>
      <div className="draft" aria-live="polite"><Sequence punches={draft}/></div>
      <Button disabled={!draft.length} onClick={()=>{saveCombos([...combos,draft.join(' ')]);setDraft([]);}}>Add to round +</Button>
    </Card><Card><h2>Round order · {combos.length}</h2>{rotation(combos,true)}{start}</Card></div></main>;
  const list = custom ? combos : combosIn(set);
  const examples = custom ? list : [...new Set([0,.3,.6,1].map(f=>list[Math.round(f*(list.length-1))]))];
  return <main className="home">
    {heading('Round setup · 2 min','What are we training?',start)}
    <div className="desk"><Card>
      <h2>Choose a drill</h2>
      <div className="sets" role="radiogroup" aria-label="Combos">{Object.entries(SETS).map(([id,s])=>
        <button key={id} role="radio" aria-checked={id===set} className={id===set?'on':''} onClick={()=>{onSet(id); if(id==='custom' && !combos.length)navigate('My combos');}}>{s.name}</button>)}</div>
      <div className="row wrap"><b className="eyebrow grow">{custom?'Your rotation':'Sample calls'}</b>
        {custom && <Button look="line" onClick={()=>navigate('My combos')}>{draft.length?'Finish combo':'Edit combos'} ↗</Button>}</div>
      {rotation(examples)}<p>{SETS[set].note} Scoring checks hands and order, not punch type.</p>
    </Card><Card><h2>Coach settings</h2>
      <div className="row wrap"><b className="eyebrow grow">Voice</b><div className="sets" role="radiogroup" aria-label="Coach’s voice">{Object.entries(VOICES).map(([id,name])=>
        <button role="radio" key={id} aria-checked={id===voice} className={voice===id?'on':''} onClick={()=>onVoice(id)}>{name}</button>)}</div></div>
      {toggle('Hands Up','Both gloves by your cheeks before each call. The clock keeps running.',handsUp,onHandsUp)}
      {toggle('Record round','Save the original and tracked videos on this PC.',record,onRecord)}
      {toggle('Listen for hits','Use the microphone for timing. No microphone audio is saved.',hear,onHear)}
      <div className="row setting wrap"><div className="grow"><b className="eyebrow">Fighter profile</b>
        <p>{profile && profile.lead===lead ? angles[angle]+' · '+(lead==='L'?'Orthodox':'Southpaw'):'No matching profile saved'}</p></div>
        <Button look="line" onClick={()=>navigate('Calibration')}>Adjust ↗</Button></div>
    </Card></div>
    {history}
    <Button look="line" icon="film" onClick={onPick}>Add the tracker to a video</Button>
    {!rounds.length && <div className="three">{STEPS.map(([icon,title,text])=><Card key={title}><Icon name={icon}/><h2>{title}</h2><p>{text}</p></Card>)}</div>}
  </main>;
}
