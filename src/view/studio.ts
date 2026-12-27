/** Takes small pictures of the 3D things for the pages and the wheel, so a picture always looks like the thing in the game. */
import * as THREE from 'three';
import { withoutHoles } from './see';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60), box = new THREE.Box3(), mid = new THREE.Vector3(), size = new THREE.Vector3();
let target: THREE.WebGLRenderTarget | null = null;

/** The lights of the small scenes: soft light from everywhere, and the sun over the left shoulder. */
export function addLights(to: THREE.Object3D): void {
  to.add(new THREE.HemisphereLight(0xfff2dc, 0xd98f4a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.7);
  sun.position.set(-0.5, 1, 0.9);
  to.add(sun);
}

/** The picture of one thing as a data URL. `turn` and `lean` turn the camera around it. With `frame`, all things have the same scale, and their origin is at the same place. */
export function picture(renderer: THREE.WebGLRenderer, thing: THREE.Object3D, turn = 0.5, lean = 0.25, px = 160, frame?: { y: number; tall: number }): string {
  if (!scene.children.length) addLights(scene);
  if (target?.width !== px) { target?.dispose(); target = new THREE.WebGLRenderTarget(px, px, { samples: 4, colorSpace: THREE.SRGBColorSpace }); }
  scene.add(thing);
  thing.updateMatrixWorld(true);
  box.setFromObject(thing).getCenter(mid); box.getSize(size);
  if (frame) mid.set(0, frame.y, 0);
  const far = ((frame?.tall ?? Math.max(size.y, Math.hypot(size.x, size.z) * 0.92)) / 2 / Math.tan((12 * Math.PI) / 180)) * 1.08;
  camera.position.set(mid.x + Math.sin(turn) * Math.cos(lean) * far, mid.y + Math.sin(lean) * far, mid.z + Math.cos(turn) * Math.cos(lean) * far);
  camera.lookAt(mid);
  const alpha = renderer.getClearAlpha();
  renderer.setClearAlpha(0);
  renderer.setRenderTarget(target);
  renderer.clear();
  withoutHoles(() => renderer.render(scene, camera));
  const bytes = new Uint8Array(px * px * 4);
  renderer.readRenderTargetPixels(target, 0, 0, px, px, bytes);
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(alpha);
  scene.remove(thing);
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = canvas.height = px;
  if (!g) return '';
  const image = g.createImageData(px, px);
  // The first row of WebGL is the lowest one, and its colors are multiplied by the alpha.
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const from = ((px - 1 - y) * px + x) * 4, to = (y * px + x) * 4, a = bytes[from + 3]!;
    for (let c = 0; c < 3; c++) image.data[to + c] = a ? Math.min(255, (bytes[from + c]! * 255) / a) : 0;
    image.data[to + 3] = a;
  }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}
