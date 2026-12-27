/**
 * Holes in the world for the views from outside: what stands between the camera and the bee or its target, or very near to the camera, fades away in small dots.
 * The view through the eyes of the bee uses the shaders without this part, because a shader that can leave out points costs more on an iPad.
 */
import * as THREE from 'three';

/** The bee and its target as the camera sees them, and how large the holes are: 0 is off. */
const uSee = { value: [new THREE.Vector4(0, 0, -5, 0), new THREE.Vector4(0, 0, -5, 0)] };
/** Everything nearer to the camera than this fades away. For plants the side view sets a larger distance, so that the crown of a tree never fills the picture. */
const uClose = { value: 1.25 }, uCloseFew = { value: 1.25 };
export const setClose = (plants: number): void => { uClose.value = plants; };
const all = new Set<THREE.Material>();
let on = false;

function write(m: THREE.Material): void {
  const d = { ...(m.defines as Record<string, unknown> | undefined) };
  if (on) d.SEE = ''; else delete d.SEE;
  m.defines = d;
}
/** The material takes part in the holes. Call `seeShader` in its onBeforeCompile. */
export function seeThrough<M extends THREE.Material>(m: M): M {
  all.add(m); write(m);
  m.addEventListener('dispose', () => all.delete(m));
  return m;
}
/** Changes all materials to the shaders with or without holes. */
export function setSeeThrough(v: boolean): void {
  if (v === on) return;
  on = v;
  for (const m of all) { write(m); m.needsUpdate = true; }
}
/** `which`: 0 is the hole for the bee, and 1 is the hole for its target. */
export function aimSeeThrough(which: 0 | 1, at: THREE.Vector3, camera: THREE.Camera, size: number): void {
  const p = V.copy(at).applyMatrix4(camera.matrixWorldInverse);
  uSee.value[which]!.set(p.x, p.y, p.z, size);
}
/** Draws another scene without holes: the rooms of the corners and the pictures of the things have their own cameras. */
export function withoutHoles(draw: () => void): void {
  const [a, b] = uSee.value as [THREE.Vector4, THREE.Vector4], keep = [a.w, b.w, uClose.value, uCloseFew.value] as const;
  a.w = b.w = 0; uClose.value = uCloseFew.value = 1e-4;
  draw();
  [a.w, b.w, uClose.value, uCloseFew.value] = keep;
}
const V = new THREE.Vector3();

const HEAD = '#ifdef SEE\nvarying vec3 vSee;\nuniform vec4 uSee[ 2 ];\nuniform float uClose;\n#endif\n';
const HOLE = `
      #ifdef SEE
      {
        float hole = 0.0;
        for ( int k = 0; k < 2; k ++ ) {
          vec4 q = uSee[ k ];
          float far = length( q.xyz ), on = dot( vSee, q.xyz ) / far, off = length( vSee - q.xyz * ( on / far ) );
          // A hole like a cone: small at the camera, and as large as the bee at the bee.
          hole = max( hole, ( 1.0 - smoothstep( far - 1.7, far - 0.9, on ) ) * step( 0.0, on ) * ( 1.0 - smoothstep( 0.65, 1.0, off / ( q.w * ( 0.35 + 0.65 * on / far ) + 1e-3 ) ) ) * ( k == 0 ? 1.0 : step( 1.4, length( vSee - uSee[ 0 ].xyz ) ) ) );
        }
        float close = 1.0 - smoothstep( uClose * 0.4, uClose, length( vSee ) );
        float dots = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        if ( max( hole, close ) > dots * 0.98 + 0.01 ) discard;
      }
      #endif
`;

export function seeShader(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, plants = false): void {
  s.uniforms.uSee = uSee; s.uniforms.uClose = plants ? uClose : uCloseFew;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\n#ifdef SEE\nvarying vec3 vSee;\n#endif')
    .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef SEE\nvSee = mvPosition.xyz;\n#endif');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${HOLE}`);
}

/** The same for a sheet of water, lava, or honey, which has a shader of its own (see `liquid` in scenery/air.ts). */
export function seeLiquid(m: THREE.ShaderMaterial): THREE.ShaderMaterial {
  m.uniforms.uSee = uSee; m.uniforms.uClose = uClose;
  m.vertexShader = `#ifdef SEE\nvarying vec3 vSee;\n#endif\n${m.vertexShader.replace('vFog = -mv.z;', 'vFog = -mv.z;\n#ifdef SEE\nvSee = mv.xyz;\n#endif\n')}`;
  m.fragmentShader = HEAD + m.fragmentShader.replace('void main() {', `void main() {${HOLE}`);
  return seeThrough(m);
}
