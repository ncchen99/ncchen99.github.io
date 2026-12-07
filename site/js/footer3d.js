/**
 * 暮色微光 Dusk Boat: the foot of the page as one small evening scene.
 *
 * The day the page began with (afternoon sun on the paper water, Page 1) has gone down. A folded paper boat floats
 * on still dark water with the three Paper Pals aboard, open and awake (the very cut-outs of Page 1, js/unfold.js):
 * 摺摺 at the bow and 牽牽 at the stern paddle together, 聆聆 in the middle sways and now and then waves to you,
 * under the little paper lantern hanging from a bamboo pole over the bow. The lantern's
 * light warms the paper and lies on the water as a broken, shimmering path toward you (an analytic reflection of a
 * glowing body through the moving water normals, plus a glitter of the flame on the wave facets); the boat itself
 * is mirrored in the water, faint and rippled. Every stroke of a paddle sends out a small ring; a tap on the boat
 * makes the pals hop and the flame breathe brighter, a tap on the water sends a ring of your own. The sky is the
 * site's own quiet ink-paper night, with only a muted warm-linen mist on the horizon, and the candle is warm cream
 * (#f5e2c6).
 *
 * The page tells the scene where the open space is (the .foot-stage element): the camera's lens is shifted so the
 * boat sits there on any window. Renders only while the foot is on screen; under reduced motion a single still
 * frame. Without WebGL the foot is a quiet CSS dusk gradient with every link as it is (css/site.css).
 */
import * as THREE from './vendor/three.module.min.js';
import { loadPalTextures, openPal, makeFibre } from './unfold.js';

const MAX_RINGS = 8;

function spring(s, target, omega, zeta, dt) {
  const n = Math.ceil(dt / (1 / 120));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (omega * omega * (target - s.x) - 2 * zeta * omega * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}
const sp = (x = 0) => ({ x, v: 0 });
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const sstep = (t) => t * t * (3 - 2 * t);
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A CSS colour as sRGB 0..1, read back from a 1-px canvas (so oklch tokens come out exactly as the page paints them). */
function cssRGB(css) {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d');
  g.fillStyle = css;
  g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return new THREE.Vector3(d[0] / 255, d[1] / 255, d[2] / 255);
}

// The dusk, shared by the sky and the water (everything here is in sRGB; the canvas passes it straight through).
const GLSL_SKY = /* glsl */ `
  uniform vec3 uNight;
  uniform vec3 uGlow;
  uniform vec3 uHaze;
  vec3 skyDir(vec3 r) {
    float e = r.y;
    // The last light sits low and behind the lantern (toward -z), a broad band, then the night closes over it.
    float ang = atan(r.x, -r.z);
    float glowW = exp(-ang * ang / 0.16) * step(0.0, -r.z);
    vec3 horizon = mix(uHaze, uGlow, glowW);
    vec3 c = mix(horizon, uNight, smoothstep(-0.01, 0.14 + 0.1 * glowW, e));
    // A thin brighter seam right on the horizon line.
    c += uGlow * 0.08 * glowW * exp(-abs(e) * 70.0);
    return c;
  }
`;

const LANTERN_VERT = /* glsl */ `
  attribute float pleat;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying float vPleat;
  void main() {
    vLocal = position;
    vPleat = pleat;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// Paper lit from inside: brightest where you look through the most light (the middle, low down near the candle),
// deeper and more saturated toward the silhouette; the folds alternate light and shade, and the bamboo ribs
// inside show through as soft dark lines.
const LANTERN_FRAG = /* glsl */ `
  uniform float uGlowAmt;
  uniform float uH;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying float vPleat;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 n = normalize(vN);
    float facing = abs(dot(n, v));
    float hy = vLocal.y / uH;
    float core = exp(-pow((hy - 0.38) / 0.42, 2.0));
    float through = pow(facing, 1.3);
    vec3 hot = vec3(0.96, 0.886, 0.776);   // #f5e2c6, the candle through the paper
    vec3 warm = vec3(0.93, 0.74, 0.54);
    vec3 deep = vec3(0.6, 0.4, 0.29);      // a muted terracotta at the silhouette
    vec3 c = mix(deep, warm, through);
    c = mix(c, hot, through * core * 0.75);
    // The folds: the faces that turn one way catch a little more of the light inside than the others.
    c *= 0.9 + 0.12 * vPleat;
    // The ribs inside the paper.
    float ribs = 1.0 - 0.28 * smoothstep(0.035, 0.0, abs(fract(hy * 4.0 + 0.5) - 0.5));
    // Handmade paper: fibres, thicker in places.
    float fib = 0.92 + 0.16 * noise(vLocal.xz * 40.0 + vLocal.y * 23.0) + 0.06 * noise(vec2(atan(vLocal.z, vLocal.x) * 9.0, hy * 30.0));
    c *= ribs * fib * uGlowAmt;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const WOOD_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// Dark lacquered wood / ink: lit warm by the lantern above it, a cool rim from the dusk.
const WOOD_FRAG = /* glsl */ `
  ${GLSL_SKY}
  uniform vec3 uLamp;
  uniform float uGlowAmt;
  uniform vec3 uBase;
  varying vec3 vN;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 L = uLamp - vWorld;
    float d = length(L);
    L /= d;
    float lamp = max(dot(n, L), 0.0) * 0.9 / (1.0 + d * d * 8.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 c = uBase * (0.55 + 0.25 * n.y);
    c += vec3(0.95, 0.8, 0.62) * lamp * uGlowAmt;
    c += skyDir(reflect(-v, n)) * rim * 0.35;
    gl_FragColor = vec4(c, 1.0);
  }
`;

// Folded paper at night: a dim warm ambient from the sky, the lantern's light on the faces turned to it and through
// the thin paper on the faces turned away, a cool rim from the dusk, and handmade fibres. The same material draws
// the boat's reflection (uMirror): only what lies under the water line, rippled, faint and fading with depth.
const PAPER_VERT = /* glsl */ `
  uniform float uMirror;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    if (uMirror > 0.5) {
      float dep = max(-w.y, 0.0);
      w.x += sin(w.z * 17.0 + w.x * 5.0 + uTime * 1.7) * 0.06 * dep;
      w.z += cos(w.x * 13.0 - uTime * 1.3) * 0.03 * dep;
    }
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const PAPER_FRAG = /* glsl */ `
  ${GLSL_SKY}
  uniform vec3 uLamp;
  uniform float uGlowAmt;
  uniform vec3 uBase;
  uniform float uInk;
  uniform float uThin;
  uniform float uMirror;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec3 vLocal;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    if (uMirror < 0.5 && vWorld.y < -0.003) discard;
    if (uMirror > 0.5 && vWorld.y > 0.0) discard;
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 n = normalize(vN);
    if (dot(n, v) < 0.0) n = -n;
    vec3 L = uLamp - vWorld;
    float d = length(L);
    L /= d;
    float fall = 1.0 / (1.0 + d * d * 2.6);
    float ndl = dot(n, L);
    vec3 lampC = vec3(0.96, 0.84, 0.68) * uGlowAmt;
    vec3 amb = mix(vec3(0.26, 0.23, 0.215), vec3(0.4, 0.37, 0.35), n.y * 0.5 + 0.5);
    vec3 c = uBase * amb;
    // A soft fill from the open sky in front, so the paper's folds read even away from the lantern.
    c += uBase * vec3(0.16, 0.15, 0.15) * max(dot(n, normalize(vec3(0.25, 0.55, 1.0))), 0.0);
    c += uBase * lampC * max(ndl, 0.0) * 1.35 * fall;
    c += uBase * lampC * max(-ndl, 0.0) * uThin * fall;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    c += skyDir(reflect(-v, n)) * rim * 0.3;
    // Ink (the eyes): a wet little catchlight of the lantern.
    c += lampC * pow(max(dot(reflect(-L, n), v), 0.0), 36.0) * 0.9 * fall * uInk;
    float fib = 0.93 + 0.1 * noise(vLocal.xy * 70.0 + vLocal.z * 41.0) + 0.04 * noise(vLocal.zy * 23.0);
    c *= mix(fib, 1.0, uInk);
    if (uMirror > 0.5) {
      float a = 0.34 * exp(vWorld.y * 6.0) * (0.65 + 0.35 * noise(vWorld.xz * vec2(7.0, 26.0) + uTime * vec2(0.4, -0.6)));
      gl_FragColor = vec4(c * 0.6, a);
      return;
    }
    // Paper that touches the water darkens a little where it is wet.
    c *= mix(0.72, 1.0, smoothstep(0.0, 0.03, vWorld.y));
    gl_FragColor = vec4(c, 1.0);
  }
`;

/**
 * The boat: a classic folded paper boat's hull, long and narrow, its ends drawn up into crisp points, its sides
 * a few flat folded panels (flat normals, so every fold shows), and the cuff of paper folded down along the top.
 */
function hullGeometry() {
  const S = 8;
  const LH = 0.62;
  const WM = 0.2;
  const GM = 0.13;
  const TIP = 0.17;
  const st = [];
  for (let i = 0; i <= S; i++) {
    const u = -1 + (2 * i) / S;
    const a = Math.abs(u);
    const W = WM * Math.pow(Math.max(0, 1 - Math.pow(a, 2.2)), 0.75);
    const G = GM + TIP * a * a * a;
    const B = W * 0.42;
    const Y0 = -0.035 + 0.1 * Math.pow(a, 2.5);
    const c = 0.03 * (W / WM);
    const x = u * LH;
    st.push([
      [x, G - 0.055, -(W + c)],
      [x, G, -W],
      [x, Y0, -B],
      [x, Y0, B],
      [x, G, W],
      [x, G - 0.055, W + c],
    ]);
  }
  const pos = [];
  for (let i = 0; i < S; i++) {
    for (let k = 0; k < 5; k++) {
      const a = st[i][k];
      const b = st[i + 1][k];
      const c = st[i + 1][k + 1];
      const d = st[i][k + 1];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function lanternGeometry(R0, H, N, M) {
  // A barrel of paper pleated into N folds (a zig-zag round it), M rings high.
  const pos = [];
  const pleatA = [];
  const ring = (j) => {
    const y = (j / M) * H;
    const t = j / M;
    const r = R0 * (0.78 + 0.22 * Math.sin(Math.PI * t));
    return { y, r };
  };
  const pt = (i, j) => {
    const { y, r } = ring(j);
    const a = (i / (2 * N)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.93;
    return [Math.cos(a) * rr, y, Math.sin(a) * rr];
  };
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < 2 * N; i++) {
      const a = pt(i, j);
      const b = pt(i + 1, j);
      const c = pt(i + 1, j + 1);
      const d = pt(i, j + 1);
      const pl = i % 2 === 0 ? 1 : -1;
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let k = 0; k < 6; k++) pleatA.push(pl);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('pleat', new THREE.Float32BufferAttribute(pleatA, 1));
  g.computeVertexNormals(); // flat: every facet is its own fold
  return { geo: g, rTop: ring(M).r, rBot: ring(0).r };
}

function glowSprite(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(250,232,205,1)');
  grad.addColorStop(0.25, 'rgba(236,200,160,0.4)');
  grad.addColorStop(0.6, 'rgba(200,150,115,0.1)');
  grad.addColorStop(1, 'rgba(180,130,100,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function startFooterScene(foot, host, { still = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose();
    return null;
  }
  host.append(canvas);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const maxDpr = Math.min(devicePixelRatio || 1, coarse ? 2 : 1.75);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const night = cssRGB(getComputedStyle(foot).backgroundColor);
  renderer.setClearColor(new THREE.Color(night.x, night.y, night.z), 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);

  const LAMP = new THREE.Vector3(0, 0.34, 0);
  const skyU = {
    uNight: { value: night },
    uGlow: { value: new THREE.Vector3(0.4, 0.31, 0.25) },
    uHaze: { value: new THREE.Vector3(0.21, 0.17, 0.145) },
  };
  const shared = { uTime: { value: 0 }, uGlowAmt: { value: 1 }, uLamp: { value: LAMP } };

  // ── the sky: a screen-filling triangle, shaded by each pixel's view direction, pinned to the night at the top ──
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { ...skyU, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uHorizonY: { value: 0.5 } },
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_SKY}
      uniform mat4 uProjInv;
      uniform mat4 uCamWorld;
      uniform float uHorizonY;
      varying vec2 vNdc;
      void main() {
        vec4 p = uProjInv * vec4(vNdc, 1.0, 1.0);
        vec3 r = normalize((uCamWorld * vec4(p.xyz / p.w, 0.0)).xyz);
        vec3 c = skyDir(r);
        // The very top is the foot's own colour, exactly: the wavy paper edge above runs straight into it.
        // (measured from the horizon up, so it never darkens the glow when the horizon sits high, as on a phone)
        float up = (vNdc.y * 0.5 + 0.5 - uHorizonY) / max(1.0 - uHorizonY, 0.05);
        c = mix(c, uNight, smoothstep(0.35, 0.97, up));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const skyGeo = new THREE.BufferGeometry();
  skyGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  // ── the water ──
  const waterU = {
    ...skyU,
    ...shared,
    uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4(0, 0, -99, 0)) },
    uDeep: { value: new THREE.Vector3(night.x * 0.72, night.y * 0.7, night.z * 0.7) },
    uResY: { value: 1 },
    uKeepBottom: { value: 0.3 },
    uQuietY: { value: 0.2 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_SKY}
      uniform float uTime;
      uniform float uGlowAmt;
      uniform vec3 uLamp;
      uniform vec4 uRings[${MAX_RINGS}];
      uniform vec3 uDeep;
      uniform float uResY;
      uniform float uKeepBottom;
      uniform float uQuietY;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      // Still water: long slow swells, a fine shiver over them, and the rings.
      float height(vec2 p, float t) {
        float h = 0.010 * sin(dot(p, vec2(0.8, 0.6)) * 2.6 + t * 0.7);
        h += 0.007 * sin(dot(p, vec2(-0.5, 0.86)) * 3.9 + t * 0.95);
        h += 0.0045 * sin(dot(p, vec2(0.96, -0.28)) * 7.1 + t * 1.35);
        h += 0.0045 * (noise(p * vec2(3.0, 7.5) + vec2(t * 0.22, -t * 0.12)) - 0.5);
        h += 0.0026 * (noise(p * vec2(9.0, 20.0) - vec2(t * 0.35, t * 0.2)) - 0.5);
        for (int i = 0; i < ${MAX_RINGS}; i++) {
          vec4 r = uRings[i];
          float age = t - r.z;
          if (r.w <= 0.0 || age < 0.0 || age > 7.0) continue;
          float d = length(p - r.xy);
          float u = d - age * 0.55;
          if (abs(u) > 0.6) continue;
          h += r.w * exp(-u * u / 0.05) * cos(u * 13.0) * exp(-age * 0.5) / (1.0 + d * 0.6) * smoothstep(0.0, 0.2, age);
        }
        return h;
      }
      void main() {
        vec2 p = vWorld.xz;
        float t = uTime;
        vec3 v = cameraPosition - vWorld;
        float dist = length(v);
        v /= dist;
        float e = 0.02;
        float h0 = height(p, t);
        float k = mix(1.0, 0.25, smoothstep(5.0, 40.0, dist));
        vec3 n = normalize(vec3(-(height(p + vec2(e, 0.0), t) - h0) / e * k, 1.0, -(height(p + vec2(0.0, e), t) - h0) / e * k));
        float nv = max(dot(n, v), 0.0);
        float fres = 0.02 + 0.6 * pow(1.0 - nv, 5.0);
        vec3 r = reflect(-v, n);
        vec3 c = mix(uDeep, skyDir(r), fres);

        // The boat lantern's light on the water: a warm pool around it…
        vec3 Lv = uLamp - vWorld;
        float ld = length(Lv);
        vec3 L = Lv / ld;
        vec3 amber = vec3(0.96, 0.82, 0.64);
        c += amber * 0.1 * uGlowAmt / (1.0 + ld * ld * 3.0);
        // …its reflection, broken by the waves: where the reflected ray passes close to the glowing paper…
        vec3 toL = uLamp - vWorld;
        float along = dot(toL, r);
        if (along > 0.0) {
          vec3 q = toL - r * along;
          q.y *= 0.78;
          float miss = length(q);
          float body = smoothstep(0.17, 0.045, miss);
          float halo = exp(-miss * miss / 0.1);
          c += vec3(0.96, 0.86, 0.72) * (body * 0.7 + halo * 0.12) * uGlowAmt * (0.35 + 0.65 * fres * 4.0);
        }
        // …and the glitter of the flame on the wave facets, a path stretching toward you.
        vec3 H = normalize(L + v);
        float nh = max(dot(n, H), 0.0);
        float glit = pow(nh, 420.0) * 2.2 + pow(nh, 60.0) * 0.1;
        float sparkle = 0.55 + 0.9 * smoothstep(0.55, 0.9, noise(p * vec2(14.0, 38.0) + t * vec2(0.6, -0.4)));
        c += amber * glit * sparkle * uGlowAmt / (1.0 + ld * 0.12);

        // Toward the horizon the water and the sky become one haze.
        float fog = 1.0 - exp(-pow(dist / 38.0, 1.6));
        c = mix(c, skyDir(normalize(vec3(-v.x, 0.0005, -v.z))), fog);
        // The words sit on the water near the bottom: there the glitter stays quiet, so they read.
        float yS = gl_FragCoord.y / uResY;
        c = mix(uDeep + (c - uDeep) * uKeepBottom, c, smoothstep(uQuietY - 0.1, uQuietY + 0.06, yS));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 240, 1, 1), waterMat);
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  // ── the boat, its crew and its lantern (built twice: once for real, once for its reflection) ──
  const BOAT_YAW = -0.42;
  let boatScale = 1.4;
  const LH = 0.12;
  const hullGeo = hullGeometry();
  const shaftGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.62, 6);
  const bladeGeo = new THREE.SphereGeometry(1, 10, 8);
  const poleGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.44, 0.1, 0),
      new THREE.Vector3(0.5, 0.36, 0),
      new THREE.Vector3(0.57, 0.55, 0),
      new THREE.Vector3(0.68, 0.62, 0),
      new THREE.Vector3(0.79, 0.6, 0),
    ]),
    24,
    0.0075,
    6,
  );
  const POLE_TIP = new THREE.Vector3(0.79, 0.6, 0);
  const threadGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 4);
  const { geo: paperGeo, rTop, rBot } = lanternGeometry(0.068, LH, 8, 6);
  const rimTopGeo = new THREE.CylinderGeometry(rTop * 1.05, rTop * 1.05, 0.012, 20);
  const rimBotGeo = new THREE.CylinderGeometry(rBot * 1.06, rBot * 1.06, 0.014, 20);

  // The crew: Page 1's Paper Pals, open and standing in the boat (their legs hidden by its sides).
  // Tuck sits on a slightly raised bow thwart closer to the near gunwale so his shorter right arm clears the rim cleanly.
  const CREW = [
    { slug: 'tuck', x: 0.28, yExtra: 0.055, zSeat: 0.045, yawMul: 0.35, paddles: true, hand: 'armR', seed: 11 }, // 摺摺 Tuck, bow
    { slug: 'card', x: -0.03, yExtra: 0, zSeat: 0, yawMul: 1, paddles: false, hand: null, seed: 29 }, // 聆聆 Nod, passenger
    { slug: 'tag', x: -0.35, yExtra: 0.02, zSeat: 0.025, yawMul: 0.85, paddles: true, hand: 'armL', seed: 47 }, // 牽牽 Twine, stern
  ];
  const PAL_SCALE = 0.23;
  // They stand a little above the water line inside the hull, so its sides hide their legs.
  const floorAt = (x) => 0.05 + 0.1 * Math.pow(Math.abs(x / 0.62), 2.5);
  const geometries = [hullGeo, shaftGeo, bladeGeo, poleGeo, threadGeo, paperGeo, rimTopGeo, rimBotGeo];

  const mats = new Map();
  function paperMat(rgb, { ink = 0, thin = 0.3 } = {}, mirror = false) {
    const key = `${rgb.join()}|${ink}|${thin}|${mirror}`;
    if (!mats.has(key)) {
      mats.set(
        key,
        new THREE.ShaderMaterial({
          uniforms: {
            ...skyU,
            ...shared,
            uBase: { value: new THREE.Vector3(...rgb) },
            uInk: { value: ink },
            uThin: { value: thin },
            uMirror: { value: mirror ? 1 : 0 },
          },
          vertexShader: PAPER_VERT,
          fragmentShader: PAPER_FRAG,
          side: THREE.DoubleSide,
          transparent: mirror,
        }),
      );
    }
    return mats.get(key);
  }
  const lanternMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uH: { value: LH } },
    vertexShader: LANTERN_VERT,
    fragmentShader: LANTERN_FRAG,
    side: THREE.DoubleSide,
  });
  const inkMat = new THREE.ShaderMaterial({
    uniforms: { ...skyU, ...shared, uBase: { value: new THREE.Vector3(0.12, 0.08, 0.06) } },
    vertexShader: WOOD_VERT,
    fragmentShader: WOOD_FRAG,
  });

  const HULL = [0.93, 0.88, 0.8];
  const KRAFT = [0.8, 0.68, 0.53];
  const BAMBOO = [0.34, 0.25, 0.16];

  function buildBoat(mirror) {
    const m = (rgb, o) => paperMat(rgb, o, mirror);
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(new THREE.Mesh(hullGeo, m(HULL, { thin: 0.5 })));
    const crew = CREW.map((c) => {
      // Each stands turned toward you, as the cut-outs do on Page 1; the pal itself is added once its parts load.
      const seat = new THREE.Group();
      seat.position.set(c.x, floorAt(c.x) + c.yExtra, c.zSeat);
      seat.rotation.y = -BOAT_YAW * c.yawMul;
      root.add(seat);
      let paddle = null;
      if (c.paddles) {
        // The paddle's origin (0,0,0) is welded to the paddler's mitten; shaft runs from +0.05 (grip top) to -0.51.
        paddle = new THREE.Group();
        const shaft = new THREE.Mesh(shaftGeo, m(KRAFT, { thin: 0 }));
        shaft.position.y = -0.26;
        const blade = new THREE.Mesh(bladeGeo, m(KRAFT, { thin: 0.2 }));
        blade.scale.set(0.01, 0.074, 0.036);
        blade.position.y = -0.53;
        const tip = new THREE.Object3D();
        tip.position.y = -0.58;
        paddle.add(shaft, blade, tip);
        paddle.userData.tip = tip;
        root.add(paddle);
      }
      return { ...c, seat, paddle, pal: null, grip: null, blinkAt: 1 + Math.random() * 3, blinkTill: 0 };
    });
    // The lantern, hung from a bamboo pole over the bow; it sways from the pole's tip.
    root.add(new THREE.Mesh(poleGeo, m(BAMBOO, { thin: 0 })));
    const hang = new THREE.Group();
    hang.position.copy(POLE_TIP);
    root.add(hang);
    const lamp = new THREE.Object3D();
    lamp.position.y = -0.05 - LH * 0.55;
    hang.add(lamp);
    if (!mirror) {
      const thread = new THREE.Mesh(threadGeo, inkMat);
      thread.position.y = -0.025;
      const paper = new THREE.Mesh(paperGeo, lanternMat);
      paper.position.y = -0.05 - LH;
      const rimT = new THREE.Mesh(rimTopGeo, inkMat);
      rimT.position.y = -0.05;
      const rimB = new THREE.Mesh(rimBotGeo, inkMat);
      rimB.position.y = -0.05 - LH;
      hang.add(thread, paper, rimT, rimB);
    }
    if (mirror) root.traverse((o) => (o.renderOrder = -4));
    return { root, crew, hang, lamp };
  }
  const boat = buildBoat(false);
  const ghost = buildBoat(true);
  const mirrorWrap = new THREE.Group();
  mirrorWrap.scale.y = -1;
  mirrorWrap.add(ghost.root);
  scene.add(boat.root, mirrorWrap);

  // The pals' light here: the lantern as their sun (its direction set each frame), a dim warm night around them.
  const palLight = {
    uTime: shared.uTime,
    uSun: { value: new THREE.Vector3(0.5, 0.6, 0.6).normalize() },
    uSunCol: { value: new THREE.Vector3(0.78, 0.62, 0.46) },
    uSky: { value: new THREE.Vector3(0.3, 0.29, 0.3) },
    uBounce: { value: new THREE.Vector3(0.24, 0.2, 0.17) },
    uCreamS: { value: new THREE.Color(night.x, night.y, night.z) },
    uFog: { value: 0 },
    uFogFrom: { value: 0 },
    uFogKeep: { value: 0 },
    uFibre: { value: makeFibre(256) },
  };
  let palTex = null;
  let gone = false;
  loadPalTextures(CREW.map((c) => c.slug))
    .then((tex) => {
      if (gone) return;
      palTex = tex;
      for (const c of boat.crew) {
        c.pal = openPal(c.slug, tex, palLight, { seg: coarse ? 22 : 30, seed: c.seed });
        c.pal.root.scale.setScalar(PAL_SCALE);
        c.seat.add(c.pal.root);
        if (c.hand) {
          const arm = c.pal[c.hand];
          const grip = new THREE.Object3D();
          // Exact center of the white mitten at the far end of the arm cutout (1.92x the pivot-to-card-center vector).
          grip.position.copy(arm.m.position).multiplyScalar(1.92);
          grip.position.z = 0.008;
          arm.g.add(grip);
          c.grip = grip;
        }
      }
      wake();
    })
    .catch(() => {});
  water.renderOrder = -5;
  // The water draws no depth: what lies under it is cut away by the paper itself (and the reflection drawn there).
  waterMat.depthWrite = false;

  const sprite = glowSprite(128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
  halo.scale.setScalar(0.8);
  const haloWide = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.12 }));
  haloWide.scale.setScalar(3.2);
  scene.add(halo, haloWide);

  const ease = (t) => t * t * (3 - 2 * t);
  /** A paddle's stroke at phase p (0–1): a long pull back through the water, then lifted out and swung forward. */
  function strokeAt(p) {
    if (p < 0.45) return [0.55 - 1.05 * ease(p / 0.45), 0.04];
    const s = (p - 0.45) / 0.55;
    return [-0.5 + 1.05 * ease(s), Math.sin(Math.PI * s) * 0.8 + 0.04];
  }
  const tipW = new THREE.Vector3();
  const DOWN_AXIS = new THREE.Vector3(0, -1, 0);
  const handPos = new THREE.Vector3();
  const bladePos = new THREE.Vector3();
  const oarDir = new THREE.Vector3();
  const rootInv = new THREE.Matrix4();
  let lastPhase = 0;
  function poseBoat(rig, t, bob, roll, pitch, yaw, phase, live, sourceRig = null) {
    // Centred on the span from the stern to the lantern, not on the hull alone.
    rig.root.position.set(-0.08 * boatScale, bob - 0.01, 0);
    rig.root.scale.setScalar(boatScale);
    rig.root.rotation.set(roll, BOAT_YAW + yaw, pitch);
    const [sweep, lift] = strokeAt(phase);
    for (let i = 0; i < rig.crew.length; i++) {
      const c = rig.crew[i];
      const cj = crewJump[i];
      const jump = cj.y;
      const sq = cj.squash.x;
      c.seat.position.set(c.x, floorAt(c.x) + c.yExtra + jump, c.zSeat);
      c.seat.scale.set(1 / Math.sqrt(Math.max(0.5, sq)), sq, 1 / Math.sqrt(Math.max(0.5, sq)));
      if (c.paddle) {
        // Leaning subtly into the stroke.
        c.seat.rotation.set(0, -BOAT_YAW * c.yawMul, live ? -sweep * 0.08 : 0);
      } else {
        c.seat.rotation.set(0, -BOAT_YAW + (live ? Math.sin(t * 0.5) * 0.12 : 0), live ? Math.sin(t * 0.8) * 0.04 : 0);
      }
      const pal = c.pal;
      if (pal) {
        if (c.paddles) {
          // Swing the gripping arm so the mitten stays naturally raised above the gunwale while sweeping forward/back.
          if (c.hand === 'armR') {
            pal.armR.g.rotation.z = 0.96 + sweep * 0.34 - lift * 0.16;
            pal.armL.g.rotation.z = -0.06 - sweep * 0.12;
          } else {
            pal.armL.g.rotation.z = -0.78 + sweep * 0.36 + lift * 0.16;
            pal.armR.g.rotation.z = 0.06 - sweep * 0.12;
          }
        } else {
          // 聆聆 waves to you now and then (and waves happily when jumping).
          const w = live ? Math.max(jump * 3.5, Math.max(0, Math.sin(t * 0.55) * 3 - 2)) : 0;
          pal.armL.g.rotation.z = -Math.min(1, w) * (1.7 + Math.sin(t * 9) * 0.3) - Math.sin(t * 1.3) * 0.05;
          pal.armR.g.rotation.z = Math.sin(t * 1.3) * 0.05;
        }
        if (live && t > c.blinkAt) {
          c.blinkAt = t + 2.4 + Math.random() * 3.6;
          c.blinkTill = t + 0.13;
        }
        const shut = live && t < c.blinkTill;
        pal.eyeL.mat.uniforms.uShow.value = pal.eyeR.mat.uniforms.uShow.value = shut ? 0 : 1;
        pal.shutL.mat.uniforms.uShow.value = pal.shutR.mat.uniforms.uShow.value = shut ? 1 : 0;
      }
    }
    rig.root.updateMatrixWorld(true);
    rootInv.copy(rig.root.matrixWorld).invert();
    // Lock each paddle's handle directly into the paddler's gripping hand, aiming its blade cleanly into the water.
    for (let i = 0; i < rig.crew.length; i++) {
      const c = rig.crew[i];
      if (!c.paddle) continue;
      if (sourceRig) {
        const src = sourceRig.crew[i].paddle;
        c.paddle.position.copy(src.position);
        c.paddle.quaternion.copy(src.quaternion);
        continue;
      }
      const cj = crewJump[i];
      if (c.grip) {
        // NEVER overwrite handPos: paddle origin stays 100% locked inside the character's mitten!
        c.grip.getWorldPosition(handPos).applyMatrix4(rootInv);
      } else {
        handPos.set(c.x + (c.hand === 'armR' ? 0.08 : -0.08), floorAt(c.x) + c.yExtra + 0.16 + cj.y, c.zSeat + 0.03);
      }
      // Aim from the exact mitten position to the water target (submerged y = -0.065 on pull, lifted +0.04 on recovery)
      // at a distance (~0.47) matching the blade center, clearing the near gunwale cleanly on every frame.
      const bladeX = handPos.x + (c.hand === 'armR' ? 0.03 : -0.03) + sweep * 0.2;
      const bladeY = -0.115 + lift * 0.155 + cj.y * 0.65;
      const bladeZ = 0.42;
      bladePos.set(bladeX, bladeY, bladeZ);
      // Safety check: if the straight shaft at the gunwale z=rimW would ever touch the rim, nudge bladeZ slightly closer
      // (never moving handPos!) so the shaft clears the gunwale while still plunging into the water.
      const uRim = Math.min(0.92, Math.abs(handPos.x / 0.62));
      const rimW = 0.2 * Math.pow(Math.max(0, 1 - Math.pow(uRim, 2.2)), 0.75) + 0.014;
      const rimG = 0.13 + 0.17 * uRim * uRim * uRim + 0.012;
      if (bladePos.z > rimW && handPos.z < rimW && handPos.y > rimG) {
        const tRim = (rimW - handPos.z) / (bladePos.z - handPos.z);
        const yAtRim = handPos.y + tRim * (bladePos.y - handPos.y);
        if (yAtRim < rimG) {
          const maxSlope = (rimG - handPos.y) / (rimW - handPos.z); // negative
          bladePos.z = handPos.z + (bladePos.y - handPos.y) / maxSlope;
        }
      }
      oarDir.copy(bladePos).sub(handPos).normalize();
      c.paddle.position.copy(handPos);
      c.paddle.quaternion.setFromUnitVectors(DOWN_AXIS, oarDir);
    }
    rig.hang.rotation.set(-roll * 0.8 + (live ? Math.sin(t * 1.1) * 0.05 : 0), 0, -pitch * 0.8 + (live ? Math.sin(t * 0.9 + 1) * 0.07 : 0));
  }

  // ── embers / fireflies at many depths, a few drifting close past the lens ──
  const EMBERS = coarse ? 34 : 64;
  const emberGeo = new THREE.BufferGeometry();
  {
    const rand = mulberry(31);
    const pos = new Float32Array(EMBERS * 3);
    const seed = new Float32Array(EMBERS);
    for (let i = 0; i < EMBERS; i++) {
      const z = -11 + rand() * 15;
      pos.set([(rand() - 0.5) * (6 + (4 - z) * 0.9), 0.15 + rand() * (1.4 + (4 - z) * 0.18), z], i * 3);
      seed[i] = rand();
    }
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    emberGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  }
  const emberU = { uTime: shared.uTime, uPx: { value: 1 } };
  const embers = new THREE.Points(
    emberGeo,
    new THREE.ShaderMaterial({
      uniforms: emberU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime;
        uniform float uPx;
        varying float vA;
        varying float vNear;
        void main() {
          vec3 p = position;
          float t = uTime;
          p.x += sin(t * (0.12 + seed * 0.1) + seed * 30.0) * 0.5;
          p.y += mod(t * (0.03 + seed * 0.035) + seed * 3.0, 3.0) - 1.0;
          p.z += cos(t * (0.1 + seed * 0.08) + seed * 12.0) * 0.3;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float dz = -mv.z;
          vNear = smoothstep(4.5, 1.5, dz);
          gl_PointSize = uPx * (3.0 + seed * 3.5 + vNear * 26.0) * (7.0 / max(dz, 0.6));
          float blink = smoothstep(0.15, 0.9, sin(t * (0.5 + seed * 0.9) + seed * 50.0) * 0.5 + 0.5);
          vA = blink * smoothstep(-0.05, 0.25, p.y) * smoothstep(0.6, 1.6, dz);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        varying float vNear;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = exp(-d * d * mix(9.0, 3.0, vNear));
          gl_FragColor = vec4(vec3(0.98, 0.86, 0.68) * core * vA * mix(1.2, 0.24, vNear), 1.0);
        }
      `,
    }),
  );
  embers.frustumCulled = false;
  scene.add(embers);

  // ── state ──
  let now = 0;
  let w = 1;
  let h = 1;
  let stage = { top: 0.3, bottom: 0.7 };
  let progress = 1;
  const glide = sp(1);
  const boost = sp(0);
  const rock = sp(0);
  const heave = sp(0);
  const pitchImp = sp(0);
  const crewJump = CREW.map(() => ({ y: 0, vy: 0, squash: sp(1) }));
  const G_JUMP = 9.5;
  const ptr = { x: sp(0), y: sp(0), tx: 0, ty: 0 };
  const rings = [];
  let visible = false;
  let raf = 0;
  let last = 0;
  let frames = [];

  function addRing(x, z, amp) {
    rings.push({ x, z, t0: now, amp });
    if (rings.length > MAX_RINGS) rings.shift();
  }

  /** The shot: the lens is shifted so the boat stands in the stage's open space, sized to it. */
  const vFrame = { H: 1, cy: 0.5 };
  function layout() {
    const sTop = stage.top * h;
    const sBot = stage.bottom * h;
    const sh = Math.max(120, sBot - sTop);
    vFrame.H = sh * 1.85;
    waterU.uQuietY.value = Math.max(0.12, 1 - stage.bottom + 0.02);
    // The boat sits a little below the middle of the open space, with quiet sky above it.
    vFrame.cy = sTop + sh * 0.62;
    // The boat, its paddles and its lantern span about 1.55 of its own units across; on a narrow window it is
    // drawn smaller so the lantern never leaves the frame.
    const across = (w * 2 * 6.6 * Math.tan((camera.fov * Math.PI) / 360)) / vFrame.H;
    boatScale = Math.min(1.4, (across * 0.8) / 1.55);
    camera.aspect = w / vFrame.H;
    camera.setViewOffset(w, vFrame.H, 0, vFrame.H / 2 - vFrame.cy, w, h);
    camera.updateProjectionMatrix();
  }

  const hz = new THREE.Vector3();
  function placeCamera() {
    const g = clamp01(glide.x);
    const e = 1 - Math.pow(1 - g, 3);
    // As the foot comes up: from a little higher and further, looking down, to just over the water.
    const px = ptr.x.x * (coarse ? 0 : 0.42);
    const py = ptr.y.x * (coarse ? 0 : 0.14);
    camera.position.set(px, 0.95 + (1 - e) * 1.1 - py, 6.4 + (1 - e) * 1.4);
    camera.lookAt(px * 0.25, 0.42 - (1 - e) * 0.2, 0);
    camera.updateMatrixWorld();
    skyMat.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
    hz.set(camera.position.x, 0, camera.position.z - 150).project(camera);
    skyMat.uniforms.uHorizonY.value = hz.y * 0.5 + 0.5;
    skyMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
  }

  function step(dt) {
    now += dt;
    shared.uTime.value = now;
    spring(glide, still ? 1 : progress, 4.5, 1, dt);
    spring(ptr.x, ptr.tx, 3.2, 0.95, dt);
    spring(ptr.y, ptr.ty, 3.2, 0.95, dt);
    spring(boost, 0, 1.6, 0.6, dt);
    spring(rock, 0, 3.6, 0.24, dt);
    spring(heave, 0, 5.2, 0.32, dt);
    spring(pitchImp, 0, 4.4, 0.24, dt);
    // The flame: a slow breath and a little flicker; a tap makes it breathe brighter.
    const flick = still ? 0 : Math.sin(now * 7.3) * 0.02 + Math.sin(now * 11.7 + 1.3) * 0.015 + Math.sin(now * 1.1) * 0.035;
    shared.uGlowAmt.value = 1 + flick + Math.max(0, boost.x) * 0.45;
    // Individual pal jumps with Newton's-3rd-law landing impulses on the boat (bow dips when front pal lands, etc.).
    for (let i = 0; i < crewJump.length; i++) {
      const cj = crewJump[i];
      if (cj.y > 0 || cj.vy > 0) {
        cj.vy -= G_JUMP * dt;
        cj.y += cj.vy * dt;
        if (cj.y <= 0) {
          const impact = Math.min(-cj.vy, 3);
          cj.y = 0;
          cj.vy = 0;
          cj.squash.v -= impact * 1.6;
          // Landing pushes that end of the boat down first, then lets it rock back and settle.
          pitchImp.v -= CREW[i].x * impact * 1.65;
          heave.v -= impact * 0.16;
          rock.v += (i === 1 ? -0.1 : 0.12) * impact;
          boat.crew[i].seat.getWorldPosition(tipW);
          addRing(tipW.x, tipW.z, 0.015);
        }
      }
      spring(cj.squash, 1, 15, 0.35, dt);
    }
    // Afloat: the boat rides the swell and rocks a touch, and the crew paddle together.
    const live = !still;
    const bob = (live ? Math.sin(now * 0.9) * 0.012 + Math.sin(now * 1.37 + 2) * 0.006 : 0) + heave.x * 0.22;
    const roll = (live ? Math.sin(now * 0.7) * 0.025 : 0) + rock.x * 0.45;
    const pitch = (live ? Math.sin(now * 0.83 + 1) * 0.018 : 0) + pitchImp.x * 0.48;
    const yaw = live ? Math.sin(now * 0.21) * 0.05 : 0;
    const phase = live ? (now / 2.5) % 1 : 0.22;
    poseBoat(boat, now, bob, roll, pitch, yaw, phase, live);
    poseBoat(ghost, now, bob, roll, pitch, yaw, phase, live, boat);
    boat.root.updateMatrixWorld(true);
    boat.lamp.getWorldPosition(LAMP);
    palLight.uSun.value.set(LAMP.x, LAMP.y + 0.3, LAMP.z + 1.2).normalize();
    halo.position.copy(LAMP);
    haloWide.position.copy(LAMP);
    halo.material.opacity = 0.42 * shared.uGlowAmt.value;
    haloWide.material.opacity = 0.08 * shared.uGlowAmt.value;
    // Each paddle that bites into the water sends out a small ring.
    if (live && phase < lastPhase) {
      for (const c of boat.crew) {
        if (!c.paddle) continue;
        c.paddle.userData.tip.getWorldPosition(tipW);
        addRing(tipW.x, tipW.z, 0.006);
      }
    }
    lastPhase = phase;
    const R = waterU.uRings.value;
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = rings[i];
      if (r) R[i].set(r.x, r.z, r.t0, r.amp);
      else R[i].set(0, 0, -99, 0);
    }
    placeCamera();
  }

  function render() {
    renderer.render(scene, camera);
  }
  function frame(ts) {
    raf = 0;
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    step(dt);
    render();
    adapt(dt);
    schedule();
  }
  function adapt(dt) {
    frames.push(dt);
    if (frames.length < 40) return;
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    frames = [];
    let next = dpr;
    if (avg > 1 / 45) next = Math.max(0.75, dpr - 0.25);
    else if (avg < 1 / 58 && dpr < maxDpr) next = Math.min(maxDpr, dpr + 0.125);
    if (next !== dpr) {
      dpr = next;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      waterU.uResY.value = h * dpr;
      emberU.uPx.value = dpr;
    }
  }
  function schedule() {
    if (!raf && visible && !still && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() {
    last = 0;
    if (still) {
      step(0);
      render();
    } else schedule();
  }

  function resize() {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    waterU.uResY.value = h * dpr;
    emberU.uPx.value = dpr;
    layout();
    step(0);
    render();
  }

  // ── input: the pointer leans the camera; a tap on the boat makes the crew hop, on the water sends a ring ──
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const boatSphere = new THREE.Sphere(new THREE.Vector3(), 0.85);
  if (matchMedia('(hover: hover)').matches) {
    addEventListener(
      'pointermove',
      (e) => {
        if (!visible) return;
        ptr.tx = (e.clientX / innerWidth) * 2 - 1;
        ptr.ty = (e.clientY / innerHeight) * 2 - 1;
        schedule();
      },
      { passive: true },
    );
  }
  let down = null;
  foot.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  const palSphere = new THREE.Sphere(new THREE.Vector3(), 0.17);
  const palHit = new THREE.Vector3();
  foot.addEventListener('pointerup', (e) => {
    if (!down || still) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 10 || !quick || e.target.closest('a, button')) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // First test each individual Paper Pal: clicking one makes ONLY that pal jump, pushing its end of the boat down first.
    let hitIdx = -1;
    let bestD = Infinity;
    for (let i = 0; i < boat.crew.length; i++) {
      const c = boat.crew[i];
      c.seat.getWorldPosition(palSphere.center);
      palSphere.center.y += 0.16 * boatScale;
      palSphere.radius = 0.17 * boatScale;
      if (ray.ray.intersectSphere(palSphere, palHit)) {
        const d = palHit.distanceTo(camera.position);
        if (d < bestD) {
          bestD = d;
          hitIdx = i;
        }
      }
    }
    if (hitIdx >= 0) {
      const cj = crewJump[hitIdx];
      if (cj.y <= 0.01 && cj.vy <= 0) {
        cj.vy = 1.65;
        cj.squash.v -= 2.2;
        // Push-off reaction: bow pal (+x) dips the bow down first (negative rotation.z), stern pal (-x) dips the stern down first.
        pitchImp.v -= CREW[hitIdx].x * 3.4;
        heave.v -= 0.42;
        rock.v += (hitIdx === 1 ? -0.22 : 0.24);
        boost.v += 2.2;
        boat.crew[hitIdx].seat.getWorldPosition(tipW);
        addRing(tipW.x, tipW.z, 0.018);
      }
    } else {
      boatSphere.center.set(0.12, 0.25, 0);
      boatSphere.radius = 0.72;
      if (ray.ray.intersectsSphere(boatSphere)) {
        addRing(0, 0, 0.018);
        boost.v += 2.6;
        rock.v += (Math.random() < 0.5 ? -1 : 1) * 0.35;
      } else if (ray.ray.intersectPlane(plane, hit) && hit.length() < 30) {
        addRing(hit.x, hit.z, 0.022);
        boost.v += 1.6;
      } else return;
    }
    wake();
  });

  const measure = () => {
    const r = foot.getBoundingClientRect();
    const span = Math.min(r.height, innerHeight) * 0.85;
    progress = clamp01((innerHeight - r.top) / span);
  };
  addEventListener(
    'scroll',
    () => {
      if (!visible) return;
      measure();
      schedule();
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    resize();
    wake();
  }).observe(host);
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    if (visible) {
      measure();
      if (!still && glide.x >= 1 && progress < 0.5) glide.x = progress; // came back down to it: glide in again
      wake();
    }
  }).observe(host);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    foot.dispatchEvent(new CustomEvent('foot3d:lost'));
  });

  measure();
  glide.x = still ? 1 : 0;
  resize();
  requestAnimationFrame(() => host.setAttribute('data-ready', ''));

  return {
    setStage(top, bottom) {
      stage = { top, bottom };
      layout();
      wake();
    },
    setStill(s) {
      still = s;
      if (still) glide.x = 1;
      wake();
    },
    destroy() {
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
      gone = true;
      for (const g of geometries) g.dispose();
      if (palTex) for (const t of Object.values(palTex)) t.dispose();
      palLight.uFibre.value.dispose();
      for (const mt of mats.values()) mt.dispose();
      sprite.dispose();
      renderer.dispose();
      canvas.remove();
    },
    debug: { get camera() { return camera; }, scene, renderer },
  };
}
