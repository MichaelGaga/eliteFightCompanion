import { useState } from 'react';
import { PUNCH, punchLabel, SETS, combosIn, dateText, nameOf, score, sizeText } from '../model/calls.js';
import { angles, readProfile, forget } from '../model/profile.js';
import { VOICES } from '../hooks/sound.js';
import { Button, Card, Icon } from '../ui/parts.jsx';

const STEPS = [['camera', 'Camera to your side', 'About 3 metres away, you and the bag both in the picture. From behind the bag it is blind.'], ['sound', 'Do what the voice says', 'Arms out, then guard up with your chin down, so it knows what right looks like on you. Then three jabs and three crosses, for your stance.'], ['check', 'Both gloves up to start', 'It calls for two minutes, ticks what you throw, and tells you when your chin comes up or a hand drops.']];

export function Home({ handsUp, onHandsUp, angle, onAngle, lead, onLead, onCalibrate, combos, saveCombos, rounds, set, onSet, record, onRecord, hear, onHear, voice, onVoice, space, drawing, onStart, onWatch, onFolder, onDelete, onPick, onDraw }) {
  const [, refresh]=useState(0), profile=readProfile(angle);
  const [draft, setDraft] = useState([]);
  const custom = set === 'custom';
  const [sure, setSure] = useState(''), list = combosIn(set), few = [...list].sort((a, b) => a.length - b.length), show = [0, 0.3, 0.55, 0.8, 1].map((x) => few[Math.round(x * (few.length - 1))]);
  return <main className="home">
    <section className="hero">
      <div className="row"><h1 className="grow">What should I call?</h1><Button icon="play" className="huge" disabled={custom && (!combos.length || draft.length > 0)} onClick={onStart}>Start the round</Button></div>
      <div className="sets" role="radiogroup" aria-label="Combos">{Object.entries(SETS).map(([id, s]) => <button type="button" role="radio" aria-checked={id === set} key={id} className={id === set ? 'on' : ''} onClick={() => onSet(id)}>{s.name}</button>)}</div>
      <p>{SETS[set].note} It checks which hand and the order. It can’t tell a hook from an uppercut yet.</p>
      {custom ? <section className="builder" aria-label="Build a combo">
        <div className="sets">{Object.entries(PUNCH).map(([key]) =>
          <button key={key} disabled={draft.length >= 5} onClick={() => setDraft([...draft, key])}>{punchLabel(key)}</button>)}</div>
        <div className="sets">
          <strong aria-live="polite">{draft.length ? draft.map(punchLabel).join(' → ') : 'Pick punches in order'}</strong>
          <button disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}>Undo</button>
          <button disabled={!draft.length} onClick={() => setDraft([])}>Clear</button>
          <button className="on" disabled={!draft.length} onClick={() => { saveCombos([...combos, draft.join(' ')]); setDraft([]); }}>Add to round</button>
        </div>
        {draft.length > 0 && <p>Add this combo or clear it before starting.</p>}
        {combos.map((c, i) => <div key={i} className="sets rec">
          <strong>{nameOf(c)}</strong>
          <button disabled={i === 0} onClick={() => {
            const next = [...combos]; next.splice(i, 1); next.splice(i - 1, 0, c); saveCombos(next);
          }}>Move up</button>
          <button aria-label={`Remove combo ${i + 1}`} onClick={() => saveCombos(combos.filter((_, n) => n !== i))}>Remove</button>
        </div>)}
      </section> : <ul className="examples">{[...new Set(show)].map((c) => <li key={c}>{nameOf(c)}</li>)}</ul>}
      <div className="row rec">
        <button type="button" role="switch" aria-checked={handsUp} className={`switch ${handsUp ? 'on' : ''}`} onClick={() => onHandsUp(!handsUp)}><i /><span>Hands Up</span></button>
        <p className="grow">Before each combo, the coach waits for both gloves beside your face. The clock keeps running.</p>
      </div>
      <details className="fighter rec">
        <summary>Fighter calibration · {profile ? angles[angle] + ' saved' : 'Set up a profile'}</summary>
        <p>Save one stance per view on this device. Face the camera first, then turn to the selected angle for your guard and punches. Keep the camera beside the bag for scored rounds.</p>
        <div className="sets" aria-label="Camera angle">{Object.entries(angles).map(([id,name])=>
          <button key={id} aria-pressed={angle===id} className={angle===id?'on':''} onClick={()=>onAngle(id)}>{name}</button>)}</div>
        <div className="sets">{['L','R'].map(h=><button key={h} aria-pressed={lead===h} className={lead===h?'on':''} onClick={()=>onLead(h)}>{h==='L'?'Orthodox · left leads':'Southpaw · right leads'}</button>)}</div>
        {profile && <p>{profile.lead==='L'?'Orthodox':'Southpaw'} · {new Date(profile.date).toLocaleDateString()} · All six punches saved. {profile.lead!==lead && 'Select the saved stance to use this profile.'}</p>}
        <div className="sets"><button className="on" onClick={onCalibrate}>{profile?'Recalibrate':'Calibrate now'}</button>
          {profile && <button onClick={()=>{if(window.confirm('Remove this angle’s measurements?')) {forget(angle); refresh(n=>n+1);}}}>Forget this view</button>}</div>
      </details>
      <div className="row rec"><b className="label">Coach’s voice</b><div className="sets small2" role="radiogroup" aria-label="Coach’s voice">{Object.entries(VOICES).map(([id, name]) => <button type="button" role="radio" aria-checked={id === voice} key={id} className={id === voice ? 'on' : ''} onClick={() => onVoice(id)}>{name}</button>)}</div><p className="grow">Press one to hear it.</p></div>
      <div className="row rec"><button type="button" role="switch" aria-checked={record} className={`switch ${record ? 'on' : ''}`} onClick={() => onRecord(!record)}><i /><span>Record a video of every round</span></button><p className="grow">{record ? 'Saves two: one plain, and after the round one with the tracker drawn on. They stay on this PC.' : 'Off. Only your score and the tracked dots are kept.'}</p></div>
      <div className="row rec"><button type="button" role="switch" aria-checked={hear} className={`switch ${hear ? 'on' : ''}`} onClick={() => onHear(!hear)}><i /><span>Listen for your punches</span></button><p className="grow">{hear ? 'Uses the microphone to time each hit. It only measures loudness and records no sound.' : 'Off. It goes by the camera alone.'}</p></div>
      <div className="row rec"><Button look="ondark" icon="film" onClick={onPick}>Add the tracker to a video</Button><p className="grow">Pick any video you already have. You get a copy with the tracker drawn on.</p></div>
    </section>
    {!rounds.length && <div className="three">{STEPS.map(([icon, title, text], i) => <Card key={title}><div className="row"><b className="step">{i + 1}</b><Icon name={icon} size={24} /><h2>{title}</h2></div><p className="note">{text}</p></Card>)}</div>}
    <Card>
      <div className="row"><h2 className="grow">Your rounds</h2>{space > 0 && <p className="note">Videos take up {sizeText(space)}</p>}<Button look="line" icon="folder" className="tight" onClick={onFolder}>Open videos folder</Button></div>
      {!rounds.length && <p className="note">None yet. Each round lands here, ready to watch back.</p>}
      {rounds.map((r) => { const s = score(r), when = dateText(r.at); return <div className="item" key={r.id}>
        {sure === r.id ? <><p className="grow">Delete this round{r.video ? (r.drawn ? ' and its two videos' : ' and its video') : ''} for good?</p><Button look="line" className="tight" onClick={() => setSure('')}>Keep</Button><Button look="dark" className="tight" onClick={() => { setSure(''); onDelete(r.id); }}>Delete</Button></>
          : <><p className="grow"><b>{when}</b><br /><span className="small">{SETS[r.set || 'straights'].name}</span></p><p><b>{s.ticks}</b> of {s.all} ticks</p><p className={s.checked && s.agreed / s.checked >= 0.9 ? 'leaf' : 'note'}>{s.checked ? `You agreed with ${s.agreed} of ${s.checked}` : 'Not checked by you'}</p>
            {r.video ? <Button icon="play" className="tight" aria-label={`Watch the round from ${when}`} onClick={() => onWatch(r)}>Watch</Button> : <span className="small">No video</span>}{drawing?.id === r.id && <span className="small">Tracker video {drawing.percent}%</span>}{r.video && !r.drawn && !r.draw && <Button look="line" icon="film" className="tight" aria-label={`Add the tracker to the video from ${when}`} onClick={() => onDraw(r)}>Add tracker</Button>}<Button look="line" icon="trash" className="tight" aria-label={`Delete the round from ${when}`} onClick={() => setSure(r.id)}>Delete</Button></>}
      </div>; })}
    </Card>
  </main>;
}
