// A small copy of a picture, in colour and in grey, for the parts that look at pixels: the bag and the gloves.
import { SMALL } from '../model/bag.js';
export const smallFor = (W, H) => Object.assign(document.createElement('canvas'), { width: SMALL, height: Math.round((SMALL * H) / W) }).getContext('2d', { willReadFrequently: true, alpha: false });
export function shrink(g, from) {
  const { width, height } = g.canvas; g.drawImage(from, 0, 0, width, height); const rgba = g.getImageData(0, 0, width, height).data, data = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data, rgba, width, height };
}
