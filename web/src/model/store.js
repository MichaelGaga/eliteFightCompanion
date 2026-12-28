// Everything the window asks of the program behind it.
export async function call(path, body, method) {
  const r = await fetch(path, body === undefined && !method ? {} : { method: method || 'POST', headers: { 'X-EliteFight': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.text()).trim() || 'That did not work');
  return r.json();
}
export const saveRound = (round) => call(`/api/rounds/${round.id}`, round);
// Changes a few things about a round, whatever else has been saved about it since.
export const changeRound = async (id, more) => { const now = (await call('/api/rounds')).find((r) => String(r.id) === String(id)); if (now) await saveRound({ ...now, ...more }); };
const sendFilm = async (path, film) => { // straight from memory to disk, never as text
  const r = await fetch(path, { method: 'POST', headers: { 'X-EliteFight': '1' }, body: film }); if (!r.ok) throw new Error(await r.text()); return (await r.json()).video;
};
export const saveVideo = (id, kind, film, drawn) => sendFilm(`/api/rounds/${id}/video/${kind}${drawn ? '?drawn' : ''}`, film);
export const saveOther = (name, film) => sendFilm(`/api/videos?name=${encodeURIComponent(name)}`, film); // one that is not from a round
export const savePoints = (id, points) => call(`/api/rounds/${id}/points`, points);
