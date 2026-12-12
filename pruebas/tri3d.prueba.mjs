// Prueba de la matemática 3D con un tirador sintético visto por 2 o 3 cámaras virtuales.
// Uso: node pruebas/tri3d.prueba.mjs [2|3]
// Se inventa un cuerpo que se mueve (camina, levanta los brazos y tira), se proyecta en
// cada cámara con ruido de píxeles, puntos falsos y lados cambiados (como hace MediaPipe a
// veces), y se comprueba si calibrar() y triangularInstante() recuperan las cámaras y los ángulos.
import { suavizar, calibrar, triangularInstante, marcoReal, angulo, proyectar, centroCamara, util } from "../public/prototipo/tri3d.js";
const { sub3, add3, mul3, norm3, cross3, dot3, matVec } = util;
const NCAM = +(process.argv[2] || 3);
let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

// Cámaras: a 4,5 m del centro, a 1 m de altura, mirando al tirador. Y hacia arriba en el mundo.
function camara(azimutGrados, W = 1920, H = 1080, f = 1450) {
  const a = azimutGrados * Math.PI / 180, C = [4.5 * Math.sin(a), 1.0, 4.5 * Math.cos(a)], target = [0, 1.0, 0];
  const z = mul3(sub3(target, C), 1 / norm3(sub3(target, C))); let x = cross3(z, [0, 1, 0]); x = mul3(x, 1 / norm3(x)); const y = cross3(z, x);
  const R = [x, y, z]; return { f, cx: W / 2, cy: H / 2, R, t: mul3(matVec(R, C), -1), W, H };
}
// El tiro va hacia +Z (canasta). Lateral en +X (azimut 90), frontal-diagonal a -30, trasera a -150.
const verdad = [camara(90), camara(-30, 1920, 1080, 1380), camara(-150, 1920, 1080, 1520)].slice(0, NCAM);

// Cuerpo: 33 puntos de MediaPipe, en metros.
function cuerpo({ px, pz, yaw, brazoD, codoD, brazoI, rodilla }) {
  const ry = v => [v[0] * Math.cos(yaw) + v[2] * Math.sin(yaw), v[1], -v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw)];
  const P = new Array(33);
  const baja = .45 * (1 - Math.cos(rodilla)) * .5; // cuánto baja la cadera al flexionar
  const put = (k, v) => { P[k] = add3(ry(v), [px, 0, pz]); };
  // lado derecho = x negativo en el cuerpo (mirando a +Z)
  for (const [k, sx] of [[23, -1], [24, 1]]) put(k, [ -sx * -.1, .95 - baja, 0]);
  for (const [k, sx] of [[25, -1], [26, 1]]) put(k, [sx * .1, .5 - baja * .3, .45 * Math.sin(rodilla) * .5]);
  for (const [k, sx] of [[27, -1], [28, 1]]) put(k, [sx * .1, .08, 0]);
  for (const [k, sx] of [[29, -1], [30, 1]]) put(k, [sx * .1, .04, -.06]);
  for (const [k, sx] of [[31, -1], [32, 1]]) put(k, [sx * .1, .02, .16]);
  const yh = 1.45 - baja;
  for (const [k, sx] of [[11, 1], [12, -1]]) put(k, [sx * .2, yh, 0]);
  const brazo = (sx, a, e) => { // a: elevación en el plano sagital; e: flexión del codo (0 = recto)
    const sh = [sx * .2, yh, 0], dir = [0, -Math.cos(a), Math.sin(a)];
    const el = add3(sh, mul3(dir, .3)); const b = a + e, dir2 = [0, -Math.cos(b), Math.sin(b)]; const wr = add3(el, mul3(dir2, .27));
    return [sh, el, wr, dir2];
  };
  const [, elI, wrI, dI] = brazo(1, brazoI, .3), [, elD, wrD, dD] = brazo(-1, brazoD, codoD);
  put(13, elI); put(14, elD); put(15, wrI); put(16, wrD);
  for (const [k, w, d] of [[17, wrI, dI], [19, wrI, dI], [21, wrI, dI]]) put(k, add3(w, add3(mul3(d, .08), [(k - 19) * .015, 0, 0])));
  for (const [k, w, d] of [[18, wrD, dD], [20, wrD, dD], [22, wrD, dD]]) put(k, add3(w, add3(mul3(d, .08), [(k - 20) * .015, 0, 0])));
  put(0, [0, 1.62 - baja, .1]);
  for (const [k, x] of [[1, .02], [2, .035], [3, .05], [4, -.02], [5, -.035], [6, -.05]]) put(k, [x, 1.66 - baja, .08]);
  put(7, [.075, 1.63 - baja, 0]); put(8, [-.075, 1.63 - baja, 0]); put(9, [.025, 1.57 - baja, .09]); put(10, [-.025, 1.57 - baja, .09]);
  return P;
}
// Movimiento: 12 s paseando y levantando brazos (calibración) + 1 tiro.
const estados = [];
for (let i = 0; i < 120; i++) { const t = i / 10; estados.push({ px: .8 * Math.sin(t * .7), pz: .6 * Math.sin(t * .45 + 1), yaw: .5 * Math.sin(t * .3), brazoD: 1.5 + 1.4 * Math.sin(t * 1.3), codoD: .4 + .3 * Math.sin(t), brazoI: 1.2 + 1.2 * Math.sin(t * 1.1 + 2), rodilla: .6 + .5 * Math.sin(t * 2) }); }
const tiro = [];
for (let i = 0; i < 40; i++) { const u = i / 39; tiro.push({ px: 0, pz: 0, yaw: 0, brazoD: .5 + 2.3 * u, codoD: u < .7 ? 1.6 : 1.6 * (1 - (u - .7) / .3), brazoI: .5 + 2 * u, rodilla: u < .4 ? 1.2 * Math.sin(u / .4 * Math.PI / 2) : 1.2 * Math.max(0, 1 - (u - .4) / .4) }); }

function verFoto(cam, P, c) {
  if (rnd() < .03) return null; // MediaPipe no encuentra a nadie
  let lm = P.map(X => { const p = proyectar(cam, X); return { x: p.x + 1.5 * gauss(), y: p.y + 1.5 * gauss(), v: .6 + .4 * rnd() }; });
  lm = lm.map(q => (rnd() < .02 ? { x: q.x + 80 * gauss(), y: q.y + 80 * gauss(), v: .9 } : q)); // puntos falsos
  if (c > 0 && rnd() < .05) { const o = lm.slice(); for (const [a, b] of [[11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28], [31, 32], [29, 30], [17, 18], [19, 20], [21, 22], [1, 4], [2, 5], [3, 6], [7, 8], [9, 10]]) { o[a] = lm[b]; o[b] = lm[a]; } lm = o; lm.cambiada = true; }
  return lm;
}
const fotosDe = lista => verdad.map((cam, c) => lista.map(st => verFoto(cam, cuerpo(st), c)));
const calib = fotosDe(estados.concat(tiro));
const t0 = Date.now();
const res = calibrar(verdad.map((c, i) => ({ W: c.W, H: c.H, fotos: calib[i] })));
console.log(`Cámaras: ${NCAM} · calibrado en ${Date.now() - t0} ms · ${res.usados} grupos · error medio ${res.errorMedio?.toFixed(2)} px ${res.aviso}`);
if (!res.cams) process.exit(1);
// Comparar: ángulo entre cámaras visto desde el tirador y focales
const C = res.cams.map(centroCamara), Cv = verdad.map(centroCamara);
const angEntre = (Cs, a, b, o) => angulo(Cs[a], o, Cs[b]);
// Centro del tirador en cada sistema: triangular la cadera del primer instante del tiro
const ft = fotosDe([tiro[0]]).map(f => f[0]);
const tri0 = triangularInstante(res.cams, ft).puntos[23];
for (let a = 0; a < NCAM; a++) for (let b = a + 1; b < NCAM; b++) console.log(`  ángulo cámara ${a + 1}-${b + 1} visto desde la cadera: real ${angEntre(Cv, a, b, [ -(-.1), .95, 0].map((x, i) => i === 1 ? 0.95 : x)).toFixed(1)}° · calculado ${angEntre(C, a, b, tri0).toFixed(1)}°`);
res.cams.forEach((c, i) => console.log(`  focal cámara ${i + 1}: real ${verdad[i].f} · calculada ${c.f.toFixed(0)}`));
// Tiro: ángulos 3D frente a los reales
const fotosTiro = fotosDe(tiro);
const inst = tiro.map((_, i) => triangularInstante(res.cams, fotosTiro.map(f => f[i])));
const marco = marcoReal(inst.map(x => x.puntos), 1.80);
const suaves = suavizar(inst.map(x => x.puntos));
let eC = [], eR = [], huecos = 0;
tiro.forEach((st, i) => {
  const P = cuerpo(st), Q = suaves[i].map(marco.aMetros);
  const cR = angulo(P[12], P[14], P[16]), cC = angulo(Q[12], Q[14], Q[16]);
  const rR = angulo(P[24], P[26], P[28]), rC = angulo(Q[24], Q[26], Q[28]);
  if (cC == null || rC == null) { huecos++; return; }
  eC.push(Math.abs(cR - cC)); eR.push(Math.abs(rR - rC));
});
const resumen = a => { a = a.slice().sort((x, y) => x - y); return `media ${(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1)}°, peor ${a.at(-1).toFixed(1)}°`; };
console.log(`  (con mediana de 5 instantes)\n  codo derecho 3D: error ${resumen(eC)} · rodilla derecha 3D: error ${resumen(eR)} · instantes sin ángulo: ${huecos}/${tiro.length}`);
const Pm = inst[0].puntos.map(marco.aMetros);
console.log(`  altura de la nariz al empezar el tiro: ${Pm[0][1].toFixed(2)} m (real ${cuerpo(tiro[0])[0][1].toFixed(2)} m)`);

// Sincronía por el movimiento: el vídeo de la cámara 2 empieza 3,27 s más tarde
{
  const { senalMovimiento, desfasePorMovimiento } = await import("../public/prototipo/tri3d.js");
  // movimiento sin repetirse: estados al azar cada medio segundo (pasear, brazos) + el tiro
  const azarosos = Array.from({ length: 30 }, () => ({ px: rnd() - .5, pz: rnd() - .5, yaw: rnd() - .5, brazoD: 3 * rnd(), codoD: rnd(), brazoI: 3 * rnd(), rodilla: rnd() }));
  const lentos = []; azarosos.forEach((A, i) => { const B = azarosos[i + 1] || A; for (let j = 0; j < 5; j++) { const o = {}; for (const k in A) o[k] = A[k] + (B[k] - A[k]) * j / 5; lentos.push(o); } });
  const todo = lentos.concat(tiro, lentos.slice(0, 50)), dur = todo.length / 10, real = 3.27;
  const estadoEn = t => { const x = Math.max(0, Math.min(todo.length - 1.001, t * 10)), i = Math.floor(x), u = x - i, A = todo[i], B = todo[i + 1]; const o = {}; for (const k in A) o[k] = A[k] + (B[k] - A[k]) * u; return o; };
  const serie = (c, inicio) => { const r = []; for (let t = 0; t + inicio < dur; t += .1) r.push(senalMovimiento(verFoto(verdad[c], cuerpo(estadoEn(t + inicio)), c))); return r; };
  const r = desfasePorMovimiento(serie(0, 0), serie(1, real), .1);
  console.log(`  sincronía por movimiento: real ${(-real).toFixed(3)} s · calculado ${r.desfase.toFixed(3)} s · correlación ${r.corr.toFixed(2)}`);
}
