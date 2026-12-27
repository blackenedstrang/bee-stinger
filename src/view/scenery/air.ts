/** Things that move in the air: snow, leaves, sparks, butterflies, rays of light, mist, falling water, and liquids. All of it moves in the shader. */
import * as THREE from 'three';
import { linear, pick, seeded, shaded, type Clock, type Rng } from './kit';

export interface AirLook { kind: 'glow' | 'snow' | 'leaf' | 'spark'; count: number; size: number; colors: readonly number[]; box?: [number, number, number]; speed: [number, number, number]; swirl: number; light?: boolean; blink?: number }
/** Small things fill a box around the eye. A thing that leaves the box on one side comes back on the other side. */
export function makeAir(look: AirLook, clock: Clock, seed: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), rnd = seeded(seed + 5), b = look.box ?? [44, 20, 44];
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(look.count * 4), c = new Float32Array(look.count * 3), col = new THREE.Color();
  for (let k = 0; k < look.count; k++) { s.set([rnd() * b[0], rnd() * b[1], rnd() * b[2], rnd()], k * 4); col.set(pick(look.colors, rnd())); c.set([col.r, col.g, col.b], k * 3); }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aColor', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = look.count;
  const spin = look.kind === 'leaf', add = look.light ?? look.kind !== 'leaf';
  const mat = shaded(clock, { uBox: { value: new THREE.Vector3(...b) }, uSpeed: { value: new THREE.Vector3(...look.speed) }, uK: { value: new THREE.Vector3(look.size, look.swirl, look.blink ?? 0) } }, `
    attribute vec4 aSeed; attribute vec3 aColor; uniform vec3 uBox, uSpeed, uK; varying vec2 vP; varying vec4 vC;
    void main() {
      float w = aSeed.w, t = uTime * ( 0.7 + w * 0.6 );
      vec3 p = aSeed.xyz + uSpeed * t + vec3( sin( t * 0.9 + w * 40.0 ), 0.5 * sin( t * 1.3 + w * 70.0 ), cos( t * 0.7 + w * 55.0 ) ) * uK.y;
      p = mod( p - uEye + uBox * 0.5, uBox ) - uBox * 0.5; vec3 edge = abs( p ) / uBox * 2.0; p += uEye;
      float size = uK.x * ( 0.55 + w * 0.9 ); vP = position.xy;
      vec4 mv;
      ${spin ? `float a = t * 2.0 + w * 30.0, q = t * 1.4 + w * 17.0; vec3 l = vec3( position.x * cos( a ), position.x * sin( a ) * 0.6, position.y ); l = vec3( l.x, l.y * cos( q ) - l.z * sin( q ), l.y * sin( q ) + l.z * cos( q ) ); mv = viewMatrix * vec4( p + l * size, 1.0 );`
      : 'mv = viewMatrix * vec4( p, 1.0 ); mv.xy += position.xy * size;'}
      vFog = -mv.z; float near = smoothstep( 0.5, 1.6, vFog );
      vC = vec4( aColor * ${spin ? '( 0.75 + 0.35 * sin( a ) )' : '1.0'}, ( 1.0 - smoothstep( 0.75, 1.0, max( edge.x, max( edge.y, edge.z ) ) ) ) * near * mix( 1.0, 0.5 + 0.5 * sin( t * 2.6 + w * 60.0 ), uK.z ) );
      gl_Position = projectionMatrix * mv;
    }`, `varying vec2 vP; varying vec4 vC;
    void main() {
      float r = length( vP );
      ${look.kind === 'leaf' ? 'float a = abs( vP.x ) - 0.62 * ( 1.0 - vP.y * vP.y ); if ( a > 0.0 || vC.a < 0.4 ) discard; vec3 c = vC.rgb * ( abs( vP.x ) < 0.06 ? 0.75 : 1.0 ); float k = 1.0;'
      : look.kind === 'snow' ? 'float k = smoothstep( 1.0, 0.45, r ); vec3 c = vC.rgb;'
      : look.kind === 'spark' ? 'float k = smoothstep( 1.0, 0.0, r ); k = k * k * 0.6 + smoothstep( 0.4, 0.15, r ); vec3 c = mix( vC.rgb, vec3( 1.0, 0.95, 0.75 ), smoothstep( 0.4, 0.0, r ) );'
      : 'float k = smoothstep( 1.0, 0.0, r ); k = k * k * 0.75 + smoothstep( 0.32, 0.12, r ) * 0.7; vec3 c = mix( vC.rgb, vec3( 1.0 ), smoothstep( 0.3, 0.0, r ) * 0.7 );'}
      if ( k * vC.a < 0.01 ) discard;
      gl_FragColor = vec4( c, k * ${look.kind === 'leaf' ? '1.0' : 'vC.a'} ); OUT;
    }`, add ? { blending: look.kind === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending } : spin ? { side: THREE.DoubleSide, transparent: false, depthWrite: true } : {});
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6; m.name = 'air'; return m;
}

/** Butterflies or birds. Each flies its own loop around a home, and the wings beat. */
export function makeFlock(kind: 'butterfly' | 'bird' | 'bat', homes: readonly THREE.Vector3[], colors: readonly number[], clock: Clock, seed: number, size = 1): THREE.Mesh {
  const pos: number[] = [], shade: number[] = [], rnd: Rng = seeded(seed + 77), g = new THREE.InstancedBufferGeometry();
  const tri = (k: number, ...p: number[]) => { pos.push(...p); shade.push(k, k, k); };
  // The nose looks toward -z. The x of a corner tells the shader how far it goes up and down.
  if (kind === 'butterfly') for (const s of [-1, 1]) { tri(1.0, 0, 0, -0.1, s * 0.5, 0, -0.5, s * 0.62, 0, -0.08); tri(0.9, 0, 0, -0.1, s * 0.62, 0, -0.08, 0, 0, 0.12); tri(0.72, 0, 0, 0.05, s * 0.46, 0, 0.12, s * 0.3, 0, 0.5); tri(0.3, 0, 0, -0.36, s * 0.05, 0.02, 0, 0, 0, 0.36); }
  else for (const s of [-1, 1]) { tri(1, 0, 0, -0.22, s * 0.5, 0, -0.18, 0, 0, 0.2); tri(0.8, s * 0.5, 0, -0.18, s * 1.05, 0, 0.12, s * 0.3, 0, 0.1); tri(1.15, 0, 0.1, -0.1, s * 0.11, 0, 0, 0, 0, -0.62); tri(0.95, 0, 0.1, -0.1, s * 0.11, 0, 0, 0, 0, 0.5); tri(0.7, 0, 0, 0.3, s * 0.16, 0, 0.85, 0, 0, 0.7); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  const n = homes.length, h = new Float32Array(n * 3), s = new Float32Array(n * 4), c = new Float32Array(n * 3), col = new THREE.Color();
  homes.forEach((p, k) => { h.set([p.x, p.y, p.z], k * 3); s.set([rnd(), rnd(), rnd(), rnd()], k * 4); col.set(pick(colors, rnd())); c.set([col.r, col.g, col.b], k * 3); });
  g.setAttribute('aHome', new THREE.InstancedBufferAttribute(h, 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aColor', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n;
  const far = kind === 'bird' ? 9 : 2.6, beat = kind === 'butterfly' ? 13 : 8;
  const mat = shaded(clock, { uSize: { value: size } }, `
    attribute vec3 aHome, aColor; attribute vec4 aSeed; attribute float aShade; uniform float uSize; varying vec3 vC;
    vec3 way( float t ) { return vec3( sin( t + aSeed.x * 6.3 ), 0.35 * sin( t * 2.3 + aSeed.y * 6.3 ), cos( t * ( 0.8 + aSeed.z * 0.4 ) + aSeed.y * 6.3 ) ) * ${far.toFixed(1)} * ( 0.6 + aSeed.w * 0.7 ); }
    void main() {
      float t = uTime * ( 0.35 + aSeed.z * 0.35 ) * ${kind === 'bird' ? '0.9' : '1.0'}; vec3 a = way( t ), f = normalize( way( t + 0.05 ) - a ), r = normalize( cross( f, vec3( 0.0, 1.0, 0.0 ) ) ), u = cross( r, f );
      float w = sin( uTime * ${beat.toFixed(1)} * ( 0.8 + aSeed.x * 0.5 ) + aSeed.y * 40.0 ) * ${kind === 'butterfly' ? '1.1' : '0.55'} + 0.25; vec3 p = position; float x = abs( p.x );
      p.x *= cos( w ); p.y += x * sin( w );
      vec4 mv = viewMatrix * vec4( aHome + a + ( r * p.x + u * p.y - f * p.z ) * uSize * ( 0.7 + aSeed.w * 0.6 ), 1.0 );
      vC = aColor * aShade * ( 0.8 + 0.3 * sin( w ) ); vFog = -mv.z; gl_Position = projectionMatrix * mv;
    }`, 'varying vec3 vC; void main() { gl_FragColor = vec4( vC, 1.0 ); OUT; }', { side: THREE.DoubleSide, transparent: false, depthWrite: true });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.name = 'flock'; return m;
}

export interface LiquidLook { deep: number; mid: number; light: number; glow?: number; speed?: number; scale?: number; /** How much of the light color it shows. */ foam?: number }
/** The material of lava, water, goo, honey, or clouds. It flows along the second value of its uv. */
export function liquid(look: LiquidLook, clock: Clock, noise: THREE.Texture, flow = 0, clear = 1): THREE.ShaderMaterial {
  return shaded(clock, { uDeep: { value: linear(look.deep) }, uMid: { value: linear(look.mid) }, uLight: { value: linear(look.light) }, uNoise: { value: noise }, uFoam: { value: look.foam ?? 0.5 }, uK: { value: new THREE.Vector4(look.speed ?? 1, look.scale ?? 1, look.glow ?? 1, flow) } }, `
    varying vec2 vUv2; varying vec3 vView; varying vec3 vN;
    void main() { vUv2 = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vView = cameraPosition - w.xyz; vN = normal; vec4 mv = viewMatrix * w; vFog = -mv.z; gl_Position = projectionMatrix * mv; }`, `
    uniform vec3 uDeep, uMid, uLight; uniform float uFoam; uniform sampler2D uNoise; uniform vec4 uK; varying vec2 vUv2; varying vec3 vView; varying vec3 vN;
    void main() {
      vec2 p = vUv2 * uK.y; float t = uTime * uK.x; p.y += t * uK.w;
      float a = texture2D( uNoise, p * 0.11 + vec2( t * 0.011, t * 0.007 ) ).r, b = texture2D( uNoise, p * vec2( 0.23, 0.19 ) - vec2( t * 0.013, -t * 0.009 ) + a * 0.16 ).r;
      float n = a * 0.55 + b * 0.6, vein = 1.0 - smoothstep( 0.0, 0.055, abs( n - 0.575 ) ), glint = smoothstep( 0.69, 0.76, b + a * 0.18 );
      vec3 c = mix( uDeep, uMid, smoothstep( 0.36, 0.72, n ) ); c = mix( c, uLight, ( vein * 0.75 + glint * 0.9 ) * uFoam );
      float fr = pow( 1.0 - abs( dot( normalize( vView ), normalize( vN ) ) ), 3.0 ); c = mix( c, uLight, fr * 0.35 );
      gl_FragColor = vec4( c * uK.z, ${clear.toFixed(2)} ); OUT;
    }`, clear < 1 ? { side: THREE.DoubleSide } : { transparent: false, depthWrite: true, side: THREE.DoubleSide });
}

/** Rays of light from above: long soft sheets that turn around their own long axis toward the eye. */
export function makeRays(spots: readonly { x: number; y: number; z: number; h: number; w: number }[], lean: [number, number], color: number, power: number, clock: Clock): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(spots.length * 3), b = new Float32Array(spots.length * 3); spots.forEach((s, k) => { a.set([s.x, s.y, s.z], k * 3); b.set([s.w, s.h, (k * 0.37) % 1], k * 3); });
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 3)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(b, 3)); g.instanceCount = spots.length;
  const mat = shaded(clock, { uC: { value: linear(color) }, uK: { value: new THREE.Vector3(lean[0], lean[1], power) } }, `
    attribute vec3 aAt, aSize; uniform vec3 uK; varying vec2 vP; varying float vA;
    void main() {
      vec3 axis = normalize( vec3( uK.x, 1.0, uK.y ) ), mid = aAt + axis * position.y * aSize.y, side = normalize( cross( axis, cameraPosition - mid ) );
      vec4 mv = viewMatrix * vec4( mid + side * position.x * aSize.x * ( 1.25 - position.y * 0.5 ), 1.0 ); vP = position.xy; vFog = -mv.z;
      vA = ( 0.75 + 0.25 * sin( uTime * 0.7 + aSize.z * 20.0 ) ) * smoothstep( 1.5, 7.0, vFog ); gl_Position = projectionMatrix * mv;
    }`, `uniform vec3 uC, uK; varying vec2 vP; varying float vA;
    void main() { float e = 1.0 - vP.x * vP.x; float streak = 0.75 + 0.25 * sin( vP.x * 9.0 + uTime * 0.4 ); gl_FragColor = vec4( uC, e * e * streak * smoothstep( 0.0, 0.22, vP.y ) * smoothstep( 1.0, 0.55, vP.y ) * vA * uK.z ); OUT; }`, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; m.name = 'rays'; return m;
}

/** Low mist: large soft pictures of fog that hang over the ground. */
export function makeMist(spots: readonly THREE.Vector3[], color: number, power: number, size: number, clock: Clock, noise: THREE.Texture): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(spots.length * 4); spots.forEach((s, k) => a.set([s.x, s.y, s.z, (k * 0.618) % 1], k * 4));
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = spots.length;
  const mat = shaded(clock, { uC: { value: linear(color) }, uNoise: { value: noise }, uK: { value: new THREE.Vector2(power, size) } }, `
    attribute vec4 aAt; uniform vec2 uK; varying vec2 vP; varying float vA; varying float vS;
    void main() { vec4 mv = viewMatrix * vec4( aAt.xyz + vec3( sin( uTime * 0.1 + aAt.w * 40.0 ) * 3.0, 0.0, 0.0 ), 1.0 ); mv.xy += position.xy * vec2( uK.y, uK.y * 0.42 ); vP = position.xy * vec2( 1.0, 2.0 ); vFog = -mv.z; vS = aAt.w; vA = smoothstep( 3.0, 12.0, vFog ); gl_Position = projectionMatrix * mv; }`, `
    uniform vec3 uC; uniform vec2 uK; uniform sampler2D uNoise; varying vec2 vP; varying float vA; varying float vS;
    void main() { float n = texture2D( uNoise, vP * vec2( 0.3, 0.14 ) + vec2( vS * 7.0 + uTime * 0.012, vS ) ).r; float k = smoothstep( 1.0, 0.1, length( vP ) ) * smoothstep( 0.3, 0.75, n ); gl_FragColor = vec4( uC, k * vA * uK.x ); OUT; }`);
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; m.name = 'mist'; return m;
}
