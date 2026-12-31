// The window: home, the round, and the replay after it. Keeps in touch with the program behind it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { SETS, validCombo } from './model/calls.js';
import { call } from './model/store.js';
import { useDrawn } from './hooks/useDrawn.js';
import { hearVoice } from './hooks/sound.js';
import { useSession } from './hooks/useSession.js';
import { Home } from './screens/Home.jsx';
import { Overlay } from './screens/Overlay.jsx';
import { Review } from './screens/Review.jsx';
import { Train } from './screens/Train.jsx';
import { Bar, Button, Mark } from './ui/parts.jsx';

// Says when a newer version is ready, and shows how the update is going.
function UpdateBar({ u, version, act }) {
  const go = (what) => act({ do: what }), later = (name) => <Button look="line" className="tight" onClick={() => go('later')}>{name}</Button>;
  const said = {
    looking: 'Looking for a newer version…', newest: `You have the newest version (${version}).`,
    offline: 'Could not look for updates just now. Check your internet and try again.',
    ready: `Version ${u.version} is ready. You have ${version}.`, downloading: `Downloading version ${u.version}… ${u.percent}%`,
    failed: 'The update did not finish, and nothing has changed. Check your internet and try again.',
  }[u.state];
  if (!said) return null;
  return <div className="update" role="status"><p className="grow">{said}</p>
    {u.state === 'ready' && <>{later('Later')}<Button className="tight" onClick={() => go('install')}>Update now</Button></>}
    {u.state === 'failed' && <>{later('Later')}<Button className="tight" onClick={() => go('install')}>Try again</Button></>}
    {u.state === 'offline' && <>{later('Close')}<Button className="tight" onClick={() => go('check')}>Try again</Button></>}
    {u.state === 'newest' && later('Close')}
    {u.state === 'downloading' && <Bar value={u.percent} color="#00C896" height={8} />}
  </div>;
}

// A choice that is still there next time.
function useKept(name, first) {
  const [v, set] = useState(() => { try { return JSON.parse(localStorage.getItem(name)) ?? first; } catch { return first; } });
  return [v, (x) => { set(x); try { localStorage.setItem(name, JSON.stringify(x)); } catch { /* it just asks again next time */ } }];
}

export function App() {
  const [info, setInfo] = useState(null), [rounds, setRounds] = useState([]), [screen, setScreen] = useState('home'), [last, setLast] = useState(null), [set, setSet] = useKept('set', 'mix'), [record, setRecord] = useKept('record', true), [hear, setHear] = useKept('hear', true), [voice, setVoice] = useKept('voice', 'man'), [ended, setEnded] = useState(false), [lost, setLost] = useState(false), [oops, setOops] = useState('');
  const state = info?.update?.state;
  const mine = useRef(''); // the version this window was opened with. If another one answers, an update has opened its own window, and this one is a leftover
  const load = useCallback(() => call('/api/host/info').then((i) => { mine.current ||= i.version; if (i.version !== mine.current) return window.close(); setInfo(i); setLost(false); }, () => setLost(true)), []);
  const loadRounds = useCallback(() => call('/api/rounds').then(setRounds, () => {}), []);
  useEffect(() => {
    load(); loadRounds();
    const timer = setInterval(load, 2500), open = new EventSource('/api/host/window'); // tells the program the window is open
    return () => { clearInterval(timer); open.close(); };
  }, [load, loadRounds]);
  useEffect(() => { // follow a download closely, then make way for the new version
    if (state === 'downloading') { const t = setInterval(load, 400); return () => clearInterval(t); }
    if (state === 'installing') { const t = setTimeout(() => window.close(), 1200); return () => clearTimeout(t); }
  }, [state, load]);
  const full = (on) => { const d = document; if (on && !d.fullscreenElement) d.documentElement.requestFullscreen?.().catch(() => {}); if (!on && d.fullscreenElement) d.exitFullscreen?.().catch(() => {}); };
  const session = useSession({ version: info?.version, onDone: (x) => { full(false); setLast(x); setScreen('review'); loadRounds(); } });
  const [saved, saveCombos] = useKept('customCombos', []);
  const combos = Array.isArray(saved) ? saved.filter(validCombo) : [];
  const [page,setPage] = useState('Train');
  const navigate = name => {
    if (name==='My combos') setSet('custom');
    setPage(name);
    window.scrollTo(0,0);
  };
  const [handsUp, setHandsUp] = useKept('handsUp', false);
  const roundSet = set === 'custom' ? combos : set;
  const [angle,setAngle]=useKept('fighterAngle','side'), [lead,setLead]=useKept('fighterLead','L');
  const [calibrate,setCalibrate]=useState(false);
  const begin = (keep, setup=false) => { setCalibrate(setup); full(true); setScreen('train'); session.start({ handsUp, set: roundSet, record, hear:!setup && hear, voice, keep, angle, lead, calibrate:setup }); };
  const watch = (round) => call(`/api/rounds/${round.id}/points`).catch(() => null).then((points) => { setLast({ round, points, whole: true }); setScreen('review'); });
  const home = () => { navigate('Train'); session.stop(); full(false); setScreen('home'); loadRounds(); };
  const drawing = useDrawn({ rounds, busy: screen === 'train' || screen === 'overlay' || !!state && ['installing', 'downloading'].includes(state), onDone: loadRounds });
  const picker = useRef(null), pick = () => picker.current.click(), [film, setFilm] = useState(null); // a video to put the tracker on
  const draw = (file, round) => { setFilm({ file, round, n: Date.now() }); setScreen('overlay'); };
  const drawRound = (round) => fetch(`/api/rounds/${round.id}/video`).then(async (r) => { if (!r.ok) throw new Error('The video for this round is not in the videos folder any more'); draw(new File([await r.blob()], round.video), round); }).catch((e) => setOops(e.message));
  const openFolder = () => call('/api/folder', {}).catch((e) => setOops(e.message));
  const act = (body) => call('/api/host/update', body).then((i) => { setInfo(i); setOops(''); }, (e) => setOops(e.message));
  const quit = () => { session.stop(); call('/api/host/quit', {}).finally(() => { setEnded(true); window.close(); }); };

  if (state === 'installing') return <div className="off"><Mark /><h1>Updating</h1><p>It opens again by itself in a moment. Your rounds are kept.</p></div>;
  if (ended || lost && screen === 'home') return <div className="off"><Mark /><h1>{ended ? 'Elite Fight is closed' : 'Elite Fight has stopped'}</h1><p>Open it again from the icon on your desktop.</p></div>;
  if (!info) return <div className="off"><Mark /><p>Starting…</p></div>;
  return <>
    <div hidden={screen !== 'train'}><Train session={session} onStop={home} onCamera={(id) => session.start({ handsUp, angle, lead, calibrate, set: roundSet, record, hear:!calibrate && hear, voice, camera: id })} onRetry={() => session.start({ handsUp, angle, lead, calibrate, set: roundSet, record, hear:!calibrate && hear, voice })} /></div>
    {screen !== 'train' && <div className="shell">
      <header className="top"><Mark /><span className="version">{info.version}</span>
        {screen==='home' ? <nav className="tabs grow">{['Train','My combos','Calibration','My rounds'].map(name=>
          <button key={name} aria-current={page===name?'page':undefined} onClick={()=>navigate(name)}>{name}</button>)}</nav> : <div className="grow" />}
        {screen !== 'home' && <Button look="ondark" icon="back" onClick={home}>Home</Button>}
        <Button look="ondark" icon="update" onClick={() => act({ do: 'check' })}>Check for updates</Button><Button look="ondark" onClick={quit}>Close</Button></header>
      <UpdateBar u={info.update} version={info.version} act={act} />
      {oops && <p className="strip" role="alert">{oops}</p>}
      {screen === 'home' && <Home page={page} navigate={navigate} handsUp={handsUp} onHandsUp={setHandsUp} angle={angle} onAngle={setAngle} lead={lead} onLead={setLead} onCalibrate={()=>begin(null,true)} combos={combos} saveCombos={saveCombos} rounds={rounds} set={SETS[set] ? set : 'mix'} onSet={setSet} record={record} onRecord={setRecord} hear={hear} onHear={setHear} voice={voice} onVoice={(v) => { setVoice(v); hearVoice(v); }} space={info.videoSize} onStart={() => begin()} drawing={drawing} onWatch={watch} onFolder={openFolder} onPick={pick} onDraw={drawRound} onDelete={(id) => call(`/api/rounds/${id}`, undefined, 'DELETE').then(setRounds, (e) => setOops(e.message))} />}
      <input ref={picker} type="file" accept="video/*,.mkv,.mov" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) draw(f, rounds.find((r) => r.video === f.name && !r.drawn)); }} />
      {screen === 'overlay' && film && <Overlay key={film.n} {...film} onPick={pick} onFolder={openFolder} onHome={home} />}
      {screen === 'review' && last && <Review key={last.round.id} {...last} drawing={drawing?.id === last.round.id ? drawing.percent : null} made={rounds.find((r) => r.id === last.round.id)?.drawn} onAgain={last.coach && (() => begin(last.coach))} onHome={home} />}
    </div>}
  </>;
}
