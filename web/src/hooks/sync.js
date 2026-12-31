// Render coach cues on the camera timeline. A throttled live AudioContext can
// produce far fewer samples than the elapsed time, even in a continuous MP4.
import { Sound } from './sound.js';

export function schedule(ctx, voice, events, origin) {
  const mix = Object.assign(Object.create(Sound.prototype), {ctx, voice, playing: [], out:ctx.destination});
  for (const {at,kind,line} of events) {
    mix.when = Math.max(0,at-origin);
    if (kind==='say') mix.say(line);
    else mix.play(line);
  }
}

export async function syncFilm(blob, kind, sound, origin) {
  const m = await import('mediabunny');
  const input = new m.Input({source:new m.BlobSource(blob),formats:m.ALL_FORMATS});
  try {
    const track = await input.getPrimaryVideoTrack();
    const seconds = await track.computeDuration();
    const rate=48000;
    const ctx=new OfflineAudioContext(1,Math.ceil(seconds*rate),rate);
    schedule(ctx,sound.voice,sound.events,origin);
    const samples=await ctx.startRendering();
    const target=new m.BufferTarget();
    const output=new m.Output({format:kind==='mp4'?new m.Mp4OutputFormat():new m.WebMOutputFormat(),target});
    const video=new m.EncodedVideoPacketSource(await track.getCodec());
    const codec=kind==='mp4' && await m.canEncodeAudio('aac',{sampleRate:rate,numberOfChannels:1,bitrate:96000})?'aac':'opus';
    const audio=new m.AudioBufferSource({codec,bitrate:96000});
    output.addVideoTrack(video); output.addAudioTrack(audio);
    await output.start();
    const copy=async()=>{
      const sink=new m.EncodedPacketSink(track);
      let meta={decoderConfig:await track.getDecoderConfig()};
      for await (const packet of sink.packets()) { await video.add(packet,meta); meta=undefined; }
      video.close();
    };
    await Promise.all([copy(),audio.add(samples).then(()=>audio.close())]);
    await output.finalize();
    return new Blob([target.buffer],{type:blob.type});
  } finally { input.dispose(); }
}
