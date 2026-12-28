import { useState } from 'react';
import { dateText, score } from '../model/calls.js';
import { Button, Card, Icon } from '../ui/parts.jsx';

const STEPS = [['camera', 'Put the camera to your side', 'About 3 metres away, with you and the bag both in the picture. From behind the bag it is blind.'], ['sound', 'Do what the voice says', 'It checks it can see you, then asks for three jabs and three crosses.'], ['check', 'Lift both gloves to start', 'It calls jab, cross, or jab cross for two minutes, and shows a tick or a cross each time.']];

export function Home({ rounds, onStart, onFolder, onDelete }) {
  const [sure, setSure] = useState('');
  return <main className="home">
    <section className="hero">
      <div className="grow"><h1>One round. Jab and cross.</h1><p>It calls, you throw, the camera checks. Once it starts you never touch the PC.</p></div>
      <Button icon="play" className="huge" onClick={onStart}>Start the round</Button>
    </section>
    <div className="three">{STEPS.map(([icon, title, text], i) => <Card key={title}><div className="row"><b className="step">{i + 1}</b><Icon name={icon} size={24} /></div><h2>{title}</h2><p className="note">{text}</p></Card>)}</div>
    <Card>
      <div className="row"><h2 className="grow">Your rounds</h2>{rounds.length > 0 && <Button look="line" icon="folder" className="tight" onClick={onFolder}>Open the folder</Button>}</div>
      {!rounds.length && <p className="note">None yet. Each round lands here, with how often you agreed with the camera.</p>}
      {rounds.map((r) => { const s = score(r); return <div className="item" key={r.id}>
        {sure === r.id ? <><p className="grow">Delete this round for good?</p><Button look="line" className="tight" onClick={() => setSure('')}>Keep</Button><Button look="dark" className="tight" onClick={() => { setSure(''); onDelete(r.id); }}>Delete</Button></>
          : <><p className="grow"><b>{dateText(r.at)}</b></p><p><b>{s.ticks}</b> of {s.all} ticks</p><p className={s.checked && s.agreed / s.checked >= 0.9 ? 'leaf' : 'note'}>{s.checked ? `You agreed with ${s.agreed} of ${s.checked}` : 'Not checked by you'}</p><Button look="line" icon="trash" className="tight" aria-label={`Delete the round from ${dateText(r.at)}`} onClick={() => setSure(r.id)}>Delete</Button></>}
      </div>; })}
    </Card>
    <p className="small center">The video stays inside this window. It is never saved and never leaves this PC.</p>
  </main>;
}
