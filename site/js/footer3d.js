/**
 * 暮色微光 Dusk Lantern: the foot of the page as one small evening scene.
 *
 * The day the page began with (afternoon sun on the paper water, Page 1) has gone down. A folded paper lantern
 * floats on still dark water, lit from inside; the sky behind it keeps a last band of amber at the horizon and
 * deepens to the foot's own night colour at the top, exactly, so the wavy paper edge above it has no seam. The
 * lantern's light lies on the water as a broken, shimmering path toward you (an analytic reflection of a glowing
 * body through the moving water normals, plus a glitter of the flame on the wave facets). It bobs and sends out a
 * slow ring now and then; a tap on the water or the lantern sends one of your own and makes the flame breathe
 * brighter. The palette is the site's own quiet ink-paper night: only a muted warm-linen mist on the horizon, and
 * a candle of warm cream (#f5e2c6) rather than a fiery orange.
 *
 * The page tells the scene where the open space is (the .foot-stage element): the camera's lens is shifted so the
 * lantern sits there on any window. Renders only while the foot is on screen; under reduced motion a single still
 * frame. Without WebGL the foot is a quiet CSS dusk gradient with every link as it is (css/site.css).
 */
import * as THREE from './vendor/three.module.min.js';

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

        // The lantern's light on the water: a warm pool around it…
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
          float body = smoothstep(0.26, 0.08, miss);
          float halo = exp(-miss * miss / 0.18);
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

  // ── the lantern ──
  const lantern = new THREE.Group();
  const R0 = 0.24;
  const LH = 0.46;
  const { geo: paperGeo, rTop, rBot } = lanternGeometry(R0, LH, 11, 10);
  const paperMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uH: { value: LH } },
    vertexShader: LANTERN_VERT,
    fragmentShader: LANTERN_FRAG,
    side: THREE.DoubleSide,
  });
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.position.y = 0.09;
  lantern.add(paper);
  const woodMat = new THREE.ShaderMaterial({
    uniforms: { ...skyU, ...shared, uBase: { value: new THREE.Vector3(0.2, 0.13, 0.09) } },
    vertexShader: WOOD_VERT,
    fragmentShader: WOOD_FRAG,
  });
  const inkMat = new THREE.ShaderMaterial({
    uniforms: { ...skyU, ...shared, uBase: { value: new THREE.Vector3(0.12, 0.08, 0.06) } },
    vertexShader: WOOD_VERT,
    fragmentShader: WOOD_FRAG,
  });
  // Rims: a dark lacquered hoop top and bottom.
  const rimTop = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 1.02, rTop * 1.02, 0.03, 32, 1, true), inkMat);
  rimTop.position.y = 0.09 + LH;
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 1.02, rTop * 1.02, 0.008, 32), inkMat);
  capTop.position.y = 0.09 + LH + 0.012;
  const rimBot = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.03, rBot * 1.03, 0.035, 32), inkMat);
  rimBot.position.y = 0.09;
  // A little handle of bent wire.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 6, 24, Math.PI), inkMat);
  handle.position.y = 0.09 + LH + 0.015;
  // The raft it floats on: a square of dark wood with a frame of four laths.
  const raft = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.62), woodMat);
  slab.position.y = 0.035;
  raft.add(slab);
  for (const [x, z, w, d] of [
    [0, 0.29, 0.66, 0.05],
    [0, -0.29, 0.66, 0.05],
    [0.29, 0, 0.05, 0.56],
    [-0.29, 0, 0.05, 0.56],
  ]) {
    const lath = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), inkMat);
    lath.position.set(x, 0.07, z);
    raft.add(lath);
  }
  lantern.add(rimTop, capTop, rimBot, handle, raft);
  lantern.rotation.y = 0.35;
  scene.add(lantern);
  const sprite = glowSprite(128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
  halo.scale.setScalar(1.25);
  const haloWide = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.12 }));
  haloWide.scale.setScalar(4.2);
  scene.add(halo, haloWide);

  // ── embers / fireflies at many depths, a few right in front of the name ──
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
  const ptr = { x: sp(0), y: sp(0), tx: 0, ty: 0 };
  const rings = [];
  let nextRing = 1.2;
  let visible = false;
  let raf = 0;
  let last = 0;
  let frames = [];

  function addRing(x, z, amp) {
    rings.push({ x, z, t0: now, amp });
    if (rings.length > MAX_RINGS) rings.shift();
  }

  /** The shot: the lens is shifted so the lantern stands in the stage's open space, sized to it. */
  const vFrame = { H: 1, cy: 0.5 };
  function layout() {
    const sTop = stage.top * h;
    const sBot = stage.bottom * h;
    const sh = Math.max(120, sBot - sTop);
    vFrame.H = sh * 1.85;
    waterU.uQuietY.value = Math.max(0.12, 1 - stage.bottom + 0.02);
    // The lantern sits a little below the middle of the open space, with quiet sky above it.
    vFrame.cy = sTop + sh * 0.62;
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
    spring(rock, 0, 3.4, 0.25, dt);
    // The flame: a slow breath and a little flicker; a tap makes it breathe brighter.
    const flick = still ? 0 : Math.sin(now * 7.3) * 0.02 + Math.sin(now * 11.7 + 1.3) * 0.015 + Math.sin(now * 1.1) * 0.035;
    shared.uGlowAmt.value = 1 + flick + Math.max(0, boost.x) * 0.45;
    // Afloat: it rides the swell and rocks a touch.
    const bob = still ? 0 : Math.sin(now * 0.9) * 0.012 + Math.sin(now * 1.37 + 2) * 0.006;
    lantern.position.y = bob - 0.012;
    lantern.rotation.z = (still ? 0 : Math.sin(now * 0.7) * 0.03) + rock.x * 0.6;
    lantern.rotation.x = (still ? 0 : Math.sin(now * 0.83 + 1) * 0.022) + rock.x * 0.25;
    LAMP.set(0, 0.09 + LH * 0.42 + bob, 0);
    halo.position.copy(LAMP);
    haloWide.position.copy(LAMP);
    halo.material.opacity = 0.34 * shared.uGlowAmt.value;
    haloWide.material.opacity = 0.07 * shared.uGlowAmt.value;
    if (!still && now > nextRing) {
      addRing(0, 0, 0.008);
      nextRing = now + 3.6 + Math.random() * 1.6;
    }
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

  // ── input: the pointer leans the camera; a tap on the water or the lantern sends a ring ──
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const lampSphere = new THREE.Sphere(new THREE.Vector3(), 0.42);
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
  foot.addEventListener('pointerup', (e) => {
    if (!down || still) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 10 || !quick || e.target.closest('a, button')) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    lampSphere.center.copy(LAMP);
    if (ray.ray.intersectsSphere(lampSphere)) {
      addRing(0, 0, 0.02);
      boost.v += 3.2;
      rock.v += (Math.random() < 0.5 ? -1 : 1) * 0.35;
    } else if (ray.ray.intersectPlane(plane, hit) && hit.length() < 30) {
      addRing(hit.x, hit.z, 0.022);
      boost.v += 1.6;
    } else return;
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
      sprite.dispose();
      renderer.dispose();
      canvas.remove();
    },
    debug: { get camera() { return camera; }, scene, renderer },
  };
}
