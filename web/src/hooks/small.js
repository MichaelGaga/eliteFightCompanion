// A small copy of a picture, in colour and in grey, for the parts that look at pixels: the bag and the gloves.
import { SMALL } from '../model/bag.js';
export const smallFor = (W, H) => Object.assign(document.createElement('canvas'), { width: SMALL, height: Math.round((SMALL * H) / W) }).getContext('2d', { willReadFrequently: true, alpha: false });
function greyOf(rgba, width, height) {
  const data = new Uint8Array(width * height); for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data, rgba, width, height };
}
export function shrink(g, from) { const { width, height } = g.canvas; g.drawImage(from, 0, 0, width, height); return greyOf(g.getImageData(0, 0, width, height).data, width, height); }

// The same, live. The graphics card shrinks the picture and hands it over when it is ready, so nothing ever stands waiting for it.
// Asking a canvas for its pixels instead makes everything stop until the card has caught up. On a real PC that cost three pictures in four.
const DRAW = ['#version 300 es\nout vec2 at; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); at = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }', '#version 300 es\nprecision mediump float; uniform sampler2D pic; in vec2 at; out vec4 color; void main() { color = vec4(texture(pic, at).rgb, 1.0); }'];
export class Shrinker {
  constructor(W, H) {
    this.size = { width: SMALL, height: Math.round((SMALL * H) / W) }; this.asked = []; this.spare = [];
    try { this.setUp(); } catch (e) { console.warn('small pictures', e); this.gl = null; }
    if (!this.gl) this.here = smallFor(W, H);
  }
  setUp() {
    const { width, height } = this.size, g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('webgl2', { alpha: false, antialias: false, depth: false }); if (!g) return;
    const program = g.createProgram(); DRAW.forEach((code, i) => { const s = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER); g.shaderSource(s, code); g.compileShader(s); g.attachShader(program, s); }); g.linkProgram(program); if (!g.getProgramParameter(program, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(program) || 'no program');
    this.pic = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.pic); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    const out = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, out); g.renderbufferStorage(g.RENDERBUFFER, g.RGBA8, width, height); g.bindFramebuffer(g.FRAMEBUFFER, g.createFramebuffer()); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, out); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error('no small picture');
    g.useProgram(program); g.bindVertexArray(g.createVertexArray()); g.viewport(0, 0, width, height); this.gl = g;
  }
  // ask(video, done): done gets the small copy a moment later, or null when it is already three pictures behind. Always in order.
  ask(video, done) {
    const g = this.gl, one = { done }; if (!g) return done(shrink(this.here, video));
    if (this.asked.length < 3 && !g.isContextLost()) {
      const { width, height } = this.size; one.box = this.spare.pop() || g.createBuffer();
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, video); g.generateMipmap(g.TEXTURE_2D); g.drawArrays(g.TRIANGLES, 0, 3);
      g.bindBuffer(g.PIXEL_PACK_BUFFER, one.box); g.bufferData(g.PIXEL_PACK_BUFFER, width * height * 4, g.STREAM_READ); g.readPixels(0, 0, width, height, g.RGBA, g.UNSIGNED_BYTE, 0); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); one.when = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); one.at = performance.now();
    }
    this.asked.push(one); if (!this.timer) this.timer = setTimeout(() => this.look());
  }
  look() {
    const g = this.gl; this.timer = null;
    while (this.asked.length) {
      const one = this.asked[0]; let small = null;
      if (one.when) {
        const late = g.isContextLost() || performance.now() - one.at > 1000; if (!late && g.getSyncParameter(one.when, g.SYNC_STATUS) !== g.SIGNALED) break;
        if (!late) { const { width, height } = this.size, rgba = new Uint8ClampedArray(width * height * 4); g.bindBuffer(g.PIXEL_PACK_BUFFER, one.box); g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, rgba); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); small = greyOf(rgba, width, height); }
        g.deleteSync(one.when); this.spare.push(one.box);
      }
      this.asked.shift(); one.done(small);
    }
    if (this.asked.length && !this.timer) this.timer = setTimeout(() => this.look(), 2);
  }
  close() { clearTimeout(this.timer); this.asked.splice(0).forEach((x) => x.done(null)); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
}
