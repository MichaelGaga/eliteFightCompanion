// Opens the microphone and gives the ear how loud the room is, 200 times a second. The sound itself never leaves /ear.js: it is not kept, saved or sent.
const HEADSET = /hands-free|headset|bluetooth|airpod|earbud|buds/i; // using a headset's microphone can turn its sound to mush

async function choose(camera) { // the one built into his webcam or laptop, because that is what faces the bag
  const all = await navigator.mediaDevices.enumerateDevices(), mics = all.filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId)), cam = all.find((d) => d.kind === 'videoinput' && d.deviceId === camera);
  return (cam?.groupId && mics.find((d) => d.groupId === cam.groupId)) || mics.find((d) => d.label && !HEADSET.test(d.label));
}
export async function listen(sound, ear, camera, heard) {
  const ask = (id) => navigator.mediaDevices.getUserMedia({ video: false, audio: { ...(id ? { deviceId: { exact: id } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  let stream = await ask(), best = await choose(camera).catch(() => null); // names of microphones can only be read once he has said yes
  if (best?.deviceId && best.deviceId !== stream.getAudioTracks()[0]?.getSettings().deviceId) { const other = await ask(best.deviceId).catch(() => null); if (other) { stream.getTracks().forEach((t) => t.stop()); stream = other; } }
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const ctx = sound.ctx; await ctx.audioWorklet.addModule('/ear.js');
    const node = new AudioWorkletNode(ctx, 'ear', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); let late = Infinity;
    ctx.createMediaStreamSource(stream).connect(node, 0, 0); sound.out.connect(node, 0, 1);
    node.port.onmessage = ({ data }) => {
      late = Math.min(late + 1e-5, performance.now() / 1000 - data.at(-1)[0]); // from the sound card's clock to the camera's
      for (const [at, low, high, ownLow, ownHigh] of data) { ear.add(at + late, [low, high], [ownLow, ownHigh]); heard?.(at + late, [low, high, ownLow, ownHigh]); }
    };
  } catch (e) { stop(); throw e; }
  return { stop };
}
