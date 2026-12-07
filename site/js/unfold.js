/**
 * 展開 Unfold: the hero's little paper story.
 *
 * A crumpled ball of paper drops onto a sheet of warm handmade paper, bounces, settles, and lies there breathing,
 * rocking now and then as if something inside wants out. Then it opens on its own: the sheet irons itself flat into
 * 摺摺 Tuck, legs swing down, arms open, the eyes blink awake, and Tuck hops and waves. The floor is still water
 * in cream light: every landing and every hop sends out ripples drawn only with light and shade, and the others
 * float on them. Tuck's wave goes out across the water; it reaches two smaller balls, and each of them opens into
 * its own Paper Pal (牽牽 Twine, tall and slender; 聆聆 Nod, wide and warm). Every crumpled sheet was someone whole, many-sided
 * and unique. The paper at the bottom of the screen is plain cream, the same paper the rest of the page is printed
 * on, so the page simply carries on into Page 2 without a seam.
 *
 * Three planes of depth: a warm late-sun wash on the far paper, the pals in a stronger key light with warm rims,
 * and motes of dust at two depths (fine ones among the pals, big soft ones near the lens) that the pointer's
 * small camera moves slide past one another. On a wide window the sentence holds the left column and the shot's
 * lens is shifted so the group stands in the space to its right.
 *
 * The pals are built from their real parts (assets/mascots/, placed by the rigs in js/cast.js): every part is a
 * paper cut-out in 3D, hinged at the rig's pivot. The torso is a dense sheet whose vertex shader curls it around
 * a ball and presses crisp creases into it; unfolding lowers the curl from the middle out, through a spring,
 * so the paper overshoots a little and settles the way real paper does.
 *
 * Scroll only feeds a target (native scrolling, nothing hijacked); springs carry everything toward it.
 */
import * as THREE from './vendor/three.module.min.js';
import { CAST } from './cast.js';

const CREAM = '#faf2e9'; // --cream, the next band's paper
const MIST = '#f7efe5'; // the luminous haze the far water melts into (and the air above it)
const GLOW = '#f6c9a6'; // --terracotta-light, the flush a pal gets when the wave wakes it
const TAUPE = '#d9cbbb'; // the shaded side of a ripple: a warm grey, never orange

/**
 * The floor is still water under paper-cream light. A ripple is a short packet of crests and troughs travelling
 * out from where something touched the surface; it only bends the light (the plane stays flat). The same list,
 * with the same formula, is read on the CPU by sampleWave(), so the pals float on the very waves you see.
 */
const MAX_RIPPLES = 10;
const RIP_SPEED = 1.35; // units / s
const RIP_SIGMA = 0.26; // width of the packet
const RIP_K = 10.5; // its crests: wavelength 2π/k ≈ 0.6
const RIP_DECAY = 1.0; // per second
const BOB = 2.3; // how much of the water's rise a floating pal follows
const TILT = 0.2; // and how much of its slope it leans with

/** Each pal's paper, for the back of a cut-out and for the warmth it catches. */
const PAPER = {
  tuck: '#bcd3b4',
  tag: '#b4d6e2',
  card: '#cfcaec',
};

/** The colour each pal lends the water under it, as a faint reflection (its body's pastel, a little deeper). */
const REFLECT = {
  tuck: '#8fb08a',
  tag: '#86b9cf',
  card: '#a7a1da',
};

/** Tuck stands this tall (world units, the ground to the top of its paper); the others keep the series' order. */
const BODY = 1.55;
const rigScale = (slug) => {
  const h = CAST[slug].height;
  return (BODY * Math.sqrt(h / 420)) / h;
};

// ── small maths ─────────────────────────────────────────────────────────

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
const sstep = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => sstep(clamp01((v - a) / (b - a)));
const ramp = (a, b, v) => clamp01((v - a) / (b - a));
const mix = (a, b, t) => a + (b - a) * t;
/** A damped spring, one step (semi-implicit, sub-stepped so a long frame can't blow it up). */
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

// ── light, shared by the paper floor and the pals ───────────────────────

/**
 * Low warm sun from the front left: the pals' faces are lit, their shadows fall away behind them. The light is
 * normalised so flat paper comes out as exactly its own colour (the floor exactly the page's cream, a cut-out
 * facing us exactly its picture), and only relief shows as light and shade.
 */
const GLSL_LIGHT = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uSunCol;
  uniform vec3 uSky;
  uniform vec3 uBounce;
  uniform vec3 uCreamS;
  uniform float uFog;
  uniform float uFogFrom;
  uniform float uFogKeep;
  uniform sampler2D uFibre;

  vec3 ambient(vec3 n) { return mix(uBounce, uSky, n.y * 0.5 + 0.5); }
  float wrapDiffuse(vec3 n, float w) { return max((dot(n, uSun) + w) / (1.0 + w), 0.0); }
  vec3 lightAt(vec3 n, float shade) { return ambient(n) + uSunCol * wrapDiffuse(n, 0.3) * shade; }

  vec3 toLinear(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
  vec3 toSRGB(vec3 c) {
    c = max(c, 0.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  vec3 shoulder(vec3 c) {
    vec3 k = vec3(0.92);
    return mix(c, k + (1.0 - k) * (1.0 - exp(-(c - k) / (1.0 - k))), step(k, c));
  }
  // uFogKeep: how far a surface holds out against the haze. The floor melts into it; the pals stand nearer the
  // lens than the haze ever reaches, so they stay crisp at any distance the shot puts them.
  vec3 finish(vec3 lin, float dist) {
    vec3 s = toSRGB(shoulder(lin));
    float d = max(dist - uFogFrom - uFogKeep, 0.0) * uFog;
    return mix(s, uCreamS, 1.0 - exp(-d * d));
  }
`;

/** Cut-outs: a card facing straight at us is lit as its picture, turned away it shades; its back is plain paper. */
const CUT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const CUT_FRAG = /* glsl */ `
  ${GLSL_LIGHT}
  uniform sampler2D uMap;
  uniform vec3 uBack;
  uniform vec3 uWarmCol;
  uniform float uWarm;
  uniform float uShow;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vN;
  const vec3 REF = vec3(0.0, 0.16, 0.987);
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float a = t.a * uShow;
    if (a < 0.04) discard;
    vec3 n = gl_FrontFacing ? vN : -vN;
    float fib = texture2D(uFibre, vUv * 1.7).b;
    vec3 base = gl_FrontFacing ? toLinear(t.rgb) : uBack * (0.96 + (fib - 0.5) * 0.12);
    vec3 col = base * lightAt(n, 1.0) / lightAt(REF, 1.0);
    // Near the floor it sits in the paper's shade.
    col *= mix(0.84, 1.0, smoothstep(0.0, 0.22, vWorld.y));
    // Its rim on the sun's side (up and to the left in the picture) catches a thin line of warm light, and the
    // opposite rim sits a touch in its own shade: the cut-out reads as a sheet with an edge, not a sticker.
    vec2 o = vec2(-0.7, 0.7) * 0.016;
    float toSun = t.a - texture2D(uMap, vUv + o).a;
    float away = t.a - texture2D(uMap, vUv - o).a;
    if (gl_FrontFacing) {
      col += uSunCol * vec3(1.0, 0.9, 0.72) * clamp(toSun, 0.0, 1.0) * 0.2;
      col *= 1.0 - clamp(away, 0.0, 1.0) * 0.1;
    }
    col += uWarmCol * uWarm * 0.16;
    gl_FragColor = vec4(finish(col, distance(cameraPosition, vWorld)), smoothstep(0.28, 0.62, a));
  }
`;

/**
 * The torso: a dense sheet curled around a ball. Each point keeps its distance from the middle along the sheet
 * (it is wrapped, not stretched), so it reads as paper; the creases are straight folds pressed along a handful
 * of random lines, sharp (triangle waves), stronger the tighter the ball.
 */
const TORSO_VERT = /* glsl */ `
  uniform float uUnfold;  // 0: a ball, 1: flat (the spring may carry it a little past)
  uniform float uPeek;    // a corner rustling open while it waits
  uniform vec2 uSemi;     // the sheet's half size
  uniform vec4 uCrease[9];
  uniform vec4 uPlanes[24];
  uniform float uRho;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vView;
  varying float vCurl;
  varying float vFold;

  float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }
  vec3 deform(vec2 q, out float curl, out float fold) {
    float rn = length(q / uSemi);
    // The middle opens first, the edges and corners after it.
    float u = clamp(uUnfold * 1.55 - 0.55 * min(rn, 1.3), 0.0, 1.0) + min(uUnfold - clamp(uUnfold, 0.0, 1.0), 0.15) * (0.4 + rn);
    float corner = smoothstep(0.55, 1.2, rn) * smoothstep(0.2, 0.9, q.x / uSemi.x + q.y / uSemi.y);
    float c = 1.0 - u - uPeek * corner;
    curl = c;
    float r = length(q);
    vec2 dir = r > 1e-5 ? q / r : vec2(0.0, 1.0);
    float phi = clamp(c * 3.05 * rn, -0.5, 3.08);
    float s = abs(phi) < 1e-3 ? 1.0 : sin(phi) / phi;
    float k = abs(phi) < 1e-3 ? phi * 0.5 : (1.0 - cos(phi)) / phi;
    vec3 p = vec3(dir * r * s, -r * k);
    vec3 nrm = vec3(dir * sin(phi), cos(phi));
    // Creases: a few long straight folds and many short ones, as in a sheet that was crushed in a hand.
    float f = 0.0;
    for (int i = 0; i < 9; i++) {
      vec4 cr = uCrease[i];
      f += cr.w * (tri(dot(q, cr.xy) * cr.z + float(i) * 0.37) - 0.5);
    }
    fold = f;
    float amp = (0.5 * smoothstep(0.0, 1.0, c) + 0.01) * min(uSemi.x, uSemi.y) / 3.05;
    p += nrm * f * amp;
    // Crushed tight, the ball is a knot of flat facets meeting at straight edges: each direction from the
    // middle stops at the nearest of a couple of dozen tilted planes.
    float tight = smoothstep(0.45, 1.0, c);
    if (tight > 0.0) {
      vec3 C = vec3(0.0, 0.0, -uRho);
      vec3 d = p - C;
      float len = length(d);
      vec3 dn = d / max(len, 1e-5);
      float rf = 1.3;
      for (int i = 0; i < 24; i++) {
        float cs = dot(dn, uPlanes[i].xyz);
        if (cs > 0.08) rf = min(rf, uPlanes[i].w / cs);
      }
      vec3 faceted = C + dn * uRho * rf * (1.0 + f * 0.1);
      p = mix(p, faceted, tight * 0.92);
    }
    return p;
  }
  void main() {
    vUv = uv;
    float c0, c1, f0, f1;
    vec3 p = deform(position.xy, c0, f0);
    float e = max(uSemi.x, uSemi.y) * 0.03;
    vec3 px = deform(position.xy + vec2(e, 0.0), c1, f1);
    vec3 py = deform(position.xy + vec2(0.0, e), c1, f1);
    vCurl = c0;
    vFold = f0;
    vN = normalize(mat3(modelMatrix) * normalize(cross(px - p, py - p)));
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    vec4 mv = viewMatrix * w;
    vView = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const TORSO_FRAG = /* glsl */ `
  ${GLSL_LIGHT}
  uniform sampler2D uMap;
  uniform vec3 uBack;
  uniform vec3 uWarmCol;
  uniform float uWarm;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec3 vView;
  varying float vCurl;
  varying float vFold;
  const vec3 REF = vec3(0.0, 0.16, 0.987);
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.04) discard;
    // Crumpled, every facet catches the light on its own; flat, the creases are ironed out.
    vec3 facet = normalize(cross(dFdx(vView), dFdy(vView)));
    facet = normalize((vec4(facet, 0.0) * viewMatrix).xyz);
    float crisp = smoothstep(0.05, 0.7, vCurl);
    vec3 n = normalize(mix(vN, facet, 0.85 * crisp));
    if (!gl_FrontFacing) n = -n;
    float fib = texture2D(uFibre, vUv * 1.6).b;
    vec3 base = gl_FrontFacing ? toLinear(t.rgb) : uBack * (0.95 + (fib - 0.5) * 0.14);
    // The valleys of the creases are a touch darker, crushed paper.
    base *= 1.0 - 0.3 * crisp * smoothstep(0.0, 0.6, -vFold);
    vec3 col = base * lightAt(n, 1.0) / lightAt(REF, 1.0);
    // Thin paper in low sun: a warm glow through the rim of the ball.
    vec3 v = normalize(cameraPosition - vWorld);
    float rim = pow(1.0 - abs(dot(n, v)), 2.2);
    col += base * uSunCol * rim * (0.22 * crisp + 0.1);
    // Crushed paper shows its facets: more contrast between the sides that face the sun and those that don't.
    col *= mix(1.0, 0.72 + 0.5 * max(dot(n, uSun), 0.0), 0.75 * crisp);
    col *= mix(0.8, 1.0, smoothstep(0.0, 0.3, vWorld.y));
    col += uWarmCol * uWarm * 0.16;
    gl_FragColor = vec4(finish(col, distance(cameraPosition, vWorld)), smoothstep(0.3, 0.62, t.a));
  }
`;

// ── the paper's fibre, drawn once on a canvas ───────────────────────────

export function makeFibre(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = new Float32Array(size * size);
  const rand = mulberry(7);
  for (const [cells, amp] of [
    [8, 0.5],
    [24, 0.3],
    [64, 0.2],
  ]) {
    const lat = Array.from({ length: cells * cells }, () => rand());
    const at = (i, j) => lat[((j + cells) % cells) * cells + ((i + cells) % cells)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells;
        const fy = (y / size) * cells;
        const i = Math.floor(fx);
        const j = Math.floor(fy);
        const u = sstep(fx - i);
        const v = sstep(fy - j);
        const a = at(i, j) + (at(i + 1, j) - at(i, j)) * u;
        const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
        h[y * size + x] += amp * (a + (b - a) * v);
      }
    }
  }
  const img = g.createImageData(size, size);
  for (let i = 0; i < h.length; i++) {
    const v = 98 + h[i] * 60;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const stroke = (x, y, len, ang, bend, light, alpha, width) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        const mx = x + ox + (Math.cos(ang) * len) / 2 + Math.cos(ang + Math.PI / 2) * bend;
        const my = y + oy + (Math.sin(ang) * len) / 2 + Math.sin(ang + Math.PI / 2) * bend;
        g.quadraticCurveTo(mx, my, x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
        g.strokeStyle = light ? `rgba(255,255,255,${alpha})` : `rgba(40,30,20,${alpha})`;
        g.lineWidth = width;
        g.stroke();
      }
    }
  };
  g.lineCap = 'round';
  for (let i = 0; i < 1400; i++) {
    stroke(rand() * size, rand() * size, 6 + rand() * 22, rand() * Math.PI * 2, (rand() - 0.5) * 8, rand() < 0.6, 0.05 + rand() * 0.1, 0.6 + rand() * 0.9);
  }
  for (let i = 0; i < 60; i++) {
    stroke(rand() * size, rand() * size, 40 + rand() * 70, rand() * Math.PI * 2, (rand() - 0.5) * 30, rand() < 0.5, 0.06 + rand() * 0.06, 0.8);
  }
  const H = g.getImageData(0, 0, size, size).data;
  const nc = document.createElement('canvas');
  nc.width = nc.height = size;
  const ng = nc.getContext('2d');
  const nimg = ng.createImageData(size, size);
  const hv = (x, y) => H[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = hv(x + 1, y) - hv(x - 1, y);
      const dy = hv(x, y + 1) - hv(x, y - 1);
      const nx = -dx * 2.2;
      const ny = -dy * 2.2;
      const l = Math.hypot(nx, ny, 1);
      const o = (y * size + x) * 4;
      nimg.data[o] = ((nx / l) * 0.5 + 0.5) * 255;
      nimg.data[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      nimg.data[o + 2] = H[o];
      nimg.data[o + 3] = 255;
    }
  }
  ng.putImageData(nimg, 0, 0);
  const tex = new THREE.CanvasTexture(nc);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ── layouts: two shots, not one camera cropped ──────────────────────────

/**
 * Where the pals stand and where the camera looks, for a wide window and a tall one. The sentence holds the left
 * column of a wide window (the pals gather to its right) and the top third of a phone (the pals stand below it),
 * clear of it and of the scroll cue at the bottom. The camera eases from `intro` (the balls landing) to `settle` (all three standing),
 * which is also the reduced-motion frame. Shots: [position, look-at, fov].
 */
const LAYOUTS = {
  // A wide window: the sentence holds the left column, so the pals gather as a little group in the space to
  // its right (the camera's lens is shifted there, see fitSettle) and the shot looks across them from the left.
  wide: {
    pals: {
      tuck: [-0.15, 0.75],
      tag: [-1.35, -1.25],
      card: [1.25, -0.85],
    },
    intro: [[-0.6, 2.6, 7.6], [0.0, 1.45, -0.3], 34],
    settle: [[-1.1, 2.9, 8.8], [0.0, 1.5, -0.4], 34],
  },
  tall: {
    pals: {
      tuck: [0.1, 1.1],
      tag: [-1.15, -1.8],
      card: [0.8, -1.6],
    },
    intro: [[0.0, 3.6, 8.6], [0.0, 1.55, -0.4], 44],
    settle: [[0.0, 4.1, 9.5], [0.0, 1.55, -0.5], 44],
  },
};

/** The story plays by itself on load (seconds): drop, a breath, Tuck opens, the ring wakes the other two. */
// Each beat starts while the one before it is still finishing (follow-through, never a dead wait).
const BEAT = {
  tuckDrop: 0.3,
  tagDrop: 0.72,
  cardDrop: 0.94,
  tuckOpen: 2.15, // → fully open by ~3.35, then a hop and a hello
  tuckOpenFor: 1.2,
  ring: 3.6, // the wave leaves Tuck…
  ringFor: 1.45, // …and has passed both others by here
  palOpenFor: 0.85,
  camFrom: 1.4, // the camera's slow drift from the landing to the group shot
  camTo: 5.6,
  echoesFrom: 6.8,
};

// ── a pal ───────────────────────────────────────────────────────────────

const PLANE = new THREE.PlaneGeometry(1, 1);

function buildPal(slug, tex, shared, seg, seed) {
  const R = CAST[slug];
  const k = rigScale(slug);
  const [gx, gy] = R.ground;
  const loc = (x, y) => new THREE.Vector3((x - gx) * k, (gy - y) * k, 0);
  const parts = Object.fromEntries(R.parts.map((p) => [p.name, p]));
  const torsoP = parts.torso;
  const T = loc(torsoP.x + torsoP.w / 2, torsoP.y + torsoP.h / 2);
  const semi = new THREE.Vector2((torsoP.w / 2) * k, (torsoP.h / 2) * k);
  const rho = (Math.min(semi.x, semi.y) + Math.max(semi.x, semi.y) * 0.25) / 3.05 / 1.25;

  const palU = {
    uBack: { value: new THREE.Color(PAPER[slug]) },
    uWarmCol: { value: new THREE.Color(GLOW) },
    uWarm: { value: 0 },
    uFogKeep: { value: 8 },
  };
  const root = new THREE.Group();
  const core = new THREE.Group();
  root.add(core);

  // The torso sheet.
  const rand = mulberry(seed);
  const creases = Array.from({ length: 9 }, (_, i) => {
    const a = rand() * Math.PI;
    const long = i < 3;
    const scale = 1 / Math.min(semi.x, semi.y);
    return new THREE.Vector4(Math.cos(a), Math.sin(a), (long ? 1.0 + rand() * 0.9 : 3.0 + rand() * 4.0) * scale * 0.5, long ? 1.0 : 0.55 + rand() * 0.3);
  });
  const planes = Array.from({ length: 24 }, (_, i) => {
    const kk = (i + 0.5) / 24;
    const ph = Math.acos(1 - 2 * kk);
    const th = Math.PI * (1 + Math.sqrt(5)) * i + rand() * 0.8;
    const n = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    n.add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.7)).normalize();
    return new THREE.Vector4(n.x, n.y, n.z, 0.82 + rand() * 0.2);
  });
  const torsoU = {
    ...shared,
    uPlanes: { value: planes },
    uRho: { value: rho },
    ...palU,
    uMap: { value: tex[`${slug}/torso`] },
    uUnfold: { value: 0 },
    uPeek: { value: 0 },
    uSemi: { value: semi },
    uCrease: { value: creases },
  };
  const torsoMat = new THREE.ShaderMaterial({ uniforms: torsoU, vertexShader: TORSO_VERT, fragmentShader: TORSO_FRAG, side: THREE.DoubleSide, alphaToCoverage: true });
  const torso = new THREE.Mesh(new THREE.PlaneGeometry(semi.x * 2, semi.y * 2, seg, seg), torsoMat);
  torso.frustumCulled = false;
  core.add(torso);

  /** A part hinged at its pivot: a group at the pivot (relative to the torso's middle), the card offset inside. */
  const hinge = (name, zIndex, extraZ = 0) => {
    const p = parts[name];
    const pivot = loc(...p.pivot).sub(T);
    pivot.z = (zIndex - torsoP.z) * 0.006 + extraZ;
    const g = new THREE.Group();
    g.position.copy(pivot);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...palU, uMap: { value: tex[`${slug}/${name}`] }, uShow: { value: 1 } },
      vertexShader: CUT_VERT,
      fragmentShader: CUT_FRAG,
      side: THREE.DoubleSide,
      alphaToCoverage: true,
    });
    const m = new THREE.Mesh(PLANE, mat);
    m.scale.set(p.w * k, p.h * k, 1);
    m.position.copy(loc(p.x + p.w / 2, p.y + p.h / 2).sub(T)).sub(pivot);
    m.position.z = 0;
    g.add(m);
    core.add(g);
    return { g, m, mat, rest: pivot.clone(), angle: p.angle ?? 0 };
  };
  const z = (n) => parts[n].z;
  const legL = hinge('leg-l', z('leg-l'));
  const legR = hinge('leg-r', z('leg-r'));
  const armL = hinge('arm-l', z('arm-l'));
  const armR = hinge('arm-r', z('arm-r'));
  const deco = hinge('deco', z('deco'), 0.004);
  const face = ['cheeks', 'eye-l', 'eye-r', 'eye-l-shut', 'eye-r-shut', 'mouth'].map((n, i) => hinge(n, torsoP.z, 0.02 + i * 0.002));
  const [cheeks, eyeL, eyeR, shutL, shutR, mouth] = face;

  const top = Math.min(...R.parts.filter((p) => p.name !== 'shadow').map((p) => p.y));
  const shadowW = parts.shadow.w * k;

  return {
    slug,
    root,
    core,
    torso,
    torsoU,
    palU,
    T,
    semi,
    rho,
    height: (gy - top) * k,
    shadowW,
    tintCol: new THREE.Color(REFLECT[slug]),
    legL,
    legR,
    armL,
    armR,
    deco,
    face,
    cheeks,
    eyeL,
    eyeR,
    shutL,
    shutR,
    mouth,
    // Motion state.
    unfold: sp(0),
    target: 0,
    drop: { y: 0, vy: 0, air: false, at: 0, bounces: 0 },
    squash: sp(1),
    hop: { y: 0, vy: 0 },
    float: sp(0),
    tiltX: sp(0),
    tiltZ: sp(0),
    tumble: { x: sp(0), z: sp(0), spinX: 0, spinZ: 0 },
    rock: sp(0),
    peek: sp(0),
    legs: sp(0),
    arms: sp(0),
    decoS: sp(0),
    faceS: sp(0),
    wave: sp(0),
    waveUntil: 0,
    warm: 0,
    blinkAt: 2 + rand() * 3,
    blinkTill: 0,
    nextStir: 2.5 + rand() * 2.5,
    nextPeek: 4 + rand() * 4,
    peekTill: 0,
    awake: false,
    caught: false,
    phase: rand() * 10,
    rest: new THREE.Euler(slug === 'tag' ? 0.3 : 0.5, rand() * 1.2 - 0.6, slug === 'tag' ? 1.45 : 0.25 + rand() * 0.3),
    yaw: sp(0),
  };
}

// ── the scene ───────────────────────────────────────────────────────────

// ── the pals, for another scene ─────────────────────────────────────────

const PART_NAMES = ['torso', 'deco', 'arm-l', 'arm-r', 'leg-l', 'leg-r', 'eye-l', 'eye-r', 'eye-l-shut', 'eye-r-shut', 'cheeks', 'mouth'];

/** Loads the pals' parts (assets/mascots/) for openPal: resolves to the same texture map buildPal reads. */
export async function loadPalTextures(slugs = ['tuck', 'tag', 'card']) {
  const loader = new THREE.TextureLoader();
  const base = new URL('../assets/mascots/', import.meta.url);
  const tex = {};
  await Promise.all(
    slugs.flatMap((s) =>
      PART_NAMES.map((n) =>
        loader.loadAsync(new URL(`${s}/${n}.webp`, base).href).then((t) => {
          t.colorSpace = THREE.NoColorSpace;
          t.anisotropy = 4;
          tex[`${s}/${n}`] = t;
        }),
      ),
    ),
  );
  return tex;
}

/**
 * A Paper Pal fully open and standing, built from the very parts, textures and shaders of the hero, for another
 * scene (the foot's boat). `shared` is that scene's light (the uniforms GLSL_LIGHT reads). Its root stands on the
 * ground at its origin; the hinges (armL, armR, …) are there to move.
 */
export function openPal(slug, tex, shared, { seg = 30, seed = 7 } = {}) {
  const pal = buildPal(slug, tex, shared, seg, seed);
  pal.torsoU.uUnfold.value = 1;
  pal.torso.position.z = 0;
  for (const part of [pal.legL, pal.legR, pal.armL, pal.armR, pal.deco, ...pal.face]) {
    part.g.position.copy(part.rest);
    part.g.rotation.set(0, 0, 0);
    part.g.scale.set(1, 1, 1);
    part.mat.uniforms.uShow.value = 1;
  }
  pal.shutL.mat.uniforms.uShow.value = 0;
  pal.shutR.mat.uniforms.uShow.value = 0;
  pal.core.position.set(pal.T.x, pal.T.y, 0);
  return pal;
}

export function startUnfold(host, { still = false, onReady } = {}) {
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
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders encode sRGB themselves
  renderer.setClearColor(new THREE.Color().setStyle(MIST, THREE.LinearSRGBColorSpace), 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 80);
  const lin = (hex) => new THREE.Color(hex);
  const srgb = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

  const sun = new THREE.Vector3(-0.62, 0.62, 0.48).normalize();
  const shared = {
    uTime: { value: 0 },
    uSun: { value: sun },
    uSunCol: { value: new THREE.Vector3(1.12, 0.93, 0.7) },
    uSky: { value: new THREE.Vector3(0.54, 0.58, 0.67) },
    uBounce: { value: new THREE.Vector3(0.52, 0.44, 0.36) },
    uCreamS: { value: srgb(MIST) },
    uFog: { value: 0.085 },
    uFogFrom: { value: 7.5 },
    uFogKeep: { value: 0 },
    uFibre: { value: makeFibre(coarse ? 256 : 512) },
  };

  // ── the floor: a plain sheet; the light, the shadows and the pen ring are all in its shader ──
  const floorU = {
    ...shared,
    uCream: { value: lin(CREAM) },
    uTaupe: { value: lin(TAUPE) },
    uShadow: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
    uShadowH: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
    uTint: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
    uRip: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
    uRipB: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(RIP_SPEED, RIP_DECAY, 0, 0)) },
    uResY: { value: 1 },
    uResX: { value: 1 },
    uBand: { value: 0.18 },
    uPool: { value: new THREE.Vector3(0, 0, 2.6) },
  };
  const floorMat = new THREE.ShaderMaterial({
    uniforms: floorU,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_LIGHT}
      uniform vec3 uCream;
      uniform vec3 uTaupe;
      uniform vec4 uShadow[3];  // x, z, radius, strength
      uniform vec4 uShadowH[3]; // height above the water, standing (0..1), cast length, body height
      uniform vec4 uTint[3];    // the pal's own pastel (linear rgb), how much it shows
      uniform vec4 uRip[${MAX_RIPPLES}];   // x, z, t0, amplitude
      uniform vec4 uRipB[${MAX_RIPPLES}];  // speed, decay, _, _
      uniform float uResY;
      uniform float uResX;
      uniform float uBand;
      uniform vec3 uPool;
      uniform float uTime;
      varying vec3 vWorld;

      // The water: every ripple is a packet of crests (cos) under a gaussian envelope, travelling out at its own
      // speed, thinning with distance and fading with age. Returns the height and its gradient, analytically.
      vec3 water(vec2 p) {
        vec3 hg = vec3(0.0);
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 r = uRip[i];
          vec4 rb = uRipB[i];
          float age = uTime - r.z;
          if (r.w <= 0.0 || age < 0.0 || age > 5.0) continue;
          vec2 dv = p - r.xy;
          float d = max(length(dv), 1e-3);
          float u = d - age * rb.x;
          if (abs(u) > ${(RIP_SIGMA * 3.2).toFixed(3)}) continue;
          float env = exp(-u * u / ${(2 * RIP_SIGMA * RIP_SIGMA).toFixed(4)});
          float fade = exp(-age * rb.y) * smoothstep(0.0, 0.1, age);
          float att = 1.0 / (1.0 + 0.8 * d);
          float c = cos(u * ${RIP_K.toFixed(3)});
          float sn = sin(u * ${RIP_K.toFixed(3)});
          float A = r.w * fade;
          float hgt = A * env * c * att;
          float dh = A * att * (env * (-u / ${(RIP_SIGMA * RIP_SIGMA).toFixed(4)}) * c - env * ${RIP_K.toFixed(3)} * sn) - hgt * 0.8 * att;
          hg += vec3(hgt, dh * dv / d);
        }
        return hg;
      }

      float capsule(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return length(pa - ba * h);
      }
      void main() {
        vec2 p = vWorld.xz;
        vec4 f1 = texture2D(uFibre, p * 0.42);
        vec4 f2 = texture2D(uFibre, p * 0.11 + 0.37);
        // Toward the bottom of the screen the surface goes plain, so it meets the next band without a seam.
        float yS = gl_FragCoord.y / uResY;
        float detail = smoothstep(0.0, 0.2, yS);
        float calm = smoothstep(0.0, 0.14, yS);
        vec2 bump = ((f1.rg - 0.5) * 0.16 + (f2.rg - 0.5) * 0.08) * detail;
        vec3 wv = water(p) * calm;
        vec2 slope = wv.yz;
        vec3 n = normalize(vec3(bump.x, 1.0, bump.y));
        vec3 light = lightAt(n, 1.0) / lightAt(vec3(0.0, 1.0, 0.0), 1.0);
        float mottle = 1.0 + ((f2.b - 0.5) * 0.05 + (f1.b - 0.5) * 0.035) * detail;
        vec3 col = uCream * light * mottle;

        // Shadows on water: they sit on the surface, so a passing wave bends them a little.
        vec2 ps = p + slope * 0.09;
        float shade = 1.0;
        vec2 away = -normalize(uSun.xz);
        vec3 tintSum = vec3(0.0);
        float tintA = 0.0;
        for (int i = 0; i < 3; i++) {
          vec4 s = uShadow[i];
          if (s.w <= 0.0) continue;
          vec4 sh = uShadowH[i];
          float lift = max(sh.x, 0.0);
          // Contact: a tight, soft darkening where it touches the water, opening and fading as it lifts.
          vec2 dc = (ps - s.xy) / (vec2(1.0, 0.6) * s.z * (0.55 + lift * 1.6));
          float ao = exp(-dot(dc, dc) * 2.2);
          shade -= 0.26 * s.w * ao / (1.0 + lift * 5.0);
          // A wider penumbra around it.
          vec2 dp = (ps - s.xy) / (vec2(1.0, 0.62) * s.z * (1.15 + lift * 1.2));
          shade -= 0.08 * s.w * exp(-dot(dp, dp) * 1.6) / (1.0 + lift * 2.0);
          // The cast shadow: short, soft, feathered, away from the sun.
          float len = sh.y * sh.z;
          if (len > 0.01) {
            vec2 b = s.xy + away * len;
            float dist = capsule(ps, s.xy, b);
            float along = clamp(dot(ps - s.xy, away) / len, 0.0, 1.0);
            float w = s.z * mix(0.8, 1.25, along) * (1.0 + lift * 0.6);
            shade -= 0.085 * sh.y * (1.0 - smoothstep(w * 0.05, w, dist)) * (1.0 - along * 0.85) / (1.0 + lift * 2.0);
          }
          // The reflection: a faint, blurred wash of its own colour on the water just in front of it (toward the
          // eye), wobbling with the wave and gone as soon as it lifts off.
          vec4 tn = uTint[i];
          if (tn.w > 0.0) {
            vec2 toEye = normalize(cameraPosition.xz - s.xy);
            vec2 side = vec2(-toEye.y, toEye.x);
            vec2 q = p + slope * 0.16 - s.xy;
            float fwd = dot(q, toEye);
            float lat = dot(q, side);
            float depth = sh.w * 0.42;
            float ry = (fwd - depth * 0.45) / max(depth * 0.62, 0.05);
            float rx = lat / (s.z * 0.95);
            float m = exp(-(rx * rx + ry * ry) * 1.3) * smoothstep(-0.25, 0.15, fwd);
            m *= tn.w * exp(-lift * 7.0);
            tintSum += tn.rgb * m;
            tintA += m;
          }
        }
        col *= shade;
        if (tintA > 0.0) col = mix(col, tintSum / tintA * light, min(tintA, 1.0) * 0.26 * detail);

        // The ripples: the side of a crest that faces the sun brightens, with a crisp warm-white glint where it
        // mirrors the sun to the eye; the side turned away sinks into a soft warm taupe. No painted line at all.
        vec3 nw = normalize(vec3(-slope.x, 1.0, -slope.y));
        float face = dot(nw, uSun) / uSun.y - 1.0;
        col *= 1.0 + max(face, 0.0) * 0.55;
        col = mix(col, uTaupe * light * mottle * shade, clamp(-face * 1.15, 0.0, 0.6));
        vec3 v = normalize(cameraPosition - vWorld);
        float glint = pow(max(dot(reflect(-uSun, nw), v), 0.0), 40.0) * min(length(slope) * 5.0, 1.0);
        col += vec3(1.0, 0.95, 0.86) * glint * 0.22;
        vec3 outC = finish(col, distance(cameraPosition, vWorld));
        // The room's light: the water lies in a warm sand-cream shade (#ece2d4), with a clear pool of sunlight
        // round the pals (#faf3e9) and a late beam from the upper right; far off it all melts into a luminous
        // mist (#f7efe5). In the last ~150 px at the bottom it returns to exactly the page's cream, so the step
        // from this space onto the flat paper of Page 2 is a soft one.
        vec2 sc = vec2(gl_FragCoord.x / uResX, yS);
        float beam = smoothstep(0.55, 1.35, sc.x * 0.75 + sc.y * 0.85);
        float edge = smoothstep(0.42, 0.0, sc.x) * 0.55 + smoothstep(0.7, 1.0, sc.y) * smoothstep(0.6, 0.0, sc.x) * 0.45;
        float fd = max(distance(cameraPosition, vWorld) - uFogFrom, 0.0) * uFog;
        float keep = smoothstep(uBand * 0.12, uBand, yS) * exp(-fd * fd);
        vec2 dp = (p - uPool.xy) / uPool.z;
        float pool = exp(-dot(dp, dp) * 1.4);
        vec3 room = mix(vec3(0.944, 0.934, 0.91), vec3(1.0, 1.003, 1.0), pool);
        room *= 1.0 + vec3(0.022, 0.012, -0.008) * beam;
        room *= 1.0 - vec3(0.018, 0.022, 0.028) * edge;
        outC *= mix(vec3(1.0), room, keep);
        gl_FragColor = vec4(outC, 1.0);
      }
    `,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // ── dust in the light ──
  const DUST = coarse ? 70 : 140;
  const dustGeo = new THREE.BufferGeometry();
  {
    const rand = mulberry(99);
    const pos = new Float32Array(DUST * 3);
    const seed = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      pos.set([(rand() - 0.5) * 9, 0.15 + rand() * 3.2, (rand() - 0.65) * 6], i * 3);
      seed[i] = rand();
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  }
  const dustU = { uTime: shared.uTime, uPx: { value: 1 }, uShow: { value: 1 } };
  const dust = new THREE.Points(
    dustGeo,
    new THREE.ShaderMaterial({
      uniforms: dustU,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime;
        uniform float uPx;
        varying float vA;
        void main() {
          vec3 p = position;
          float t = uTime * (0.05 + seed * 0.05);
          p.x += sin(t * 2.0 + seed * 40.0) * 0.5 + t * 0.6;
          p.y += sin(t * 1.3 + seed * 17.0) * 0.35;
          p.z += cos(t * 1.7 + seed * 9.0) * 0.4;
          p.x = mod(p.x + 4.5, 9.0) - 4.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.55 + 0.45 * sin(uTime * (0.8 + seed) + seed * 30.0);
          gl_PointSize = uPx * (1.2 + seed * 2.4) * (5.0 / -mv.z);
          vA = tw * smoothstep(9.0, 3.0, -mv.z) * smoothstep(0.4, 1.2, -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uShow;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.1, d) * vA * uShow;
          gl_FragColor = vec4(0.93, 0.74, 0.5, a * 0.5);
        }
      `,
    }),
  );
  dust.frustumCulled = false;
  scene.add(dust);

  // …and a few close to the lens, out of focus: soft discs that drift slower than the pals do as the camera moves.
  const NEAR = coarse ? 9 : 18;
  const nearGeo = new THREE.BufferGeometry();
  {
    const rand = mulberry(7);
    const pos = new Float32Array(NEAR * 3);
    const seed = new Float32Array(NEAR);
    for (let i = 0; i < NEAR; i++) {
      pos.set([(rand() - 0.5) * 7, 1.2 + rand() * 3.4, 3.6 + rand() * 3.2], i * 3);
      seed[i] = rand();
    }
    nearGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    nearGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  }
  const nearMotes = new THREE.Points(
    nearGeo,
    new THREE.ShaderMaterial({
      uniforms: dustU,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime;
        uniform float uPx;
        varying float vA;
        void main() {
          vec3 p = position;
          float t = uTime * (0.03 + seed * 0.03);
          p.x += sin(t * 2.0 + seed * 40.0) * 0.6 + t * 0.4;
          p.y += sin(t * 1.4 + seed * 13.0) * 0.4;
          p.x = mod(p.x + 3.5, 7.0) - 3.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (16.0 + seed * 26.0) * (3.0 / max(-mv.z, 0.5));
          float tw = 0.6 + 0.4 * sin(uTime * (0.35 + seed * 0.4) + seed * 20.0);
          vA = tw * smoothstep(0.8, 2.0, -mv.z) * smoothstep(7.0, 4.0, -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uShow;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float disc = exp(-d * d * 3.2) * (0.85 + 0.15 * smoothstep(0.55, 0.85, d) * smoothstep(1.0, 0.85, d));
          gl_FragColor = vec4(1.0, 0.86, 0.66, disc * vA * uShow * 0.16);
        }
      `,
    }),
  );
  nearMotes.frustumCulled = false;
  nearMotes.renderOrder = 10;
  scene.add(nearMotes);

  // ── the pals ──
  const SLUGS = ['tuck', 'tag', 'card'];
  const loader = new THREE.TextureLoader();
  const names = ['torso', 'deco', 'arm-l', 'arm-r', 'leg-l', 'leg-r', 'eye-l', 'eye-r', 'eye-l-shut', 'eye-r-shut', 'cheeks', 'mouth'];
  const base = new URL('../assets/mascots/', import.meta.url);
  const tex = {};
  const loads = [];
  for (const s of SLUGS) {
    for (const n of names) {
      loads.push(
        loader.loadAsync(new URL(`${s}/${n}.webp`, base).href).then((t) => {
          t.colorSpace = THREE.NoColorSpace; // the shader linearises
          t.anisotropy = 4;
          tex[`${s}/${n}`] = t;
        }),
      );
    }
  }

  let pals = [];
  let byName = {};
  let layoutName = '';
  let now = 0;
  let progress = 0;
  const smoothP = sp(0);
  let w = 1;
  let h = 1;

  function place(name) {
    const L = LAYOUTS[name];
    let cx = 0;
    let cz = 0;
    for (const p of pals) {
      const [x, zz] = L.pals[p.slug];
      p.root.position.set(x, 0, zz);
      cx += x / pals.length;
      cz += zz / pals.length;
    }
    // The pool of sunlight the three of them stand in.
    floorU.uPool.value.set(cx, cz, name === 'wide' ? 2.7 : 2.4);
  }

  function setLayout(name) {
    if (name === layoutName) return;
    layoutName = name;
    if (pals.length) place(name);
  }

  // ── the story, on a clock ──
  const dists = {};
  let ringMax = 4;
  let ringSpeed = 2;
  let settled = false;
  function story() {
    const tuck = byName.tuck;
    const t0 = tuck.root.position;
    tuck.target = sstep(ramp(BEAT.tuckOpen, BEAT.tuckOpen + BEAT.tuckOpenFor, now));
    for (const s of ['tag', 'card']) dists[s] = Math.hypot(byName[s].root.position.x - t0.x, byName[s].root.position.z - t0.z);
    ringMax = Math.max(dists.tag, dists.card) + 1.4;
    ringSpeed = ringMax / BEAT.ringFor;
    // Tuck, open, sends a wave out across the water.
    if (now >= BEAT.ring && !story.rang) {
      story.rang = true;
      addRipple(t0.x, t0.z, 0.085, { speed: ringSpeed, decay: 0.45, src: tuck });
      tuck.warm = 0.8;
    }
    for (const s of ['tag', 'card']) {
      const pal = byName[s];
      const at = BEAT.ring + dists[s] / ringSpeed;
      pal.target = sstep(ramp(at + 0.08, at + 0.08 + BEAT.palOpenFor, now));
      // The wave reaching it: let the water's own buoyant rise lift it gently, with a subtle warm stir as it begins opening.
      if (now >= at && !pal.caught) {
        pal.caught = true;
        pal.squash.v -= 0.55;
        pal.rock.v += (s === 'tag' ? -1.1 : 1.1);
        pal.warm = 0.85;
      }
    }
    if (!settled && pals.every((p) => p.awake)) {
      settled = true;
      host.dispatchEvent(new CustomEvent('unfold:settled'));
    }
  }

  // ── ripples on the water ──
  const ripples = [];
  /** A ripple from (x, z): amp is its height; src is the pal that made it, which does not float on its own wave. */
  function addRipple(x, z, amp, o = {}) {
    ripples.push({ x, z, t0: now, amp, speed: RIP_SPEED, decay: RIP_DECAY, src: null, ...o });
    if (ripples.length > MAX_RIPPLES) ripples.shift();
  }
  /** The water's height and slope at (x, z), the same sum the floor shader draws. */
  const wave = { height: 0, slopeX: 0, slopeZ: 0 };
  const s2 = RIP_SIGMA * RIP_SIGMA;
  function sampleWave(x, z, t, self) {
    wave.height = wave.slopeX = wave.slopeZ = 0;
    for (const r of ripples) {
      const age = t - r.t0;
      if (age < 0 || age > 5 || r.amp <= 0) continue;
      // Its own ripple leaves from right under it: skip it, so a pal never floats on the wave it made.
      const own = r.src !== self;
      if (!own) continue;
      const dx = x - r.x;
      const dz = z - r.z;
      const d = Math.max(Math.hypot(dx, dz), 1e-3);
      const u = d - age * r.speed;
      if (Math.abs(u) > RIP_SIGMA * 3.2) continue;
      const env = Math.exp((-u * u) / (2 * s2));
      const fade = Math.exp(-age * r.decay) * smooth(0, 0.1, age);
      const att = 1 / (1 + 0.8 * d);
      const c = Math.cos(u * RIP_K);
      const A = r.amp * fade;
      const hgt = A * env * c * att;
      const dh = A * att * (env * (-u / s2) * c - env * RIP_K * Math.sin(u * RIP_K)) - hgt * 0.8 * att;
      wave.height += hgt;
      wave.slopeX += (dh * dx) / d;
      wave.slopeZ += (dh * dz) / d;
    }
    return wave;
  }
  function splash(pal, impact) {
    const p = pal.root.position;
    const size = pal.rho / 0.2;
    addRipple(p.x, p.z, Math.min(0.075, 0.012 + impact * 0.011) * size, { src: pal });
  }
  function floorMarks() {
    const P = floorU.uRip.value;
    const B = floorU.uRipB.value;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = ripples[i];
      if (r) {
        P[i].set(r.x, r.z, r.t0, r.amp);
        B[i].set(r.speed, r.decay, 0, 0);
      } else P[i].set(0, 0, -99, 0);
    }
    // Settled, now and then one of them sends out a small echo of its own: kindness, passed on.
    if (!still && settled && now > BEAT.echoesFrom && now > (floorMarks.next ?? 0)) {
      floorMarks.next = now + 4 + Math.random() * 3;
      const from = pals[Math.floor(Math.random() * pals.length)];
      addRipple(from.root.position.x, from.root.position.z, 0.03, { speed: 1.0, decay: 0.55, src: from });
      from.warm = Math.max(from.warm, 0.5);
    }
  }

  function kick(pal, vy) {
    if (pal.hop.y > 0.02) return;
    pal.hop.vy = vy;
    pal.squash.v -= 1.6;
    pal.rock.v += (Math.random() - 0.5) * 4;
  }

  function drop(pal, at, height) {
    Object.assign(pal.drop, { y: height, vy: 0, air: true, at, bounces: 0 });
    pal.tumble.spinX = 2.6 + Math.random() * 1.5;
    pal.tumble.spinZ = (Math.random() - 0.5) * 3;
    pal.tumble.x.x = -1.2;
    pal.tumble.z.x = 0.6;
  }

  // ── each pal, each frame ──
  const qBall = new THREE.Quaternion();
  const qStand = new THREE.Quaternion();
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler();
  const G = 13;
  const camXZ = new THREE.Vector2();

  function stepPal(pal, dt, i) {
    const t = now + pal.phase;
    const target = pal.target;
    // Paper has memory: open fast, a touch past flat, and settle.
    spring(pal.unfold, target, 7.5, 0.5, dt);
    const u = clamp01(pal.unfold.x);
    pal.torsoU.uUnfold.value = pal.unfold.x;

    // The drop: gravity, a squash on each landing, two small bounces, a roll to rest.
    const d = pal.drop;
    if (d.air && now >= d.at) {
      d.vy -= G * dt;
      d.y += d.vy * dt;
      pal.tumble.x.x += pal.tumble.spinX * dt;
      pal.tumble.z.x += pal.tumble.spinZ * dt;
      if (d.y <= 0) {
        const impact = -d.vy;
        d.y = 0;
        pal.squash.v -= Math.min(impact, 8) * 0.55;
        d.bounces++;
        // The water answers: a ripple rolls out from where it hit.
        splash(pal, impact);
        if (d.bounces <= 2 && impact > 1.2) {
          d.vy = impact * (d.bounces === 1 ? 0.34 : 0.28);
          pal.tumble.spinX *= 0.45;
          pal.tumble.spinZ *= -0.5;
        } else {
          d.air = false;
          d.vy = 0;
        }
      }
    } else if (!d.air) {
      spring(pal.tumble.x, 0, 5.5, 0.42, dt);
      spring(pal.tumble.z, 0, 5.5, 0.42, dt);
    }
    // Once it is opening, it is on the paper, whatever the clock says.
    if (u > 0.02 && d.air) {
      d.air = false;
      d.y = 0;
    }

    // A hop (tapped, caught by the ring, or the joy of having opened).
    if (pal.hop.y > 0 || pal.hop.vy > 0) {
      pal.hop.vy -= G * dt;
      pal.hop.y += pal.hop.vy * dt;
      if (pal.hop.y <= 0) {
        pal.squash.v -= Math.min(-pal.hop.vy, 6) * 0.45;
        if (-pal.hop.vy > 1.6) splash(pal, -pal.hop.vy * 0.6);
        pal.hop.y = 0;
        pal.hop.vy = 0;
      }
    }
    spring(pal.squash, 1, 16, 0.32, dt);
    spring(pal.rock, 0, 6, 0.25, dt);

    // It floats: when a wave from someone else passes under it, it rises and sinks with the water, through a
    // soft buoyant spring, and leans a touch with the slope. Only a little, a ball or a pal settled on water.
    const wp0 = pal.root.position;
    const wv = sampleWave(wp0.x, wp0.z, now, pal);
    const waterH = wv.height;
    spring(pal.float, waterH * BOB, 17, 0.55, dt);
    const cy0 = Math.cos(pal.yaw.x);
    const sy0 = Math.sin(pal.yaw.x);
    const lx = wv.slopeX * cy0 - wv.slopeZ * sy0;
    const lz = wv.slopeX * sy0 + wv.slopeZ * cy0;
    spring(pal.tiltZ, Math.max(-0.06, Math.min(0.06, lx * TILT)), 12, 0.6, dt);
    spring(pal.tiltX, Math.max(-0.06, Math.min(0.06, -lz * TILT)), 12, 0.6, dt);

    // While it is a ball and nobody is scrolling: it breathes, it stirs, a corner lifts and tucks back.
    const ball = 1 - smooth(0.0, 0.3, u);
    if (!d.air && ball > 0.5 && !still) {
      if (now > pal.nextStir) {
        pal.nextStir = now + 2.6 + Math.random() * 3.2;
        if (Math.random() < 0.35) kick(pal, 1.1 + Math.random() * 0.5);
        else pal.rock.v += (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 1.8);
      }
      if (now > pal.nextPeek) {
        pal.nextPeek = now + 5 + Math.random() * 4;
        pal.peekTill = now + 1.3;
      }
    }
    spring(pal.peek, now < pal.peekTill && ball > 0.5 ? 0.16 : 0, 7, 0.45, dt);
    pal.torsoU.uPeek.value = pal.peek.x * ball;

    // Legs swing down and plant; arms open; the deco pops up; the face arrives and blinks awake.
    spring(pal.legs, smooth(0.3, 0.7, u), 11, 0.42, dt);
    spring(pal.arms, smooth(0.6, 0.9, u), 10, 0.4, dt);
    spring(pal.decoS, smooth(0.68, 0.94, u), 12, 0.35, dt);
    spring(pal.faceS, smooth(0.66, 0.86, u), 12, 0.45, dt);

    // Where the sheet's edges are now (the shader's curl at the rim, without the creases), so the limbs stay
    // pinned to the paper while it opens instead of hanging in the air.
    const edgeC = 1 - clamp01(pal.unfold.x * 1.55 - 0.55);
    const reach = (half) => {
      const phi = Math.min(3.08, Math.max(-0.5, edgeC * 3.05));
      if (Math.abs(phi) < 1e-3) return half;
      return phi > Math.PI / 2 ? half / phi : (half * Math.sin(phi)) / phi;
    };
    const bx = reach(pal.semi.x);
    const by = reach(pal.semi.y);
    const L = pal.legs.x;
    const legS = mix(0.12, 1, L);
    const legPivotY = -by + (pal.legL.rest.y + pal.semi.y);
    const legReach = pal.T.y + pal.legL.rest.y; // the leg's pivot above the ground, standing

    // Where the middle of the torso is: the ball's centre on the paper, or as high as the legs push it.
    const breath = Math.sin(t * 1.9) * 0.022 * ball + Math.sin(t * 1.6) * 0.008 * (1 - ball);
    const restH = pal.rho * 1.08;
    const sq = pal.squash.x;
    const sxz = 1 / Math.sqrt(Math.max(0.4, sq));
    const stand = legReach * legS - legPivotY;
    const cy = Math.max(restH * sq, stand * mix(1, sq, 0.5)) + d.y + pal.hop.y + pal.float.x;
    pal.core.position.set(mix(0, pal.T.x, smooth(0.3, 0.9, u)), cy, 0);
    pal.core.scale.set(sxz * (1 + breath), sq * (1 + breath * 0.6), sxz * (1 + breath));

    // Orientation: tumbled as a ball, upright as a pal; it rocks, sways, and leans toward the pointer.
    eTmp.set(pal.rest.x + pal.tumble.x.x + pal.tiltX.x, pal.rest.y, pal.rest.z + pal.tumble.z.x + pal.rock.x * 0.12 + pal.tiltZ.x);
    qBall.setFromEuler(eTmp);
    const sway = Math.sin(t * 1.3) * 0.035 + pal.rock.x * 0.06;
    eTmp.set(pointer.y * 0.06 * (1 - ball) + pal.tiltX.x, 0, sway + Math.sin(t * 0.9) * 0.01 + pal.tiltZ.x);
    qStand.setFromEuler(eTmp);
    qTmp.copy(qBall).slerp(qStand, smooth(0.05, 0.6, u));
    pal.core.quaternion.copy(qTmp);

    // The whole pal turns to face the camera, as a paper cut-out held up to you, a little toward the pointer.
    camXZ.set(camera.position.x - pal.root.position.x, camera.position.z - pal.root.position.z);
    const yaw = Math.atan2(camXZ.x, camXZ.y) * 0.85 + pointer.x * 0.25;
    spring(pal.yaw, yaw, 4, 0.8, dt);
    pal.root.rotation.y = pal.yaw.x;

    // The torso sheet sits so the ball is centred on the core.
    pal.torso.position.z = pal.rho * (1 - smooth(0.0, 0.75, u));

    const back = -pal.rho * 0.5;
    const pin = (part, amt, x, y, foldX, foldZ, sx, sy) => {
      const a = clamp01(amt);
      part.g.position.set(x, y, mix(back, part.rest.z, a));
      part.g.scale.set(Math.max(0.001, sx), Math.max(0.001, sy), 1);
      part.mat.uniforms.uShow.value = smooth(0.0, 0.2, amt);
      part.g.rotation.x = (1 - a) * foldX;
      part.g.rotation.z = (1 - a) * foldZ;
    };
    // The legs are folded paper: they stretch out of the ball like an accordion.
    for (const leg of [pal.legL, pal.legR]) pin(leg, L, leg.rest.x * (bx / pal.semi.x), legPivotY, -0.5, 0, mix(0.55, 1, L), legS);
    const A = pal.arms.x;
    const armS = mix(0.15, 1, A);
    for (const [arm, sgn] of [
      [pal.armL, -1],
      [pal.armR, 1],
    ]) {
      const inset = pal.semi.x - Math.abs(arm.rest.x);
      pin(arm, A, sgn * (bx - inset), arm.rest.y * (by / pal.semi.y), 0.2, sgn * 1.6, armS, armS);
    }
    const D = pal.decoS.x;
    const decoS = mix(0.1, 1, D);
    pin(pal.deco, D, pal.deco.rest.x * (bx / pal.semi.x), by - (pal.semi.y - pal.deco.rest.y), -1.0, 0, decoS, decoS);
    // A step: the legs take turns a little while it sways.
    pal.legL.g.rotation.z += Math.sin(t * 1.3) * 0.03 * (1 - ball);
    pal.legR.g.rotation.z += Math.sin(t * 1.3) * 0.03 * (1 - ball);

    // The wave: one arm up and back and forth, for a while after it wakes, or when tapped.
    const waving = now < pal.waveUntil && u > 0.9;
    spring(pal.wave, waving ? 1 : 0, 7, 0.6, dt);
    const waveArm = pal.slug === 'card' ? pal.armL : pal.armR;
    const other = waveArm === pal.armR ? pal.armL : pal.armR;
    const dir = waveArm === pal.armR ? 1 : -1;
    const lift = (pal.slug === 'tag' ? 1.9 : 1.7) * pal.wave.x;
    const flap = Math.sin(now * 9) * 0.32 * pal.wave.x;
    waveArm.g.rotation.z += dir * (lift + flap);
    other.g.rotation.z += -dir * Math.sin(t * 1.3) * 0.05 * (1 - ball);

    // The face: on, eyes shut, then open; blinks; it looks a little toward the pointer.
    const fs = pal.faceS.x;
    for (const part of pal.face) {
      const s = Math.max(0.001, fs);
      part.g.scale.set(s, s, 1);
      part.g.position.copy(part.rest);
      part.g.position.x += pointer.x * 0.035 * fs;
      part.g.position.y += -pointer.y * 0.02 * fs;
    }
    const awake = u > 0.93;
    if (awake && !pal.awake && !still) {
      // It has opened: Tuck gives a light happy hop; Twine and Nod settle gracefully onto their feet after riding the wave.
      if (pal.slug === 'tuck') kick(pal, 1.45);
      else {
        pal.squash.v -= 0.75;
        pal.rock.v += (pal.slug === 'tag' ? 0.6 : -0.6);
      }
      pal.waveUntil = now + (pal.slug === 'tuck' ? 4.2 : 2.6);
      pal.blinkTill = 0;
    }
    pal.awake = awake;
    if (now > pal.blinkAt) {
      pal.blinkAt = now + 2.4 + Math.random() * 3.6;
      pal.blinkTill = now + 0.13;
    }
    const shut = !awake || now < pal.blinkTill;
    for (const [open, closed] of [
      [pal.eyeL, pal.shutL],
      [pal.eyeR, pal.shutR],
    ]) {
      open.mat.uniforms.uShow.value = shut ? 0 : 1;
      closed.mat.uniforms.uShow.value = shut ? 1 : 0;
    }

    pal.warm = Math.max(0, pal.warm - dt * 0.7);
    pal.palU.uWarm.value = pal.warm;

    // Its shadow and its faint reflection on the water, measured from the water right under it.
    const wp = pal.root.position;
    const standing = smooth(0.4, 0.9, u);
    const r = mix(pal.rho * 1.35, pal.shadowW * 0.5, standing);
    const above = Math.max(0, d.y + pal.hop.y + pal.float.x - waterH);
    floorU.uShadow.value[i].set(wp.x, wp.z, r, 1);
    floorU.uShadowH.value[i].set(above, standing, pal.height * 0.6, mix(pal.rho * 2.2, pal.height, standing));
    const tc = pal.tintCol;
    floorU.uTint.value[i].set(tc.r, tc.g, tc.b, 1);
  }

  // ── camera ──
  const look = new THREE.Vector3();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  /**
   * The settled shot, fitted to this window: the three standing pals have to sit between the sentence and the
   * scroll cue (the page tells us where those are), so the camera backs off and tilts until they fit, as large
   * as they can be. Worked out once per resize, not per frame.
   */
  const clear = { top: 0.45, bottom: 0.1, left: 0 };
  /** The part of the window the pals are framed in: all of it on a phone, the right of the sentence on a wide one. */
  const region = () => (layoutName === 'wide' ? Math.min(0.62, Math.max(0, clear.left)) : 0);
  function lens(cam, aspectOnly) {
    const l = region();
    const rw = w * (1 - l);
    cam.aspect = rw / h;
    if (aspectOnly) return;
    // A lens shift, not a turn: the shot is made for the region and the window simply extends it to the left.
    if (l > 0) cam.setViewOffset(rw, h, -(w - rw), 0, w, h);
    else cam.clearViewOffset();
  }
  let fit = null;
  const fitCam = new THREE.PerspectiveCamera();
  const vTmp = new THREE.Vector3();
  function fitSettle() {
    const L = LAYOUTS[layoutName];
    if (!pals.length || !L) return (fit = null);
    const pts = [];
    for (const pal of pals) {
      const [x, z] = L.pals[pal.slug];
      const half = pal.semi.x * 1.55;
      pts.push([x - half, 0, z], [x + half, 0, z], [x, pal.height + 0.12, z], [x - half, pal.height * 0.6, z], [x + half, pal.height * 0.6, z]);
    }
    const [pos, at, fov] = L.settle;
    const dir = [0, 1, 2].map((j) => pos[j] - at[j]);
    const yTop = 1 - 2 * (layoutName === 'wide' ? 0.1 : clear.top + 0.025);
    const yBot = -1 + 2 * (clear.bottom + 0.02);
    fitCam.fov = fov;
    lens(fitCam, true);
    fitCam.updateProjectionMatrix();
    const span = (s, dy) => {
      fitCam.position.set(at[0] + dir[0] * s, at[1] + dy + dir[1] * s, at[2] + dir[2] * s);
      fitCam.lookAt(at[0], at[1] + dy, at[2]);
      fitCam.updateMatrixWorld();
      let lo = Infinity;
      let hi = -Infinity;
      let side = 0;
      for (const q of pts) {
        vTmp.set(q[0], q[1], q[2]).project(fitCam);
        lo = Math.min(lo, vTmp.y);
        hi = Math.max(hi, vTmp.y);
        side = Math.max(side, Math.abs(vTmp.x));
      }
      return { lo, hi, side };
    };
    for (let s = 0.8; s <= 2.4; s += 0.025) {
      let best = null;
      for (let dy = -2; dy <= 3; dy += 0.04) {
        const r = span(s, dy);
        if (r.hi <= yTop && r.lo >= yBot && r.side <= 0.84) {
          const miss = Math.abs((r.hi + r.lo) / 2 - (yTop + yBot) / 2);
          if (!best || miss < best.miss) best = { dy, miss };
        }
      }
      if (best) {
        fit = [[at[0] + dir[0] * s, at[1] + best.dy + dir[1] * s, at[2] + dir[2] * s], [at[0], at[1] + best.dy, at[2]], fov, best.dy];
        return fit;
      }
    }
    return (fit = null);
  }

  function placeCamera(p) {
    const L = LAYOUTS[layoutName];
    const settle = fit || L.settle;
    const dy = fit ? fit[3] : 0;
    const k = ramp(BEAT.camFrom, BEAT.camTo, now);
    // Out of the landing shot and into the group shot without a start or a stop: ease-out-quint-ish.
    const t = still ? 1 : 1 - Math.pow(1 - sstep(k), 2.2);
    const pos = [0, 1, 2].map((j) => mix(L.intro[0][j] + (j === 1 ? dy : 0), settle[0][j], t));
    const at = [0, 1, 2].map((j) => mix(L.intro[1][j] + (j === 1 ? dy : 0), settle[1][j], t));
    // Scrolling on, the camera rises a little as the paper goes by (a touch of parallax, nothing more).
    // The pointer moves the camera a little too, so the motes, the pals and the water slide past one another.
    const lean = still ? 0 : coarse ? 0.5 : 1;
    camera.position.set(pos[0] + pointer.x * 0.32 * lean, pos[1] - pointer.y * 0.14 * lean + p * 0.5, pos[2]);
    look.set(at[0], at[1] + p * 0.35, at[2]);
    camera.lookAt(look);
    camera.fov = mix(L.intro[2], settle[2], t);
    lens(camera);
    camera.updateProjectionMatrix();
  }

  function resize() {
    w = host.clientWidth || innerWidth;
    h = host.clientHeight || innerHeight;
    setLayout(w / h < 0.95 || w < 600 ? 'tall' : 'wide');
    renderer.setSize(w, h, false);
    lens(camera);
    camera.updateProjectionMatrix();
    floorU.uResX.value = w * dpr;
    floorU.uBand.value = Math.min(0.32, 150 / Math.max(1, h));
    dustU.uPx.value = dpr * Math.min(1.4, h / 700);
    floorU.uResY.value = h * dpr;
    fitSettle();
  }

  // ── pointer: hover leans, a tap wakes whoever it lands on ──
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const sphere = new THREE.Sphere();
  const centre = new THREE.Vector3();
  function palAt(e) {
    const r = host.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best = null;
    let bestD = Infinity;
    for (const pal of pals) {
      const u = clamp01(pal.unfold.x);
      pal.core.getWorldPosition(centre);
      sphere.set(centre, mix(pal.rho * 1.6, pal.height * 0.45, smooth(0.3, 0.9, u)));
      const hit = ray.ray.intersectSphere(sphere, centre);
      if (hit) {
        const dd = hit.distanceTo(camera.position);
        if (dd < bestD) {
          bestD = dd;
          best = pal;
        }
      }
    }
    return best;
  }
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitP = new THREE.Vector3();
  let down = null;
  host.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  host.addEventListener('pointerup', (e) => {
    if (!down || still || !pals.length) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 10 || !quick) return;
    const pal = palAt(e);
    if (pal) {
      kick(pal, 2.4);
      if (pal.unfold.x > 0.9) pal.waveUntil = now + 2.2;
      else pal.peekTill = now + 0.9;
    } else if (ray.ray.intersectPlane(floorPlane, hitP) && hitP.length() < 12) {
      // A tap on the water: a ripple of your own, and the pals float on it as it passes.
      addRipple(hitP.x, hitP.z, 0.06);
    }
    wake();
  });
  let hoverPal = null;
  if (matchMedia('(hover: hover)').matches) {
    addEventListener(
      'pointermove',
      (e) => {
        pointer.tx = (e.clientX / innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / innerHeight) * 2 - 1;
        if (!pals.length || still) return;
        const pal = palAt(e);
        if (pal && pal !== hoverPal) pal.rock.v += (Math.random() < 0.5 ? -1 : 1) * 2.5;
        hoverPal = pal;
        host.style.cursor = pal ? 'pointer' : '';
      },
      { passive: true },
    );
  }

  // ── the loop: only while it can be seen ──
  let raf = 0;
  let last = 0;
  let visible = true;
  let frames = [];
  function tick(dt) {
    now += dt;
    shared.uTime.value = now;
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 2.5);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 2.5);
    const p = still ? 0 : spring(smoothP, progress, 6.5, 1, dt);
    story();
    pals.forEach((pal, i) => stepPal(pal, dt, i));
    floorMarks();
    placeCamera(clamp01(p));
  }
  function frame(ts) {
    raf = 0;
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
    last = ts;
    tick(dt);
    renderer.render(scene, camera);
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
      dustU.uPx.value = dpr * Math.min(1.4, h / 700);
      floorU.uResY.value = h * dpr;
      floorU.uResX.value = w * dpr;
    }
  }
  function schedule() {
    if (!raf && visible && !still && !document.hidden && pals.length) raf = requestAnimationFrame(frame);
  }
  function wake() {
    last = 0;
    schedule();
  }
  function renderStill() {
    if (!pals.length) return;
    // The calm state: all three open, Tuck's hand up in a hello, the paper quiet.
    now = 40;
    for (const pal of pals) {
      pal.target = 1;
      pal.unfold.x = 1;
      pal.unfold.v = 0;
      pal.drop.air = false;
      pal.drop.y = 0;
      for (const s of [pal.legs, pal.arms, pal.decoS, pal.faceS, pal.tumble.x, pal.tumble.z, pal.rock, pal.peek]) s.v = 0;
      pal.legs.x = pal.arms.x = pal.decoS.x = pal.faceS.x = 1;
      pal.tumble.x.x = pal.tumble.z.x = pal.rock.x = pal.peek.x = 0;
      pal.squash.x = 1;
      pal.hop.y = pal.hop.vy = 0;
      pal.awake = true;
      pal.blinkAt = 1e9;
      pal.blinkTill = 0;
      pal.waveUntil = pal.slug === 'tuck' ? 1e9 : 0;
      pal.wave.x = pal.slug === 'tuck' ? 1 : 0;
      pal.warm = 0;
    }
    ripples.length = 0;
    // A few small steps so every spring sits exactly at rest.
    for (let i = 0; i < 3; i++) {
      shared.uTime.value = now;
      pals.forEach((pal, j) => {
        pal.target = 1;
        stepPal(pal, 0.0001, j);
        pal.yaw.x = pal.root.rotation.y = Math.atan2(camera.position.x - pal.root.position.x, camera.position.z - pal.root.position.z) * 0.85;
      });
      placeCamera(0);
    }
    floorMarks();
    renderer.render(scene, camera);
    if (!settled) {
      settled = true;
      host.dispatchEvent(new CustomEvent('unfold:settled'));
    }
  }

  new ResizeObserver(() => {
    resize();
    if (still) renderStill();
    else wake();
  }).observe(host);
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    if (visible) wake();
  }).observe(host);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    host.dispatchEvent(new CustomEvent('unfold:lost'));
  });

  resize();
  Promise.all(loads)
    .then(() => {
      const seg = coarse ? 30 : 44;
      pals = SLUGS.map((s, i) => buildPal(s, tex, shared, seg, 11 + i * 17));
      byName = Object.fromEntries(pals.map((p) => [p.slug, p]));
      for (const p of pals) scene.add(p.root);
      place(layoutName);
      fitSettle();
      if (still) {
        renderStill();
      } else {
        // The first arrival: Tuck drops in, then the two smaller balls, a beat apart.
        drop(byName.tuck, BEAT.tuckDrop, 2.6);
        drop(byName.tag, BEAT.tagDrop, 2.2);
        drop(byName.card, BEAT.cardDrop, 2.3);
        smoothP.x = progress;
        tick(0.0001);
        renderer.render(scene, camera);
        wake();
      }
      requestAnimationFrame(() => onReady?.());
    })
    .catch(() => host.dispatchEvent(new CustomEvent('unfold:lost')));

  const api = {
    setProgress(p) {
      const next = clamp01(p);
      if (Math.abs(next - progress) < 1e-4) return;
      progress = next;
      if (still) return;
      wake();
    },
    /** Where the sentence ends and the cue begins, as fractions of the stage's height from its top and bottom. */
    setClearance(top, bottom, left = 0) {
      if (Math.abs(top - clear.top) < 0.002 && Math.abs(bottom - clear.bottom) < 0.002 && Math.abs(left - clear.left) < 0.002) return;
      clear.top = top;
      clear.bottom = bottom;
      clear.left = left;
      fitSettle();
      if (still) renderStill();
      else wake();
    },
    setStill(s) {
      still = s;
      if (still) renderStill();
      else wake();
    },
    // For tuning by hand from the console.
    debug: { LAYOUTS, BEAT, get pals() { return pals; }, get camera() { return camera; }, get now() { return now; }, renderer, scene },
  };
  host.unfold = api;
  return api;
}
