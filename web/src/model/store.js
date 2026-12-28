// Everything the window asks of the program behind it.
export async function call(path, body, method) {
  const r = await fetch(path, body === undefined && !method ? {} : { method: method || 'POST', headers: { 'X-EliteFight': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.text()).trim() || 'That did not work');
  return r.json();
}
export const saveRound = (round) => call(`/api/rounds/${round.id}`, round);
export const savePoints = (id, points) => call(`/api/rounds/${id}/points`, points);
