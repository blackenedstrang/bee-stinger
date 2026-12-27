/** The paint of the characters: soft cartoon light, brush strokes of fur, a bright rim, cracks that glow, and a dark outline. */
import * as THREE from 'three';
import { seeShader, seeThrough } from '../see';

export interface Paint {
  /** Color and power of the light in the cracks. */
  crack?: number; heat?: number;
  /** The own body of the player: always in front of the world, and without fog. */
  near?: boolean;
}
export interface CharMaterial { body: THREE.MeshToonMaterial; flash: { value: number }; heat: { value: number }; dispose(): void }

let marks: THREE.Texture | undefined, steps: THREE.DataTexture | undefined;

/** One picture for all: red holds strokes of fur, green holds cracks. It repeats at its borders. */
export function marksTexture(): THREE.Texture {
  if (marks) return marks;
  const N = 256, data = new Uint8Array(N * N * 4), red = new Float32Array(N * N).fill(0.5);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 1500; k++) {
    const x0 = rnd() * N, y0 = rnd() * N, len = 14 + rnd() * 26, lean = (rnd() - 0.5) * 0.7, light = rnd() < 0.5 ? 0.5 : -0.5, wide = 1 + rnd() * 1.8;
    for (let t = 0; t < len; t += 0.5) {
      const w = wide * Math.sin((t / len) * Math.PI);
      for (let d = -w; d <= w; d += 0.7) {
        const x = Math.floor(x0 + lean * t + Math.sin(t * 0.12 + k) * 1.5 + d + N) % N, y = Math.floor(y0 + t) % N, o = y * N + x;
        red[o] = red[o]! + light * 0.3 * (1 - Math.abs(d) / (w + 0.5));
      }
    }
  }
  const pts = Array.from({ length: 26 }, () => [rnd() * N, rnd() * N] as const);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 1e9, b = 1e9;
    const wx = x + Math.sin((y / N) * Math.PI * 8) * 5, wy = y + Math.sin((x / N) * Math.PI * 10) * 5;
    for (const [px, py] of pts) {
      let dx = Math.abs(wx - px) % N, dy = Math.abs(wy - py) % N; dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const o = (y * N + x) * 4;
    data[o] = Math.max(0, Math.min(1, red[y * N + x]!)) * 255; data[o + 1] = Math.max(0, 1 - (b - a) / 7) * 255; data[o + 3] = 255;
  }
  marks = new THREE.DataTexture(data, N, N);
  marks.wrapS = marks.wrapT = THREE.RepeatWrapping; marks.magFilter = THREE.LinearFilter; marks.minFilter = THREE.LinearMipmapLinearFilter; marks.generateMipmaps = true; marks.needsUpdate = true;
  return marks;
}

/** The light falls in soft steps, as in a cartoon. */
export function stepsTexture(): THREE.DataTexture {
  if (steps) return steps;
  const N = 64, d = new Uint8Array(N * 4), ease = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) { const x = i / (N - 1), v = 0.3 + 0.34 * ease(0.4, 0.55, x) + 0.36 * ease(0.62, 0.8, x); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }
  steps = new THREE.DataTexture(d, N, 1); steps.magFilter = steps.minFilter = THREE.LinearFilter; steps.needsUpdate = true;
  return steps;
}

const NEAR = 'gl_Position.z = gl_Position.z * 0.05 - gl_Position.w * 0.95;';

export function charMaterial(o: Paint = {}): CharMaterial {
  const flash = { value: 0 }, heat = { value: o.heat ?? 0 }, crack = { value: new THREE.Color(o.crack ?? 0) };
  const body = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: stepsTexture(), fog: !o.near });
  body.onBeforeCompile = (s) => {
    s.uniforms.uMarks = { value: marksTexture() }; s.uniforms.uFlash = flash; s.uniforms.uHeat = heat; s.uniforms.uCrack = crack;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 fx;\nvarying vec4 vFx;\nvarying vec3 vRest;\nvarying vec3 vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fx; vRest = position; vRestN = normal;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${o.near ? NEAR : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFx;\nvarying vec3 vRest;\nvarying vec3 vRestN;\nuniform sampler2D uMarks;\nuniform float uFlash;\nuniform float uHeat;\nuniform vec3 uCrack;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sideW = vRestN * vRestN; sideW /= sideW.x + sideW.y + sideW.z + 1e-4;
        vec2 mark = texture2D(uMarks, vRest.zy * 0.9).rg * sideW.x + texture2D(uMarks, vRest.xy * 0.9).rg * sideW.z + texture2D(uMarks, vRest.xz * 0.9).rg * sideW.y;
        diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * mark.r, vFx.x);
        float crackA = mark.g * vFx.y;
        diffuseColor.rgb *= 1.0 - 0.6 * crackA;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float rim = smoothstep(0.55, 0.95, edge) * (0.55 + 0.45 * normal.y);
        totalEmissiveRadiance += diffuseColor.rgb * (0.1 + vFx.z) + (diffuseColor.rgb * 0.6 + 0.13) * rim * 1.1 * (1.0 - vFx.w);
        totalEmissiveRadiance += uCrack * uHeat * crackA;
        totalEmissiveRadiance += vec3(0.9) * vFx.w * smoothstep(0.95, 0.975, dot(normal, vec3(-0.34, 0.62, 0.707)));`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.25, 1.2, 1.05), uFlash * 0.85);\n#include <opaque_fragment>');
    if (!o.near) seeShader(s);
  };
  body.customProgramCacheKey = () => `bee-char-${o.near ? 1 : 0}`;
  if (!o.near) seeThrough(body);
  return { body, flash, heat, dispose: () => body.dispose() };
}

const lines = new Map<string, THREE.MeshBasicMaterial>();
/** The outline: the back side of the same form, a little thicker, in a dark tone of its own color. All characters share it. */
export function lineMaterial(near = false): THREE.MeshBasicMaterial {
  const key = `bee-line-${near ? 1 : 0}`, old = lines.get(key);
  if (old) return old;
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: !near });
  m.color.setRGB(0.13, 0.1, 0.12);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${near ? '0.004' : '(0.009 + 0.0017 * clamp(-modelViewMatrix[3].z, 0.0, 40.0))'};`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${near ? NEAR : ''}`);
    if (!near) seeShader(s);
  };
  if (!near) seeThrough(m);
  m.customProgramCacheKey = () => key;
  lines.set(key, m);
  return m;
}
