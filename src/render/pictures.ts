// The 2D pictures taken from the approved artwork: the Host's on-air reactions, the fake
// adverts and the logo (jpg), and the HUD icons (png with clean transparency).
// Made by tools/art/crop_sheets.py and tools/art/clean_exports.py; nothing is redrawn.
const found = import.meta.glob('../assets/art/*.{jpg,png}', { eager: true, import: 'default' }) as Record<string, string>;

/** Picture name (file name without extension) to URL. */
export const ART: Record<string, string> = {};
for (const path in found) ART[path.slice(path.lastIndexOf('/') + 1, -4)] = found[path];

const cache: Record<string, HTMLImageElement> = {};

/** A picture as an image element; it may still be loading (check .complete). */
export function picture(name: string): HTMLImageElement {
  let im = cache[name];
  if (!im) {
    im = cache[name] = new Image();
    im.decoding = 'async';
    if (ART[name]) im.src = ART[name];
  }
  return im;
}

export const ready = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;

// start loading everything straight away
for (const name in ART) picture(name);
