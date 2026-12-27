/** Two small rooms for the pages of the beehive corners: the bee that tries on hats, and the table with the honey statue. */
import * as THREE from 'three';
import { aimAt, SIZE, type Aim, type Statue } from '../core/statue';
import { StatueMesh } from './extras';
import { wearHat } from './models/hats';
import { calm, makeHero } from './models/hero';
import { makePlinth } from './props/corners';
import { withoutHoles } from './see';
import { addLights } from './studio';

type Room = 'hats' | 'statue';
const FOV = 30;

/** The same warm sun rays as on the title page. */
function sunrays(): THREE.Texture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = 512, h = 384;
  c.width = w; c.height = h;
  const soft = g.createRadialGradient(w / 2, h * 0.55, 20, w / 2, h * 0.55, w * 0.62);
  soft.addColorStop(0, '#ffe38a'); soft.addColorStop(1, '#ffb02e');
  g.fillStyle = soft; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.beginPath(); g.moveTo(w / 2, h * 0.55); g.arc(w / 2, h * 0.55, w, a, a + Math.PI / 14); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Workshop {
  private room: Room | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 4 / 3, 0.1, 80);
  private bee = makeHero();
  private pose = calm();
  private table = new THREE.Group();
  private blocks: StatueMesh;
  private king = false; private hop = 9; private time = 0;
  private yaw = 0.5; private pitch = 0.45;
  private size = new THREE.Vector2(); private ray = new THREE.Raycaster();

  constructor(private renderer: THREE.WebGLRenderer, private statue: Statue) {
    this.scene.background = sunrays();
    addLights(this.scene);
    const plinth = makePlinth().root;
    plinth.scale.setScalar(3); plinth.position.y = -1.86;
    this.blocks = new StatueMesh(statue);
    const grid = new THREE.GridHelper(SIZE, SIZE, 0xa8641a, 0xa8641a); grid.position.y = 0.02;
    this.table.add(plinth, grid, this.blocks.mesh);
    this.bee.root.scale.setScalar(1 / 1.5);
    this.scene.add(this.bee.root, this.table);
  }
  /** `crowned`: without a hat the bee wears the crown of the last level. */
  open(room: Room, hat: number, crowned = false): void {
    this.room = room; this.king = crowned; this.pose.crowned = crowned && !hat;
    this.bee.root.visible = room === 'hats'; this.table.visible = room === 'statue';
    this.yaw = room === 'hats' ? 0.35 : 0.5; this.pitch = 0.45;
    wearHat(this.bee.root, hat);
  }
  /** The bee puts on another hat and jumps for joy. */
  wear(hat: number): void { this.hop = 0; this.pose.crowned = this.king && !hat; wearHat(this.bee.root, hat); }
  /** A finger moves over the room, in points of the screen. */
  drag(dx: number, dy: number): void { this.yaw -= dx * 0.01; this.pitch = Math.max(0.05, Math.min(1.35, this.pitch + dy * 0.008)); }
  /** What is under a finger. x and y go from -1 to 1. */
  aim(x: number, y: number): Aim {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const { origin: o, direction: d } = this.ray.ray, half = SIZE / 2;
    return aimAt(this.statue, [o.x + half, o.y, o.z + half], [d.x, d.y, d.z]);
  }
  frame(dt: number): void {
    this.time += dt; this.hop += dt;
    const { camera: c } = this;
    this.renderer.getSize(this.size);
    const w = this.size.x, h = this.size.y;
    c.aspect = w / h;
    if (this.room === 'hats') {
      // The bee stands in the left part, because the hats need the right one.
      c.setViewOffset(w, h, w * 0.27, 0, w, h);
      c.position.set(0, 0.75, -3.6); c.lookAt(0, 0.5, 0);
      const t = this.hop, up = t < 0.6 ? Math.sin((t / 0.6) * Math.PI) * 0.22 : 0;
      this.bee.root.position.set(0, up, 0); this.bee.root.rotation.y = this.yaw + 0.12 * Math.sin(this.time * 0.9) + (t < 0.6 ? (t / 0.6) * Math.PI * 2 : 0);
      this.pose.time = this.time; this.pose.happy = t < 0.9; this.bee.pose(this.pose);
    } else {
      this.blocks.sync();
      const far = 25, y = 2.9;
      c.setViewOffset(w, h, 0, h * 0.05, w, h);
      c.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * far, y + Math.sin(this.pitch) * far, Math.cos(this.yaw) * Math.cos(this.pitch) * far); c.lookAt(0, y, 0);
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    withoutHoles(() => this.renderer.render(this.scene, c));
  }
}
