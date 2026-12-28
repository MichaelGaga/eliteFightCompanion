// Puts the tracker on a video he already has: shows it working, then plays the result.
import { useEffect, useRef, useState } from 'react';
import { drawOnVideo } from '../hooks/onVideo.js';
import { Bar, Button, Card, Icon } from '../ui/parts.jsx';

export function Overlay({ file, round, onPick, onFolder, onHome }) {
  const canvas = useRef(null), [percent, setPercent] = useState(0), [done, setDone] = useState(null), [oops, setOops] = useState('');
  useEffect(() => {
    const off = new AbortController(); let url;
    drawOnVideo({ file, round, canvas: canvas.current, onPercent: setPercent, signal: off.signal }).then((r) => { if (!off.signal.aborted) setDone({ ...r, url: (url = URL.createObjectURL(r.film)) }); }, (e) => { if (!off.signal.aborted) { console.warn(e); setOops(e.message); } });
    return () => { off.abort(); if (url) URL.revokeObjectURL(url); };
  }, []); // a new video gets a new screen
  return <main className="home overlay"><Card>
    <div className="row"><h1 className="grow">{oops ? 'That one did not work' : done ? 'The tracker is on it' : 'Drawing the tracker on your video'}</h1>{!done && !oops && <b className="percent">{percent}%</b>}</div>
    {!done && !oops && <><Bar value={percent} color="#00C896" /><p className="note">{file.name}. It goes through every picture, so leave this window open. Your own video is not changed.</p></>}
    {oops && <p>{oops}</p>}
    {done && <><p className="saved"><Icon name="check" /><span>Saved as <b>{done.name}</b></span></p>
      {done.seen < 50 && <p className="warn">The tracker only found you in {done.seen}% of it. It works best from the side, with your whole body in the picture.</p>}
      {done.silent && <p className="warn">The sound could not be carried over.</p>}</>}
    <div className="show" hidden={!!oops}>{done ? <video src={done.url} controls autoPlay muted playsInline /> : <canvas ref={canvas} />}</div>
    <div className="row ends">{done || oops ? <><Button look="line" icon="folder" onClick={onFolder}>Open videos folder</Button><Button look="line" icon="film" onClick={onPick}>Pick another video</Button><Button onClick={onHome}>Home</Button></> : <Button look="line" icon="cross" onClick={onHome}>Cancel</Button>}</div>
  </Card></main>;
}
