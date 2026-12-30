import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PARADAS, LUGARES } from './paradas.js';

const $ = (q) => document.querySelector(q);
const Q = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
const small = Math.min(innerWidth, innerHeight) < 560 || touch;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const estado = (t) => { $('#carga p').textContent = t; };
const S = await fetch('roma-3d.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .catch(() => { estado('No se pudo cargar el mapa. Fijate la conexión y recargá la página.'); throw new Error('sin datos'); });

/* ---------- escena ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio, small ? 1.75 : 2);
renderer.setPixelRatio(dpr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .92;
const scene = new THREE.Scene();
const BRUMA = new THREE.Color('#cfdde8');
scene.fog = new THREE.Fog(BRUMA, 700, 4200);
const cam = new THREE.PerspectiveCamera(50, 1, 1, 9000);
scene.add(new THREE.HemisphereLight('#e6eefc', '#a3977f', 2.1));
const sol = new THREE.DirectionalLight('#fff0d6', 3.1);
const SOLDIR = V(0.62, 0.62, 0.72).normalize();
sol.castShadow = true; sol.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
Object.assign(sol.shadow.camera, { left: -430, right: 430, top: 430, bottom: -430, near: 50, far: 1500 });
sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.6;
scene.add(sol, sol.target);
const foco = V(1e6, 0, 0);
function sombra(p, force) {
  if (!force && foco.distanceTo(p) < 90) return;
  foco.copy(p); sol.target.position.copy(p); sol.position.copy(p).addScaledVector(SOLDIR, 700);
  sol.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
}
{ // cielo
  const g = new THREE.SphereGeometry(8000, 24, 16);
  scene.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){float h=clamp(p.y,0.,1.);vec3 c=mix(vec3(.84,.89,.93),vec3(.34,.56,.83),pow(h,.55));
      float s=max(dot(normalize(p),normalize(vec3(.62,.62,.72))),0.);c+=vec3(1.,.85,.6)*(pow(s,500.)*.9+pow(s,12.)*.14);gl_FragColor=vec4(c,1.);}` })));
}

/* ---------- terreno ---------- */
const H = new Uint16Array(Uint8Array.from(atob(S.H), (c) => c.charCodeAt(0)).buffer);
const { X0, Z0, step, nx, nz } = S, X1 = X0 + (nx - 1) * step, Z1 = Z0 + (nz - 1) * step;
function alt(x, z) {
  const a = clamp((x - X0) / step, 0, nx - 1.001), b = clamp((z - Z0) / step, 0, nz - 1.001), i = a | 0, j = b | 0, f = a - i, g = b - j, k = j * nx + i;
  // misma diagonal que la malla
  const h00 = H[k], h10 = H[k + 1], h01 = H[k + nx], h11 = H[k + nx + 1];
  return (f + g <= 1 ? h00 + (h10 - h00) * f + (h01 - h00) * g : h11 + (h01 - h11) * (1 - f) + (h10 - h11) * (1 - g)) / 20;
}
const L = (lat, lng) => [(lng - S.LO) * S.KX, -(lat - S.LA) * S.KY];
const merc = (x, z) => { const la = (S.LA - z / S.KY) * Math.PI / 180; return [(S.LO + x / S.KX + 180) / 360, (1 - Math.asinh(Math.tan(la)) / Math.PI) / 2]; };

const maxT = renderer.capabilities.maxTextureSize;
const ZOOM = !small && maxT >= 8192 ? 18 : 17, nT = 2 ** ZOOM;
const m0 = merc(X0, Z0), m1 = merc(X1, Z1);
const tx0 = Math.floor(m0[0] * nT), ty0 = Math.floor(m0[1] * nT), tx1 = Math.floor(m1[0] * nT), ty1 = Math.floor(m1[1] * nT);
const uvDe = (x, z) => { const m = merc(x, z); return [(m[0] * nT - tx0) / (tx1 - tx0 + 1), 1 - (m[1] * nT - ty0) / (ty1 - ty0 + 1)]; };
function lienzo(z, a, b, c, d, aviso) {
  const cv = document.createElement('canvas'); cv.width = (c - a + 1) * 256; cv.height = (d - b + 1) * 256;
  const g = cv.getContext('2d'); g.fillStyle = '#a79f84'; g.fillRect(0, 0, cv.width, cv.height);
  g.filter = 'none';
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const L = []; for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) L.push([x, y]);
  const mx = (a + c) / 2, my = (b + d) / 2; L.sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my));
  let ok = 0, mal = 0, i = 0; const tot = L.length;
  const uno = async () => {
    while (i < tot) {
      const [x, y] = L[i++];
      await new Promise((r) => {
        const im = new Image(); im.crossOrigin = 'anonymous';
        const fin = setTimeout(() => { mal++; r(); }, 15000);
        im.onload = () => { clearTimeout(fin); g.drawImage(im, (x - a) * 256, (y - b) * 256); ok++; r(); };
        im.onerror = () => { clearTimeout(fin); mal++; r(); };
        im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
      });
      aviso?.((ok + mal) / tot);
    }
  };
  return { t, listo: Promise.all(Array.from({ length: 12 }, uno)).then(() => { t.needsUpdate = true; return ok / tot; }) };
}
const foto = lienzo(ZOOM, tx0, ty0, tx1, ty1, (f) => { $('#carga i').style.width = 20 + f * 80 + '%'; });

const ruido = (() => { // detalle de adoquín para cuando mirás el piso de cerca
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#6d6d6d'; g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 16; j++) for (let i = -1; i < 17; i++) { const v = 118 + rnd() * 46 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 16 + (j % 2) * 8 + 1, j * 16 + 1, 14, 14); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
})();
const conFoto = (o = {}, detalle) => {
  const m = new THREE.MeshLambertMaterial({ map: foto.t, ...o });
  m.onBeforeCompile = (s) => {
    s.uniforms.det = { value: ruido };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;uniform sampler2D det;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 q=pow(diffuseColor.rgb+vec3(.012,.011,.009),vec3(.6))*.9+.045;float gr=dot(q,vec3(.3,.59,.11));diffuseColor.rgb=mix(vec3(gr),q,.8)*vec3(.86,.82,.74);
        ${detalle ? 'float dd=length(wP-cameraPosition);float kk=1.-smoothstep(12.,60.,dd);diffuseColor.rgb*=mix(1.,texture2D(det,wP.xz/1.9).r*1.9,kk*.55);' : ''}`);
  };
  return m;
};
{
  const n = nx * nz, p = new Float32Array(n * 3), u = new Float32Array(n * 2), ix = [];
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = X0 + i * step, z = Z0 + j * step; p.set([x, H[k] / 20, z], k * 3); u.set(uvDe(x, z), k * 2);
    if (i < nx - 1 && j < nz - 1) ix.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, conFoto({}, true)); m.receiveShadow = true; scene.add(m);
  // faldón del borde
  const b = []; const lado = (f, c) => { for (let q = 0; q < c - 1; q++) { const [a, d] = [f(q), f(q + 1)]; b.push(a[0], alt(...a), a[1], a[0], 0, a[1], d[0], alt(...d), d[1], d[0], alt(...d), d[1], a[0], 0, a[1], d[0], 0, d[1]); } };
  lado((q) => [X0 + q * step, Z0], nx); lado((q) => [X0 + q * step, Z1], nx); lado((q) => [X0, Z0 + q * step], nz); lado((q) => [X1, Z0 + q * step], nz);
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(b, 3));
  scene.add(new THREE.Mesh(s, new THREE.MeshBasicMaterial({ color: '#9b927c', side: THREE.DoubleSide })));
}
{ // ciudad lejana
  const z = 14, k = 2 ** z, c = merc(0, 0), a = Math.floor(c[0] * k) - 2, b = Math.floor(c[1] * k) - 2, t = lienzo(z, a, b, a + 4, b + 4).t;
  const inv = (mx, my) => [((mx * 360 - 180) - S.LO) * S.KX, -(Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI - S.LA) * S.KY];
  const [x0, z0] = inv(a / k, b / k), [x1, z1] = inv((a + 5) / k, (b + 5) / k);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 14, (z0 + z1) / 2);
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: '#e8e2d4' })));
}

/* ---------- texturas de fachada ---------- */
function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const mancha = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = rnd() < .5 ? `rgba(70,45,20,${rnd() * a})` : `rgba(255,255,255,${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 46, 3 + rnd() * 26); } };
const tCasa = tex(512, 512, (g, w, h) => { // 4 ventanas x 4 pisos
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); mancha(g, w, h, 170, .06);
  for (let j = 0; j < 4; j++) { g.fillStyle = 'rgba(110,80,50,.22)'; g.fillRect(0, j * 128 + 122, w, 5); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, j * 128 + 119, w, 3);
    for (let i = 0; i < 4; i++) { const x = i * 128 + 42, y = j * 128 + 30; g.fillStyle = 'rgba(255,250,238,.95)'; g.fillRect(x - 7, y - 9, 58, 84); g.fillStyle = 'rgba(80,60,40,.35)'; g.fillRect(x - 9, y - 12, 62, 4);
      if ((i * 3 + j * 5) % 4 < 2) { g.fillStyle = ['#5d6b52', '#6b5a48'][(i + j) % 2]; g.fillRect(x, y, 44, 70); g.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 14; k++) g.fillRect(x, y + k * 5, 44, 2); g.fillRect(x + 21, y, 2, 70); }
      else { g.fillStyle = '#39434c'; g.fillRect(x, y, 44, 70); g.fillStyle = 'rgba(190,215,235,.35)'; g.fillRect(x + 3, y + 3, 17, 30); g.fillStyle = '#e8e0d0'; g.fillRect(x + 21, y, 3, 70); g.fillRect(x, y + 32, 44, 3); } } } });
const tLadri = tex(256, 256, (g, w, h) => { g.fillStyle = '#d9c0a2'; g.fillRect(0, 0, w, h); for (let j = 0; j < 32; j++) for (let i = -1; i < 9; i++) { const v = rnd(); g.fillStyle = `rgb(${190 + v * 36 | 0},${156 + v * 38 | 0},${126 + v * 38 | 0})`; g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 8 + 1, 30, 6.4); } mancha(g, w, h, 60, .13); });
const tPied = tex(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const v = 226 + rnd() * 29 | 0; g.fillStyle = `rgb(${v},${v - 3},${v - 9})`; g.fillRect(i * 64 + (j % 2) * 32 + 1, j * 32 + 1, 62, 30); } mancha(g, w, h, 60, .07); });
const tIgle = tex(256, 512, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); mancha(g, w, h, 90, .06); g.fillStyle = 'rgba(120,90,60,.16)'; g.fillRect(0, 0, 34, h); g.fillStyle = 'rgba(80,60,40,.25)'; g.fillRect(34, 0, 4, h); g.fillStyle = 'rgba(255,250,238,.9)'; g.fillRect(118, 90, 60, 150); g.fillStyle = '#4a4f55'; g.beginPath(); g.arc(148, 128, 22, Math.PI, 0); g.lineTo(170, 226); g.lineTo(126, 226); g.fill(); g.fillStyle = 'rgba(120,90,60,.3)'; g.fillRect(0, 496, w, 10); });

/* ---------- edificios ---------- */
const PAL = ['#e6c9a3', '#dfb896', '#ecd6b4', '#d9a98a', '#f1e4cd', '#d2a184', '#e8c8ac', '#f3ebdc', '#dcbd9c'].map((c) => new THREE.Color(c));
const FIJO = { 1: new THREE.Color('#efdcc8'), 2: new THREE.Color('#ead7b8'), 3: new THREE.Color('#fbfaf5'), 4: new THREE.Color('#e6d2b0') };
const ESC = { 0: [14.4, 14.6], 1: [3, 3], 2: [9, 15], 3: [8, 8], 4: [4, 4] };
const OCC_W = Math.ceil(X1 - X0), OCC_H = Math.ceil(Z1 - Z0); let ocup;
{
  const oc = document.createElement('canvas'); oc.width = OCC_W; oc.height = OCC_H; const og = oc.getContext('2d', { willReadFrequently: true }); og.fillStyle = '#fff';
  const W = [0, 1, 2, 3, 4].map(() => ({ p: [], n: [], u: [], c: [] })), T = { p: [], u: [], c: [] }, T2 = [];
  const col = new THREE.Color();
  for (const [k, y0, y1, ci, , rs] of S.b) {
    const a = y0 / 10, b = y1 / 10, w = W[k], [eu, ev] = ESC[k]; col.copy(k ? FIJO[k] : PAL[ci]).multiplyScalar(.93 + rnd() * .14);
    const R = rs.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 10, r[i + 1] / 10)); return o; });
    R.forEach((r, q) => {
      if (THREE.ShapeUtils.isClockWise(r) !== (q > 0)) r.reverse(); // exterior antihorario en (x,z)
      let acc = rnd() * eu;
      for (let i = 0; i < r.length; i++) {
        const A = r[i], B = r[(i + 1) % r.length], l = A.distanceTo(B); if (l < .05) continue;
        const nxx = (B.y - A.y) / l, nzz = -(B.x - A.x) / l;
        const reps = k === 0 ? Math.max(1, Math.round(l / 3.6)) / 4 : l / eu, u0 = k === 0 ? 0 : acc / eu, u1 = u0 + reps; acc += l;
        const vt = k === 0 ? Math.max(1, Math.round((b - a) / 3.65)) / 4 : (b - a) / ev;
        w.p.push(A.x, a, A.y, A.x, b, A.y, B.x, b, B.y, A.x, a, A.y, B.x, b, B.y, B.x, a, B.y);
        w.u.push(u0, 0, u0, vt, u1, vt, u0, 0, u1, vt, u1, 0);
        for (let q2 = 0; q2 < 6; q2++) { w.n.push(nxx, 0, nzz); const top = q2 === 1 || q2 === 2 || q2 === 4, s = top ? 1.04 : .74; w.c.push(col.r * s, col.g * s, col.b * s); }
      }
    });
    if (b - alt(R[0][0].x, R[0][0].y) > 1.2 && a - alt(R[0][0].x, R[0][0].y) < 2) { og.beginPath(); for (const r of R) { r.forEach((v, i) => og[i ? 'lineTo' : 'moveTo'](v.x - X0, v.y - Z0)); og.closePath(); } og.fill('evenodd'); }
    try {
      const f = THREE.ShapeUtils.triangulateShape(R[0], R.slice(1)), all = R.flat();
      for (const t of f) { const q = t.map((i) => all[i]); const cw = (q[1].x - q[0].x) * (q[2].y - q[0].y) - (q[1].y - q[0].y) * (q[2].x - q[0].x) > 0; if (cw) q.reverse();
        for (const v of q) { if (k > 2) T2.push(v.x, b, v.y); else { T.p.push(v.x, b, v.y); T.u.push(...uvDe(v.x, v.y)); } } }
    } catch { /* polígono raro: queda sin techo */ }
  }
  const TX = { 0: tCasa, 1: tLadri, 2: tIgle, 3: tPied, 4: tPied };
  W.forEach((w, k) => { if (!w.p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(w.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(w.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(w.c, 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: TX[k], vertexColors: true, side: THREE.DoubleSide, ...(k > 2 ? { emissive: k === 3 ? '#77756f' : '#241d12' } : {}) })); m.castShadow = m.receiveShadow = true; scene.add(m); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.u, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, conFoto({ side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; scene.add(m);
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(T2, 3)); g2.computeVertexNormals(); const m2 = new THREE.Mesh(g2, new THREE.MeshLambertMaterial({ color: '#ece6da', emissive: '#45433d', side: THREE.DoubleSide })); m2.castShadow = m2.receiveShadow = true; scene.add(m2);
  ocup = og;
}

/* ---------- monumentos ---------- */
const mPied = new THREE.MeshLambertMaterial({ map: tPied, color: '#f0dcb8' }), mTrav = new THREE.MeshLambertMaterial({ color: '#dcc7a3' }), mMarm = new THREE.MeshLambertMaterial({ color: '#efe6d4' }), mLad = new THREE.MeshLambertMaterial({ map: tLadri, color: '#f2e2d2' }), mPlomo = new THREE.MeshLambertMaterial({ color: '#a9aeb0' });
mPied.emissive.set('#2a2216'); mMarm.emissive.set('#33302a'); mPied.map = tPied.clone(); mPied.map.repeat.set(.13, .13); mLad.map = tLadri.clone(); mLad.map.repeat.set(.3, .3);
const pon = (g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
const arcoHueco = (cx, y0, w, h) => { const r = w / 2, p = new THREE.Path(); p.moveTo(cx - r, y0); p.lineTo(cx - r, y0 + h - r); p.absarc(cx, y0 + h - r, r, Math.PI, 0, true); p.lineTo(cx + r, y0); p.closePath(); return p; };
const rectS = (x0, y0, x1, y1) => { const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath(); return s; };
const caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y + h / 2, z);
const COL = { x: S.elipse[0], z: S.elipse[1], y: 23.5 };
{ // Coliseo: anillo exterior de 4 pisos (mitad norte) e interior de 3 (completo)
  const th = S.elipse[4];
  const anillo = (a, b, n, hs, H_, prof, desde, hasta) => {
    // puntos equiespaciados por longitud de arco
    const M = 1440, P = []; let s = 0, prev; const pt = (t) => { const x = a * Math.cos(t), z = b * Math.sin(t); return [COL.x + x * Math.cos(th) - z * Math.sin(th), COL.z + x * Math.sin(th) + z * Math.cos(th)]; };
    const acc = [0]; for (let i = 0; i <= M; i++) { const p = pt(i / M * 2 * Math.PI); if (i) { s += Math.hypot(p[0] - prev[0], p[1] - prev[1]); acc.push(s); } prev = p; P.push(p); }
    const en = (d) => { let i = 1; while (i < M && acc[i] < d) i++; const f = (d - acc[i - 1]) / (acc[i] - acc[i - 1]); return [lerp(P[i - 1][0], P[i][0], f), lerp(P[i - 1][1], P[i][1], f)]; };
    const w = s / n, sh = rectS(-w / 2 - .12, 0, w / 2 + .12, H_);
    let y = 0; const ex = [];
    hs.forEach((h, q) => { if (q < 3) sh.holes.push(arcoHueco(0, y + (q ? 1 : 0), w * .62, h * .74)); else sh.holes.push(new THREE.Path(rectS(-.9, y + h * .3, .9, y + h * .3 + 2.2).getPoints())); ex.push(caja(w + .3, 1, prof + 1.3, 0, y + h - 1, -prof / 2)); y += h; ex.push(caja(1, h - 1, .8, w / 2, y - h, .3)); });
    const g = mergeGeometries([new THREE.ExtrudeGeometry(sh, { depth: prof, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -prof), ...ex].map((q) => { const o = q.index ? q.toNonIndexed() : q; return o; }));
    const list = []; for (let i = 0; i < n; i++) { const p = en((i + .5) * w), q = en((i + .52) * w), o = en((i + .48) * w); let an = Math.atan2(p[1] - COL.z, p[0] - COL.x) * 180 / Math.PI; if (desde != null && !(an > desde && an < hasta)) continue; const dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz); list.push([p[0], p[1], Math.atan2(dz / l, -dx / l) , an]); }
    const im = new THREE.InstancedMesh(g, mPied, list.length), d = new THREE.Object3D();
    list.forEach((q, i) => { d.position.set(q[0], COL.y - .5, q[1]); const ox = q[0] - COL.x, oz = q[1] - COL.z; let ry = q[2]; d.rotation.y = ry; d.updateMatrix(); const f = V(0, 0, 1).applyEuler(d.rotation); if (f.x * ox + f.z * oz < 0) d.rotation.y += Math.PI; d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return { list, w };
  };
  const E = anillo(94.5, 79.5, 80, [10.6, 11.8, 11.6, 14.3], 48.3, 3.4, -160, 22);
  anillo(83, 68, 72, [10.6, 11.8, 11.2], 33.6, 4.5);
  anillo(74, 59, 64, [9.8, 9.6], 19.4, 3.5);
  // contrafuertes en los extremos del muro alto
  const ord = [...E.list].sort((p, q) => p[3] - q[3]);
  for (const [e, s] of [[ord[0], -1], [ord.at(-1), 1]]) {
    const t = Math.atan2(e[1] - COL.z, e[0] - COL.x), tx = -Math.sin(t) * s, tz = Math.cos(t) * s;
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(17, 0); sh.lineTo(15, 11); sh.lineTo(9, 26); sh.lineTo(3.4, 47.6); sh.lineTo(0, 47.6); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 3.6, bevelEnabled: false }).translate(E.w * .4, 0, -1.8), o = pon(g, mLad, e[0] * .985 + COL.x * .015, COL.y - .5, e[1] * .985 + COL.z * .015); o.rotation.y = Math.atan2(-tz, tx);
  }
}
function arcoTriunfal(rc, H_, huecos, m = mMarm, extra = 1) {
  const [A, B, C] = rc, l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]); const largo = Math.max(l1, l2), prof = Math.min(l1, l2), d = l1 > l2 ? [B[0] - A[0], B[1] - A[1]] : [C[0] - B[0], C[1] - B[1]];
  const cx = (rc[0][0] + rc[2][0]) / 2, cz = (rc[0][1] + rc[2][1]) / 2, s = rectS(-largo / 2, 0, largo / 2, H_); huecos.forEach(([x, w, h]) => s.holes.push(arcoHueco(x, 0, w, h)));
  const gs = [new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -prof / 2)];
  if (extra) { gs.push(caja(largo + 1.4, .9, prof + 1.6, 0, H_ * .7, 0), caja(largo + .8, .7, prof + .9, 0, H_ - .6, 0));
    const xs = [-largo / 2 + .8, largo / 2 - .8, ...(huecos.length > 1 ? [-largo * .165, largo * .165] : [])]; for (const x of xs) for (const z of [-1, 1]) gs.push(new THREE.CylinderGeometry(.42, .48, H_ * .55, 10).toNonIndexed().translate(x, H_ * .15 + H_ * .275, z * (prof / 2 + .7)), caja(1.3, H_ * .15, 1.4, x, 0, z * (prof / 2 + .6))); }
  return pon(mergeGeometries(gs), m, cx, alt(cx, cz) - .3, cz, Math.atan2(-d[1], d[0]));
}
arcoTriunfal(S.constantino, 21, [[0, 6.5, 11.5], [-8.4, 3.4, 7.4], [8.4, 3.4, 7.4]]);
arcoTriunfal(S.tito, 15.4, [[0, 5.4, 8.3]]);
{ // Foro: columnas y bóvedas que se reconocen desde el mirador
  const cols = (x0, z0, x1, z1, n, h, r, base, dint = 1.6) => { const g = [], l = Math.hypot(x1 - x0, z1 - z0); for (let i = 0; i < n; i++) { const x = -l / 2 + l * (n > 1 ? i / (n - 1) : .5); g.push(new THREE.CylinderGeometry(r * .86, r, h, 12).toNonIndexed().translate(x, base + h / 2, 0), caja(r * 2.7, 1, r * 2.7, x, base + h - .8, 0), caja(r * 2.6, .5, r * 2.6, x, base, 0)); } if (n > 1) g.push(caja(l + r * 3, dint * 1.4, r * 2.4, 0, base + h, 0)); g.push(caja(l + 4, base + 1, 5, 0, -1, 0)); const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; pon(mergeGeometries(g), mMarm, cx, alt(cx, cz), cz, Math.atan2(-(z1 - z0), x1 - x0)); };
  cols(-222, -386, -238, -400, 6, 11, .75, 4);          // Saturno
  const cd = L(41.89175, 12.48566); cols(cd[0], cd[1] - 4, cd[0] + 2, cd[1] + 4, 3, 14.8, .74, 5); // Cástor y Pólux
  cols(-243, -409, -248, -413, 3, 13, .7, 3);            // Vespasiano
  cols(-177.5, -382, -177.5, -381, 1, 13.6, .7, 3);      // Foca
  cols(-20, -329, -34, -339, 6, 17, .74, 4);             // Antonino y Faustina
  const tr = L(41.8958, 12.48428); pon(new THREE.CylinderGeometry(1.75, 1.95, 30, 20), mMarm, tr[0], alt(...tr) + 20, tr[1]); pon(new THREE.BoxGeometry(6, 6, 6), mMarm, tr[0], alt(...tr) + 3, tr[1]); pon(new THREE.CylinderGeometry(.5, .8, 4, 8), mPlomo, tr[0], alt(...tr) + 37, tr[1]);
  arcoTriunfal([[184, -323], [87, -382], [78, -367], [175, -308]], 27, [[-34, 21, 22], [0, 21, 22], [34, 21, 22]], mLad, 0);
}
for (const [x, z, y, r] of S.cup) { if (r < 2.5) continue; pon(new THREE.SphereGeometry(r, 24, 12, 0, 7, 0, Math.PI / 2).scale(1, 1.15, 1), mPlomo, x, y - .1, z); pon(new THREE.CylinderGeometry(r * .13, r * .16, r * .55, 10), mMarm, x, y + r * 1.35, z); }
const SP = L(41.9022, 12.4534), brumaM = (c) => new THREE.MeshLambertMaterial({ color: c, fog: false, emissive: c, emissiveIntensity: .28 });
{ // San Pedro a lo lejos
  const y = 40, g = new THREE.Group(), a = brumaM('#cfc7b6'), b = brumaM('#a3b0ba'), q = (geo, m, h, dx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(dx, h, 0); g.add(o); };
  q(new THREE.BoxGeometry(185, 45, 110), a, 22, 40); q(new THREE.CylinderGeometry(27, 27, 32, 32), a, 60); for (let i = 0; i < 16; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(4, 22, 5), a); const t = i / 16 * 6.283; o.position.set(Math.cos(t) * 28.5, 60, Math.sin(t) * 28.5); o.rotation.y = -t; g.add(o); }
  q(new THREE.SphereGeometry(26, 32, 16, 0, 7, 0, Math.PI / 2).scale(1, 1.32, 1), b, 76); q(new THREE.CylinderGeometry(4, 5, 15, 12), a, 116); q(new THREE.ConeGeometry(4, 8, 12), b, 127); q(new THREE.SphereGeometry(1.6, 8, 8), a, 132);
  g.position.set(SP[0], y - 8, SP[1]); scene.add(g);
}

/* ---------- árboles ---------- */
{
  const pint = (g, c0, c1) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, a = []; g.computeBoundingBox(); const { min, max } = g.boundingBox, A = new THREE.Color(c0), B = new THREE.Color(c1), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { c.copy(A).lerp(B, (p.getY(i) - min.y) / (max.y - min.y)); a.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
  const bola = (r, y, ex, ey, x = 0, z = 0) => { const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .13 * Math.sin(p.getX(i) * 3.1 + x) * Math.cos(p.getZ(i) * 2.7 + y); p.setXYZ(i, p.getX(i) * k * ex + x, p.getY(i) * k * ey + y, p.getZ(i) * k * ex + z); } const n = g.attributes.normal, o = V(); for (let i = 0; i < p.count; i++) { o.set((p.getX(i) - x) / ex / ex, (p.getY(i) - y) / ey / ey, (p.getZ(i) - z) / ex / ex).normalize(); n.setXYZ(i, o.x, o.y, o.z); } return g; };
  const tr = (h, r) => pint(new THREE.CylinderGeometry(r * .7, r, h, 6, 1, true).translate(0, h / 2, 0), '#5b4330', '#7d5f45');
  const dos = (a, b) => small ? [a] : [a, b];
  const G = [
    mergeGeometries([tr(12, .42), ...dos(pint(bola(4.4, 13.4, 1.15, .42), '#2e4422', '#64803e'), pint(bola(2.8, 13, 1, .5, 3, 1.5), '#2e4422', '#5b773a'))]),
    mergeGeometries([tr(1.5, .25), pint(new THREE.ConeGeometry(1.35, 12, 8).translate(0, 7, 0), '#24391f', '#4b6636')]),
    mergeGeometries([tr(4, .3), ...dos(pint(bola(3.1, 6.4, 1, .95), '#3b5227', '#7f9650'), pint(bola(2, 5.6, 1, .9, 1.9, 1), '#3b5227', '#73893f'))]),
    mergeGeometries([tr(1.8, .16), pint(bola(1.7, 3.3, 1, .95), '#2f4a22', '#648a38'), ...Array.from({ length: 12 }, (_, i) => pint(new THREE.IcosahedronGeometry(.17, 0).translate(Math.cos(i * 2.4) * 1.66, 2.5 + (i % 5) * .38, Math.sin(i * 2.4) * 1.66), '#f08a1c', '#ff9d2e'))]),
  ];
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), d = new THREE.Object3D();
  G.forEach((g, k) => { const l = S.t.filter((t) => t[2] === k); const im = new THREE.InstancedMesh(g, m, l.length); l.forEach((t, i) => { const x = t[0] / 10, z = t[1] / 10, s = t[3] / 10; d.position.set(x, alt(x, z) - .2, z); d.rotation.y = rnd() * 6; d.scale.set(s, s * (.9 + rnd() * .2), s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false; scene.add(im); });
}

/* ---------- recorrido ---------- */
const R = []; { const q = S.ruta; for (let i = 0; i < q.length - 2; i += 2) { const a = [q[i] / 10, q[i + 1] / 10], b = [q[i + 2] / 10, q[i + 3] / 10], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 2)); for (let k = 0; k < n; k++) R.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } R.push([q.at(-2) / 10, q.at(-1) / 10]); }
const D = [0]; for (let i = 1; i < R.length; i++) D.push(D[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]));
const LARGO = D.at(-1);
const idx = (s) => { s = clamp(s, 0, LARGO); let a = 0, b = D.length - 1; while (b - a > 1) { const m = (a + b) >> 1; D[m] <= s ? a = m : b = m; } return [a, (s - D[a]) / (D[b] - D[a] || 1)]; };
const enRuta = (s) => { const [i, f] = idx(s), j = Math.min(i + 1, R.length - 1); return [lerp(R[i][0], R[j][0], f), lerp(R[i][1], R[j][1], f)]; };
const suave = (s, w) => { let x = 0, z = 0; for (let k = -4; k <= 4; k++) { const p = enRuta(s + k * w / 4); x += p[0]; z += p[1]; } return [x / 9, z / 9]; };
{
  const cinta = (w, up) => { const p = [], ix = [], u = []; R.forEach((q, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, X = -dz / l * w / 2, Z = dx / l * w / 2, y = Math.max(alt(q[0] + X, q[1] + Z), alt(q[0] - X, q[1] - Z), alt(...q)) + up; p.push(q[0] + X, y, q[1] + Z, q[0] - X, y, q[1] - Z); u.push(D[i], 0, D[i], 1); if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
  const mat = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false, fog: false, ...o });
  const a = new THREE.Mesh(cinta(4.6, .35), mat('#ffffff', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), b = new THREE.Mesh(cinta(2.8, .45), mat('#0a7aff', { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const c = new THREE.Mesh(b.geometry, mat('#0a7aff', { transparent: true, opacity: .3, depthTest: false })); c.renderOrder = 5; a.renderOrder = 1; b.renderOrder = 2;
  const guia = new THREE.Mesh(cinta(.55, .07), mat('#0a7aff', { transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); guia.visible = false;
  scene.add(a, b, c, guia); var cintas = [a, b, c, guia];
}
const yo = new THREE.Group(); { const a = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 14), new THREE.MeshBasicMaterial({ color: '#0a7aff', toneMapped: false, fog: false })), b = new THREE.Mesh(new THREE.SphereGeometry(3.5, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.BackSide, toneMapped: false, fog: false })); yo.add(b, a); scene.add(yo); }

/* ---------- guion ---------- */
let ac = 0; const sPar = [0, ...S.legs.map((l) => (ac += l))].map((v) => v * LARGO / ac);
PARADAS.forEach((p, i) => { p.s = sPar[i]; p.p = enRuta(p.s); const c = p.mira ? L(...p.mira) : p.p; p.c = V(c[0], (p.base ?? alt(...c)) + (p.alto || 0), c[1]); });
const seg = (pie) => { const o = []; PARADAS.forEach((p, i) => { o.push({ par: i, d: pie ? 6 : 8, s0: p.s, s1: p.s }); if (i < PARADAS.length - 1) { const l = sPar[i + 1] - sPar[i]; o.push({ leg: i, d: pie ? l / 15 : clamp(l / 42, 9.5, 28), s0: sPar[i], s1: sPar[i + 1] }); } }); let t = 0; o.forEach((q) => { q.t = t; t += q.d; }); o.total = t; return o; };
const GUION = { aire: seg(false), pie: seg(true) };
const buscar = (m, t) => { const g = GUION[m]; t = clamp(t, 0, g.total - .001); return g.find((q) => t < q.t + q.d) || g.at(-1); };
const sDe = (q, t) => { const f = clamp((t - q.t) / q.d, 0, 1); return lerp(q.s0, q.s1, f); };

const pose = () => ({ p: V(), l: V(), fov: 50, near: 1 });
function poseVuelo(s, o) {
  const a = suave(s, 45), b = suave(s + 70, 60), c = suave(s - 70, 60); let dx = b[0] - c[0], dz = b[1] - c[1], l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const y = alt(...suave(s, 60)); o.p.set(a[0] - dx * 105, y + 78, a[1] - dz * 105); o.p.y = Math.max(o.p.y, alt(o.p.x, o.p.z) + 45); o.l.set(a[0] + dx * 38, y + 4, a[1] + dz * 38); o.fov = 50; o.near = 2; return o;
}
function poseParada(p, f, o) {
  if (p.cerradura) { const e = enRuta(p.s), y = alt(...e) + 6; o.p.set(e[0], y, e[1]); o.l.set(SP[0], 32 + 88, SP[1]); o.fov = lerp(5.4, 4.6, f) * (cam.aspect < .8 ? 1.4 : 1); o.near = 1500; return o; }
  const a = (p.az + (p.giro ?? 40) * (f - .5)) * Math.PI / 180, e = p.el * Math.PI / 180, r = p.r * (cam.aspect < .8 ? 1.45 : 1);
  o.p.set(p.c.x + Math.sin(a) * Math.cos(e) * r, p.c.y + Math.sin(e) * r, p.c.z - Math.cos(a) * Math.cos(e) * r); o.p.y = Math.max(o.p.y, alt(o.p.x, o.p.z) + 6); o.l.copy(p.c); o.fov = 50; o.near = 1; return o;
}
function posePie(q, s, f, o) {
  const a = suave(s, 5), b = suave(s + 16, 10); o.p.set(a[0], alt(...a) + 1.75, a[1]); o.l.set(b[0], alt(...b) + 2.6, b[1]); o.fov = 66; o.near = .25;
  const mira = (p, k) => { if (p.cerradura) return; const d = V().subVectors(p.sanPedro ? V(SP[0], 260, SP[1]) : p.c, o.p); d.y = clamp(d.y, -20, 26); o.l.lerp(V().copy(o.p).add(d.setLength(16)), k); };
  if (q.par != null) mira(PARADAS[q.par], q.par === PARADAS.length - 1 ? smooth(f, 0, .3) : smooth(f, 0, .25) * (1 - smooth(f, .8, 1)));
  if (q.par != null && PARADAS[q.par].cerradura) poseParada(PARADAS[q.par], f, o);
  return o;
}
const A_ = pose(), B_ = pose(), C_ = pose();
function mezcla(a, b, k, o) { o.p.lerpVectors(a.p, b.p, k); o.l.lerpVectors(a.l, b.l, k); o.fov = lerp(a.fov, b.fov, k); o.near = k < .5 ? a.near : b.near; return o; }
function poseEn(m, t, o) {
  const q = buscar(m, t), f = clamp((t - q.t) / q.d, 0, 1), s = sDe(q, t);
  if (m === 'pie') return posePie(q, s, f, o);
  if (q.par != null) return poseParada(PARADAS[q.par], f, o);
  poseVuelo(s, A_); const i = q.leg, u = t - q.t, w = q.d - u, T = 4.2, a = PARADAS[i], b = PARADAS[i + 1];
  if (u < T && !a.cerradura) { poseParada(a, 1, B_); return mezcla(B_, A_, smooth(u, 0, T), o); }
  if (w < T && !b.cerradura) { poseParada(b, 0, B_); return mezcla(A_, B_, 1 - smooth(w, 0, T), o); }
  return mezcla(A_, A_, 0, o);
}

/* ---------- controles ---------- */
let modo = 'aire', t = 0, anda = false, vel = 1, libre = false, sel = -1, salto = null;
const orb = new OrbitControls(cam, renderer.domElement);
Object.assign(orb, { enableDamping: true, dampingFactor: .08, screenSpacePanning: false, minDistance: 25, maxDistance: 2200, maxPolarAngle: 1.5, zoomToCursor: !touch, rotateSpeed: .7 });
orb.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }; orb.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
let girar = false; // arrastrar: mover (por defecto) o girar
const arrastre = (g) => { girar = g; orb.mouseButtons.LEFT = g ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; orb.mouseButtons.RIGHT = g ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; orb.touches.ONE = g ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN; document.querySelectorAll('#arr button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.g === '1') === g)); };
let yaw = 0, pit = 0; const teclas = new Set(), joy = { x: 0, y: 0 };
const mirando = V(0, 0, 0);
function aplicar(o) { cam.position.copy(o.p); cam.lookAt(o.l); mirando.copy(o.l); if (cam.fov !== o.fov || cam.near !== o.near) { cam.fov = o.fov; cam.near = o.near; cam.updateProjectionMatrix(); } }
function saltar(d = 1.3) { salto = { p: cam.position.clone(), l: mirando.clone(), fov: cam.fov, near: cam.near, k: 0, d: calm ? .01 : d, lejos: cam.near > 100 }; }
function liberar() {
  if (libre) return; pausa(); libre = true; salto = null;
  if (cam.near > 100) { poseVuelo(LARGO - 30, C_); aplicar(modo === 'pie' ? posePie({}, LARGO, 0, C_) : C_); }
  if (modo === 'aire') { const d = V().subVectors(mirando, cam.position); let k = 1; if (d.y < -.5) k = clamp((alt(mirando.x, mirando.z) - cam.position.y) / d.y, .3, 4); orb.target.copy(cam.position).addScaledVector(d, k); if (cam.fov !== 50) { cam.fov = 50; } cam.near = 2; cam.updateProjectionMatrix(); orb.enabled = true; orb.update(); }
  else { const d = V().subVectors(mirando, cam.position).normalize(); yaw = Math.atan2(-d.x, -d.z); pit = Math.asin(clamp(d.y, -1, 1)); }
  pinta();
}
function seguir() { if (!libre) return; saltar(); libre = false; orb.enabled = false; }
function play() { if (t >= GUION[modo].total - .05) t = 0; seguir(); anda = true; pinta(); }
function pausa() { anda = false; pinta(); }
function ir(i, corre) { const q = GUION[modo].find((q) => q.par === i); saltar(1.6); libre = false; orb.enabled = false; t = q.t + .01; if (corre != null) anda = corre; pinta(); }
function cambiar(m) {
  if (m === modo) return; const q = buscar(modo, t), f = (t - q.t) / q.d; let s = null;
  if (libre) { const c = modo === 'aire' ? orb.target : cam.position; s = cercano(c.x, c.z); }
  saltar(1.7); modo = m; libre = false; orb.enabled = false;
  if (s == null) { const i = GUION[m].findIndex((g) => g.par === q.par && g.leg === q.leg); t = GUION[m][i].t + f * GUION[m][i].d; } else { const g = GUION[m].find((g) => g.leg != null && s <= g.s1) || GUION[m].at(-1); t = g.t + g.d * clamp((s - g.s0) / (g.s1 - g.s0 || 1), .02, .98); }
  cintas.forEach((c, i) => { c.visible = (i < 3) === (m === 'aire'); }); pinta();
}
const cercano = (x, z) => { let b = 0, d = 1e9; R.forEach((p, i) => { const q = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (q < d) { d = q; b = i; } }); return D[b]; };
const pared = (() => { const d = ocup.getImageData(0, 0, OCC_W, OCC_H).data, o = new Uint8Array(OCC_W * OCC_H); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] > 128 ? 1 : 0;
  return (x, z) => { const i = (x - X0) | 0, j = (z - Z0) | 0; if (i < 4 || j < 4 || i > OCC_W - 5 || j > OCC_H - 5) return 1; const e = (Math.hypot((x - COL.x), (z - COL.z))); if (e < 66) return 1; return o[j * OCC_W + i]; }; })();
function camina(dt) {
  let f = joy.y, l = joy.x; if (teclas.has('w') || teclas.has('arrowup')) f += 1; if (teclas.has('s') || teclas.has('arrowdown')) f -= 1; if (teclas.has('d')) l += 1; if (teclas.has('a')) l -= 1;
  if (teclas.has('arrowleft')) yaw += dt * 1.5; if (teclas.has('arrowright')) yaw -= dt * 1.5;
  const n = Math.hypot(f, l); if (n > 1) { f /= n; l /= n; } const v = (teclas.has('shift') ? 16 : 7) * dt, dx = (-Math.sin(yaw) * f + Math.cos(yaw) * l) * v, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * l) * v, p = cam.position, en = pared(p.x, p.z);
  if (en || !pared(p.x + dx * 1.5, p.z)) p.x = clamp(p.x + dx, X0 + 6, X1 - 6); if (en || !pared(p.x, p.z + dz * 1.5)) p.z = clamp(p.z + dz, Z0 + 6, Z1 - 6);
  p.y = lerp(p.y, alt(p.x, p.z) + 1.75, 1 - Math.exp(-dt * 10)); cam.rotation.set(pit, yaw, 0, 'YXZ'); mirando.copy(V(0, 0, -16).applyEuler(cam.rotation).add(p));
}
{
  const el = renderer.domElement; let ult = null;
  el.addEventListener('pointerdown', (e) => { liberar(); $('#ayuda').classList.add('ido'); if (modo === 'pie') { ult = [e.clientX, e.clientY, e.pointerId]; el.setPointerCapture(e.pointerId); } }, true);
  el.addEventListener('pointermove', (e) => { if (modo !== 'pie' || !ult || ult[2] !== e.pointerId) return; const k = .0042 * (touch ? 1.15 : 1); yaw += (e.clientX - ult[0]) * k; pit = clamp(pit + (e.clientY - ult[1]) * k, -1.1, 1.2); ult = [e.clientX, e.clientY, e.pointerId]; });
  addEventListener('pointerup', () => { ult = null; }); addEventListener('pointercancel', () => { ult = null; });
  el.addEventListener('wheel', () => { if (modo === 'aire') liberar(); }, { passive: true, capture: true });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => { if (e.target.closest?.('input') && e.key.startsWith('Arrow')) return; const k = e.key.toLowerCase(); if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); anda ? pausa() : play(); return; } if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { teclas.add(k); if (modo === 'pie' && k !== 'shift') { e.preventDefault(); liberar(); } } });
  addEventListener('keyup', (e) => teclas.delete(e.key.toLowerCase())); addEventListener('blur', () => teclas.clear());
  const j = $('#joy'), pal = j.firstElementChild; const mv = (e) => { const r = j.getBoundingClientRect(), m = r.width / 2; let x = (e.clientX - r.left - m) / (m * .7), y = (e.clientY - r.top - m) / (m * .7); const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } joy.x = x; joy.y = -y; pal.style.transform = `translate(${x * m * .55}px,${y * m * .55}px)`; };
  j.addEventListener('pointerdown', (e) => { liberar(); $('#ayuda').classList.add('ido'); j.setPointerCapture(e.pointerId); j.act = 1; mv(e); }); j.addEventListener('pointermove', (e) => { if (j.act) mv(e); });
  for (const n of ['pointerup', 'pointercancel']) j.addEventListener(n, () => { j.act = 0; joy.x = joy.y = 0; pal.style.transform = ''; });
}

/* ---------- interfaz ---------- */
const marcas = [];
{
  const cont = $('#marcas');
  PARADAS.forEach((p, i) => { const b = document.createElement('button'); b.className = 'pin'; b.innerHTML = `<b>${i + 1}</b><span>${p.corto}</span>`; b.setAttribute('aria-label', `Ir a ${p.nombre}`); b.onclick = () => ir(i, false); cont.append(b); const q = p.pin ? L(...p.pin) : p.p; marcas.push({ el: b, v: V(q[0], alt(...q) + (p.pinAlto ?? 12), q[1]), par: i }); });
  LUGARES.forEach(([n, la, ln, h]) => { const b = document.createElement('div'); b.className = 'lug'; b.textContent = n; cont.append(b); const q = L(la, ln); marcas.push({ el: b, v: V(q[0], alt(...q) + h, q[1]) }); });
  const li = $('#paradas'); PARADAS.forEach((p, i) => { const b = document.createElement('button'); b.innerHTML = `<i>${i + 1}</i>`; b.title = p.nombre; b.setAttribute('aria-label', `${i + 1}. ${p.nombre}, ${p.hora}`); b.onclick = () => ir(i, false); li.append(b); });
}
const v3 = V();
let enc = '';
function encuadre() { // corre el centro para que la ficha no tape lo que se mira
  const w = innerWidth, h = innerHeight, k = cam.near > 100 || intro ? 'no' : w < 641 ? 'alto' : h > 520 ? 'ancho' : 'no', c = k + w + h; if (c === enc) return; enc = c;
  if (k === 'no') cam.clearViewOffset(); else if (k === 'alto') cam.setViewOffset(w, h, 0, h * .13, w, h); else cam.setViewOffset(w, h, -Math.min(150, w * .1), 0, w, h);
}
function rotulos() {
  const w = innerWidth, h = innerHeight, usados = [], lejos = cam.near > 100, max = modo === 'pie' ? 420 : 1900;
  const orden = marcas.map((m) => { v3.copy(m.v); if (modo === 'pie' && m.par != null) v3.y -= 5; const d = v3.distanceTo(cam.position); v3.project(cam); return { m, d, x: (v3.x + 1) / 2 * w, y: (1 - v3.y) / 2 * h, ok: !lejos && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 && d < (m.par == null ? max * .6 : max) }; }).sort((a, b) => (b.m.par === sel) - (a.m.par === sel) || (a.m.par == null) - (b.m.par == null) || a.d - b.d);
  for (const o of orden) { const an = (o.m.w ??= o.m.el.offsetWidth || 120); if (o.y < 92 || (modo === 'aire' && o.x > w - 80 - an / 2 && o.y < 300)) o.ok = false; if (o.ok && usados.some((u) => Math.abs(u[0] - o.x) < (u[2] + an) / 2 && Math.abs(u[1] - o.y) < 30)) o.ok = false; if (o.ok) usados.push([o.x, o.y, an]); const e = o.m.el; if (o.ok) { e.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) translate(-50%,-100%)`; } if (o.m.on !== o.ok) { e.style.visibility = o.ok ? 'visible' : 'hidden'; o.m.on = o.ok; } }
}
function pinta() {
  $('#play').innerHTML = anda ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; $('#play').setAttribute('aria-label', anda ? 'Pausar' : 'Reproducir el recorrido');
  document.querySelectorAll('#modo button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === modo)); document.body.dataset.modo = modo; document.body.classList.toggle('libre', libre);
}
const km = (m) => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
let clave = '';
function ficha() {
  const q = buscar(modo, t), tr = $('#t'); if (document.activeElement !== tr || anda) tr.value = t / GUION[modo].total * 1000; tr.style.setProperty('--f', t / GUION[modo].total * 100 + '%');
  const k = (q.par ?? 'l' + q.leg) + ''; if (k === clave) return; clave = k; sel = q.par ?? -1;
  const i = q.par ?? q.leg + 1, p = PARADAS[i], enc = q.leg != null, m = enc ? S.legs[q.leg] : 0;
  $('#hora').textContent = p.hora; $('#nom').textContent = p.nombre; $('#txt').textContent = enc ? `Caminando: ${km(m)}, unos ${Math.max(1, Math.round(m / 74))} min. ${p.camino || ''}` : p.texto; $('#est').textContent = enc ? 'Yendo a la parada ' + (i + 1) : `Parada ${i + 1} de ${PARADAS.length}`;
  document.querySelectorAll('#paradas button').forEach((b, n) => { b.classList.toggle('ya', n < i || (n === i && !enc)); b.toggleAttribute('aria-current', n === i); });
  marcas.forEach((o) => { if (o.par != null) { o.el.classList.toggle('on', o.par === i); o.w = null; } });
  $('#ant').disabled = i === 0; $('#sig').disabled = !enc && i === PARADAS.length - 1;
}
$('#play').onclick = () => anda ? pausa() : play();
$('#sig').onclick = () => { const q = buscar(modo, t); ir(Math.min(PARADAS.length - 1, (q.par ?? q.leg) + 1), anda); };
$('#ant').onclick = () => { const q = buscar(modo, t); ir(Math.max(0, q.par != null ? q.par - 1 : q.leg), anda); };
$('#vel').onclick = () => { vel = vel === 1 ? 2 : vel === 2 ? .5 : 1; $('#vel').textContent = (vel === .5 ? '½' : vel) + '×'; };
$('#t').addEventListener('input', (e) => { if (libre) seguir(); salto = null; t = e.target.value / 1000 * GUION[modo].total; });
document.querySelectorAll('#modo button').forEach((b) => { b.onclick = () => cambiar(b.dataset.m); });
document.querySelectorAll('#arr button').forEach((b) => { b.onclick = () => { liberar(); arrastre(b.dataset.g === '1'); }; });
$('#mas').onclick = () => zoom(.7); $('#menos').onclick = () => zoom(1.4);
function zoom(k) { liberar(); const d = cam.position.clone().sub(orb.target).multiplyScalar(k); if (d.length() > 25 && d.length() < 2200) cam.position.copy(orb.target).add(d); }
$('#empezar').onclick = () => { $('#intro').classList.add('ido'); saltar(2); intro = false; t = 0; anda = true; pinta(); };
$('#explorar').onclick = () => { $('#intro').classList.add('ido'); intro = false; liberar(); $('#ayuda').classList.remove('ido'); };

/* ---------- bucle ---------- */
function talla() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); marcas.forEach((m) => { m.w = null; }); }
addEventListener('resize', talla); talla();
let intro = true, ti = 0, prev = performance.now(), lentos = 0; orb.enabled = false;
const O = pose(), centro = V(150, 25, -330);
function cuadro(dt) {
  if (intro) { ti += calm ? 0 : dt; const a = 2.75 + ti * .035, r = cam.aspect < .8 ? 900 : 640; O.p.set(COL.x - 60 + Math.sin(a) * r, 330, COL.z - 40 + Math.cos(a) * r); O.l.set(COL.x - 110, 20, COL.z - 60); O.fov = 50; O.near = 2; aplicar(O); }
  else if (libre) { if (modo === 'aire') { orb.update(); orb.target.x = clamp(orb.target.x, X0, X1); orb.target.z = clamp(orb.target.z, Z0, Z1); const m = alt(cam.position.x, cam.position.z) + 3; if (cam.position.y < m) cam.position.y = m; mirando.copy(orb.target); } else camina(dt); }
  else {
    if (anda && !salto) { t += dt * vel; if (t >= GUION[modo].total) { t = GUION[modo].total - .01; pausa(); } }
    poseEn(modo, t, O);
    if (salto) { salto.k += dt / salto.d; const k = smooth(salto.k, 0, 1); if (salto.lejos || O.near > 100) { if (salto.k > .15) salto = null; } else { const s = salto; O.p.lerpVectors(s.p, O.p, k); O.p.y += Math.sin(k * Math.PI) * Math.min(120, s.p.distanceTo(O.p) * .12); O.l.lerpVectors(s.l, O.l, k); O.fov = lerp(s.fov, O.fov, k); O.near = 1; if (s.k >= 1) salto = null; } }
    aplicar(O);
  }
  const q = buscar(modo, t), p = enRuta(sDe(q, t)); yo.position.set(p[0], alt(...p) + 3, p[1]); yo.visible = modo === 'aire' && !intro && cam.near < 100; yo.scale.setScalar(clamp(cam.position.distanceTo(yo.position) / 190, .7, 4));
  $('#cerr').style.opacity = cam.near > 100 ? 1 : 0;
  v3.copy(modo === 'pie' && !intro ? cam.position : mirando); if (cam.near < 100) sombra(v3);
  cam.updateMatrixWorld(); encuadre(); ficha(); rotulos(); renderer.render(scene, cam);
}
function bucle(n) { const dt = Math.min(.08, (n - prev) / 1000); if (n - prev > 45) lentos++; else lentos = Math.max(0, lentos - 1); prev = n; if (lentos > 40 && dpr > 1) { dpr = Math.max(1, dpr - .4); renderer.setPixelRatio(dpr); talla(); lentos = 0; } cuadro(dt); requestAnimationFrame(bucle); }
estado('Bajando las fotos satelitales…'); $('#carga i').style.width = '20%';
arrastre(false); pinta();
const ok = await foto.listo;
if (ok < .5) $('#aviso').hidden = false;
document.body.classList.add('lista');
if (Q.has('prueba')) window.X = { poseEn, pose, alt, enRuta, LARGO, scene, marcas, get sel() { return sel; }, ir, cuadro, cambiar, liberar, cam, GUION, set t(v) { t = v; }, get t() { return t; }, set salto(v) { salto = v; }, get modo() { return modo; }, fuera() { intro = false; $('#intro').classList.add('ido'); }, pared, PARADAS, info: renderer.info, orb, play, get libre() { return libre; }, get anda() { return anda; } };
if (Q.has('parada')) { const i = clamp(+Q.get('parada') - 1, 0, PARADAS.length - 1); intro = false; $('#intro').classList.add('ido'); ir(i, false); salto = null; }
if (!Q.has('quieto')) requestAnimationFrame(bucle);
