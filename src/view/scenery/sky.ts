/** Everything that is too far away to reach: the sky, the sun or the moon, the far hills. It always stays around the eye. */
import * as THREE from 'three';
import { Mesher, clamp, fbm, hex, linear, mix, mul, ringNoise, seeded, step, tiling, type Clock, type Col } from './kit';

export interface SkyLook {
  top: number; mid: number; low: number;
  sun?: { dir: THREE.Vector3; color: number; size: number; halo: number };
  clouds?: { color: number; shade: number; amount: number; stretch: number };
  stars?: number; aurora?: number;
}
const noiseTexture = (): THREE.DataTexture => tiling(128, (u, v) => {
  const a = ringNoise(u, v, 4, 1) * 0.5 + ringNoise(u, v, 8, 2) * 0.27 + ringNoise(u, v, 16, 3) * 0.15 + ringNoise(u, v, 32, 4) * 0.08;
  return [a, ringNoise(u, v, 16, 5) * 0.6 + ringNoise(u, v, 32, 6) * 0.4, ringNoise(u, v, 8, 7)];
}, false);
export { noiseTexture };

export function makeSky(look: SkyLook, clock: Clock): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: true, side: THREE.BackSide, fog: false,
    defines: { ...(look.sun ? { SUN: 1 } : {}), ...(look.clouds ? { CLOUDS: 1 } : {}), ...(look.stars ? { STARS: 1 } : {}), ...(look.aurora ? { AURORA: 1 } : {}) },
    uniforms: {
      uTime: clock.uTime, uTop: { value: linear(look.top) }, uMid: { value: linear(look.mid) }, uLow: { value: linear(look.low) },
      uSun: { value: look.sun?.dir.clone().normalize() ?? new THREE.Vector3(0, 1, 0) }, uSunColor: { value: linear(look.sun?.color ?? 0) }, uSunSize: { value: new THREE.Vector2(look.sun?.size ?? 0, look.sun?.halo ?? 0) },
      uCloud: { value: linear(look.clouds?.color ?? 0) }, uShade: { value: linear(look.clouds?.shade ?? 0) }, uCloudK: { value: new THREE.Vector2(look.clouds?.amount ?? 0, look.clouds?.stretch ?? 1) },
      uStars: { value: look.stars ?? 0 }, uAurora: { value: look.aurora ?? 0 }, uNoise: { value: noiseTexture() },
    },
    vertexShader: `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform float uTime, uStars, uAurora; uniform vec3 uTop, uMid, uLow, uSun, uSunColor, uCloud, uShade; uniform vec2 uSunSize, uCloudK; uniform sampler2D uNoise; varying vec3 vDir;
      float hash( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      void main() {
        vec3 d = normalize( vDir ); float h = max( d.y, 0.0 );
        vec3 c = mix( uLow, uMid, smoothstep( 0.0, 0.22, h ) ); c = mix( c, uTop, smoothstep( 0.15, 0.85, h ) );
        #ifdef STARS
          vec3 g = d * 58.0, id = floor( g ); vec3 f = fract( g ) - 0.5; float r = hash( id );
          float tw = 0.65 + 0.35 * sin( uTime * ( 1.0 + r * 3.0 ) + r * 90.0 );
          c += vec3( 0.85, 0.92, 1.0 ) * step( 0.8, r ) * smoothstep( 0.24 * ( r * 1.6 - 0.8 ), 0.0, length( f ) ) * tw * uStars * smoothstep( 0.02, 0.2, d.y ) * 1.6;
        #endif
        #ifdef AURORA
          vec2 a = d.xz / ( h + 0.32 ); float wave = texture2D( uNoise, a * 0.09 + vec2( uTime * 0.004, 0.0 ) ).r;
          float s = a.y * 0.55 + ( wave - 0.5 ) * 3.4 + 1.0, band = exp( -pow( abs( fract( s ) - 0.35 ) * 5.0, 1.4 ) );
          float ray = texture2D( uNoise, vec2( a.x * 0.6 + wave * 0.8 + uTime * 0.01, 0.3 ) ).g;
          vec3 ac = mix( vec3( 0.08, 0.95, 0.55 ), vec3( 0.55, 0.22, 0.95 ), smoothstep( 0.3, 0.8, fract( s ) + h * 0.35 ) );
          c += ac * band * ( 0.35 + ray * 1.1 ) * uAurora * smoothstep( 0.06, 0.35, h );
        #endif
        #ifdef SUN
          float m = max( dot( d, uSun ), 0.0 );
          c += uSunColor * ( pow( m, 900.0 / max( uSunSize.x, 0.01 ) ) * step( 0.1, uSunSize.x ) * 1.6 + pow( m, 24.0 ) * 0.35 * uSunSize.y + pow( m, 5.0 ) * 0.2 * uSunSize.y );
        #endif
        #ifdef CLOUDS
          vec2 q = d.xz / ( h * uCloudK.y + 0.22 ) * vec2( 0.23, 0.23 * uCloudK.y ) + vec2( uTime * 0.0016, 0.0 );
          float n = texture2D( uNoise, q ).r * 0.72 + texture2D( uNoise, q * 3.1 + 0.4 ).r * 0.28, n2 = texture2D( uNoise, q + uSun.xz * 0.02 ).r * 0.75 + texture2D( uNoise, q * 3.1 + 0.43 ).r * 0.25;
          float k = smoothstep( 1.0 - uCloudK.x, 1.035 - uCloudK.x, n + 0.12 );
          c = mix( c, mix( uCloud, uShade, smoothstep( -0.02, 0.09, n2 - ( 1.0 - uCloudK.x ) + 0.0 ) * 0.8 ), k * smoothstep( 0.03, 0.2, h ) * 0.95 );
        #endif
        gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat); m.frustumCulled = false; m.renderOrder = -10; m.name = 'sky'; return m;
}

/** Painted colors without light and fog, always behind the world. */
export function backdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 color; varying vec3 vC; void main() { vC = pow( color.rgb, vec3( 2.2 ) ) * ( 1.0 + color.a ); vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * ( modelMatrix * vec4( position, 1.0 ) ).xyz, 1.0 ); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vC; void main() {\n gl_FragColor = vec4( vC, 1.0 );\n #include <colorspace_fragment>\n }`,
  });
}
export const behind = (g: THREE.BufferGeometry, mat: THREE.Material, order: number): THREE.Mesh => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; return m; };

export interface Ridge { base: number; high: number; freq: number; seed: number; top: number; low: number; kind?: 'soft' | 'sharp' | 'pine' | 'tower' | 'round' | 'crater' | 'comb'; snow?: number }
/** A line of hills around the whole horizon. The later ones stand in front of the earlier ones. */
export function ridges(m: Mesher, list: readonly Ridge[]): void {
  for (const r of list) {
    const n = 240, top = hex(r.top), low = hex(r.low), rnd = seeded(r.seed * 91);
    const height = (a: number): number => {
      const x = Math.cos(a) * r.freq, y = Math.sin(a) * r.freq, f = fbm(x + r.seed, y - r.seed);
      if (r.kind === 'sharp') return r.base + r.high * (1 - Math.abs(f) * 1.7);
      if (r.kind === 'tower' || r.kind === 'comb') return r.base + r.high * (step(0.05, 0.18, f) * 0.8 + step(0.3, 0.38, f) * 0.35 + 0.1 * f);
      if (r.kind === 'crater') return r.base + r.high * (0.35 + 0.65 * step(-0.1, 0.35, f) - 0.35 * step(0.4, 0.5, f));
      return r.base + r.high * (0.5 + 0.5 * f);
    };
    const start = m.verts;
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2, h = height(a % (Math.PI * 2)), x = Math.cos(a), z = Math.sin(a), h2 = height(a + 0.03), lit = clamp(0.5 + (h2 - h) * 14, 0, 1);
      const c = mul(top, 0.9 + lit * 0.22);
      m.vertex(x, h, z, 0, 1, 0, r.snow ? mix(c, hex(r.snow), step(0.25, 0.75, (h - r.base) / r.high)) : c); m.vertex(x, h * 0.45 - 0.01, z, 0, 1, 0, mix(c, low, 0.55)); m.vertex(x, -0.16, z, 0, 1, 0, low);
      if (k) for (let j = 0; j < 2; j++) { const o = start + (k - 1) * 3 + j; m.tri(o, o + 1, o + 3); m.tri(o + 1, o + 4, o + 3); }
    }
    if (r.kind === 'comb') { // Six-sided cells cover the far walls. Some hold honey, and light comes through others.
      const q = 0.05, dx = q * 1.732; for (let row = 0; row < 12; row++) for (let a = (row % 2) * dx * 0.5; a < 6.2832; a += dx) {
        const y = 0.02 + row * q * 1.5; if (y + q * 0.6 > Math.min(height(a - q), height(a + q), height(a))) continue; const t = rnd(), c = t < 0.22 ? hex(0xffd24a) : t < 0.3 ? hex(0xbfe6f4) : mul(low, 0.5 + rnd() * 0.16), c2 = mix(c, low, 0.45 - y * 0.5);
        const ids = Array.from({ length: 6 }, (_, k) => m.vertex(Math.cos(a + Math.sin(k * 1.0472) * q * 0.8), y + Math.cos(k * 1.0472) * q * 0.8, Math.sin(a + Math.sin(k * 1.0472) * q * 0.8), 0, 1, 0, k > 1 && k < 5 ? c2 : mul(c2, 0.86))); for (let k = 1; k < 5; k++) m.tri(ids[0]!, ids[k]!, ids[k + 1]!);
      }
    }
    if (r.kind === 'pine' || r.kind === 'round') for (let k = 0; k < 260; k++) {
      const a = rnd() * Math.PI * 2, h = height(a), s = (r.kind === 'pine' ? 0.05 : 0.03) * (0.6 + rnd() * 0.8), c = mul(top, 0.86 + rnd() * 0.25), y = h - s * 0.25;
      const pt = (da: number, dy: number, cc: Col) => m.vertex(Math.cos(a + da), y + dy, Math.sin(a + da), 0, 1, 0, cc);
      if (r.kind === 'pine') { for (let j = 0; j < 3; j++) m.tri(pt(-s * (0.34 - j * 0.09), s * j * 0.42, mul(c, 0.8)), pt(s * (0.34 - j * 0.09), s * j * 0.42, c), pt(0, s * (0.8 + j * 0.42), mul(c, 1.15))); }
      else { const mid = pt(0, s * 0.5, c), ring: number[] = []; for (let j = 0; j <= 8; j++) { const f = (j / 8) * Math.PI * 2; ring.push(pt(Math.cos(f) * s, s * 0.5 + Math.sin(f) * s * 0.85, mul(c, 1 + Math.sin(f) * 0.2))); } for (let j = 0; j < 8; j++) m.tri(mid, ring[j]!, ring[j + 1]!); }
    }
  }
}

/** A ball in the sky with its own light and shadow: a moon with craters, or the blue planet. */
export function globe(kind: 'moon' | 'planet', dir: THREE.Vector3, size: number, light: THREE.Vector3): THREE.Mesh {
  const rnd = seeded(5), l = light.clone().normalize(), c = dir.clone().normalize(), v = new THREE.Vector3(), NX = 288, NY = 144;
  const holes = Array.from({ length: 34 }, () => ({ v: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), r: 0.06 + rnd() * rnd() * 0.32 })), d = new Uint8Array(NX * NY * 4);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const f = (x / NX) * 6.2832, t = ((y + 0.5) / NY) * Math.PI; v.set(-Math.cos(f) * Math.sin(t), Math.cos(t), Math.sin(f) * Math.sin(t)); const o = (y * NX + x) * 4; if (v.dot(c) > 0.3) continue;
    const n = fbm(v.x * 1.9 + 4, v.y * 1.9, v.z * 1.9), day = step(-0.25, 0.55, v.dot(l)); let col: Col;
    if (kind === 'planet') {
      col = mix(hex(0x1b63d8), hex(0x37b4f0), step(-0.25, 0.04, n)); if (n > 0.03) col = mix(hex(0x3fae54), hex(0xe2cf7c), step(0.14, 0.4, n)); if (Math.abs(v.y) + n * 0.12 > 0.86) col = hex(0xf4fbff);
      col = mix(col, hex(0xffffff), step(0.1, 0.2, fbm(v.x * 2.6 - 9, v.y * 6, v.z * 2.6)) * 0.88); col = mix(col, hex(0xa8e0ff), (1 - Math.abs(v.dot(c))) ** 3); col = mix(hex(0x0b1b3f), col, 0.1 + 0.9 * day);
    } else { let shade = 0.94 + n * 0.12; for (const h of holes) { const q = v.distanceTo(h.v) / h.r; if (q < 1.15) shade -= q < 0.88 ? 0.12 : -0.05; } col = mix(hex(0x5f74a8), mul(hex(0xfaf6de), shade), 0.4 + 0.6 * day); }
    d[o] = col[0] * 255; d[o + 1] = col[1] * 255; d[o + 2] = col[2] * 255; d[o + 3] = 255;
  }
  const map = new THREE.DataTexture(d, NX, NY); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = map.minFilter = THREE.LinearFilter; map.wrapS = THREE.RepeatWrapping; map.needsUpdate = true;
  const g = new THREE.SphereGeometry(1, 48, 32), uv = g.getAttribute('uv'), p = g.getAttribute('position'); for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k)); for (let k = 0; k < p.count; k++) p.setXYZ(k, c.x * 3 + p.getX(k) * size, c.y * 3 + p.getY(k) * size, c.z * 3 + p.getZ(k) * size);
  return behind(g, new THREE.ShaderMaterial({ depthWrite: false, uniforms: { map: { value: map } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = ( projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ) ).xyww; }', fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() {\n gl_FragColor = vec4( texture2D( map, vUv ).rgb, 1.0 );\n #include <colorspace_fragment>\n }' }), -9);
}
/** A soft round light in the sky, around a moon or a planet. */
export function halo(dir: THREE.Vector3, size: number, color: number, power: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(size, size); g.lookAt(dir.clone().negate()); g.translate(dir.x * 3, dir.y * 3, dir.z * 3);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: linear(color) }, uK: { value: power } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = ( projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ) ).xyww; }',
    fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 vUv; void main() { float r = 1.0 - min( length( vUv ), 1.0 ); gl_FragColor = vec4( uC, r * r * r * uK ); }',
  });
  return behind(g, m, -9.5);
}
/** Adds a flat shape far away, given in degrees to the side and up, as triangles of a fan. */
export function farShape(m: Mesher, yaw: number, points: readonly (readonly [number, number])[], x: number, y: number, s: number, color: Col, color2 = color): void {
  const ids = points.map(([a, b]) => { const f = yaw + (x + a * s), h = y + b * s; return m.vertex(-Math.sin(f), h, -Math.cos(f), 0, 1, 0, mix(color2, color, clamp(b * 0.5 + 0.5))); });
  for (let k = 1; k < ids.length - 1; k++) m.tri(ids[0]!, ids[k]!, ids[k + 1]!);
}
