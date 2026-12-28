/** Pictures that the 3D view takes of its own things. main.ts sets the camera, so the pages do not know the 3D library. */
let take: (key: string) => string = () => '';
const ready = new Map<string, string>();

export function setCamera(f: (key: string) => string): void { take = f; }
/** A data URL. The keys are "hat-3", "item-key", "shape-wall", "box", and "blocks". */
export function picture(key: string): string {
  let url = ready.get(key);
  if (url === undefined) { url = take(key); if (url) ready.set(key, url); }
  return url;
}
