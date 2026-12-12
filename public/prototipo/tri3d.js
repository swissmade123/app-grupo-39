// tri3d.js · Matemática del tiro en 3D (prueba de concepto)
//
// Junta los puntos 2D de MediaPipe vistos desde 2 o 3 móviles y saca puntos 3D.
// No usa librerías: todo es álgebra lineal pequeña (matrices de 3×3, 4×4 y 9×9).
//
// Pasos:
//  1. calibrar(): dónde está cada cámara y hacia dónde mira, usando el propio cuerpo.
//     Las articulaciones vistas a la vez por dos móviles son parejas de puntos (como si
//     fueran conos). Con muchas parejas se calcula la "matriz esencial" (algoritmo de los
//     8 puntos + RANSAC para quitar parejas malas), de ella la posición de cada cámara,
//     y luego se afina todo junto (Levenberg-Marquardt) minimizando el error en píxeles.
//  2. triangular(): para cada articulación e instante, cruza los rayos de las cámaras
//     que la ven bien (DLT). Si una vista tiene izquierda y derecha cambiadas, se corrige.
//  3. escalar(): la escala real sale de la estatura del usuario.
//
// Convenio: cámara 0 = la de referencia (lateral), en el origen y sin girar.
// Un punto X del mundo se ve en la cámara c en  Xc = R·X + t,  u = f·Xc.x/Xc.z + cx.
// Los puntos 2D van en píxeles: {x, y, v} (v = confianza de MediaPipe, 0-1).

// ---------- Álgebra básica ----------
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = a => Math.hypot(a[0], a[1], a[2]);
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const matVec = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const matMul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
const transp = A => A[0].map((_, j) => A.map(r => r[j]));
const det3 = M => dot3(M[0], cross3(M[1], M[2]));

// Valores y vectores propios de una matriz simétrica (método de Jacobi).
// Devuelve {vals, vecs} con vecs[k] = vector propio k, ordenados de menor a mayor.
function eigSym(S) {
  const n = S.length, A = S.map(r => r.slice()), V = A.map((_, i) => A.map((_, j) => (i === j ? 1 : 0)));
  for (let barrido = 0; barrido < 60; barrido++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
    }
  }
  const idx = A.map((_, i) => i).sort((i, j) => A[i][i] - A[j][j]);
  return { vals: idx.map(i => A[i][i]), vecs: idx.map(i => V.map(r => r[i])) };
}
// Vector que hace A·x ≈ 0 (mínimos cuadrados con |x| = 1): el vector propio menor de AᵀA.
function nucleo(filas) {
  const n = filas[0].length, M = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const r of filas) for (let i = 0; i < n; i++) { if (!r[i]) continue; for (let j = 0; j < n; j++) M[i][j] += r[i] * r[j]; }
  return eigSym(M).vecs[0];
}
// SVD de 3×3: M = U·diag(s)·Vᵀ, con s de mayor a menor.
function svd3(M) {
  const { vals, vecs } = eigSym(matMul(transp(M), M));
  const orden = [2, 1, 0], V = orden.map(i => vecs[i]), s = orden.map(i => Math.sqrt(Math.max(0, vals[i])));
  const u = V.map((v, k) => { const w = matVec(M, v); const nn = norm3(w); return nn > 1e-12 ? mul3(w, 1 / nn) : null; });
  if (!u[0]) u[0] = [1, 0, 0];
  if (!u[1] || Math.abs(dot3(u[0], u[1])) > 1e-6) { // vector perpendicular a u0
    const e = Math.abs(u[0][0]) < .9 ? [1, 0, 0] : [0, 1, 0]; const w = cross3(u[0], e); u[1] = mul3(w, 1 / norm3(w));
  }
  u[2] = cross3(u[0], u[1]);
  return { U: transp(u), s, V: transp(V) };
}
// Giro ↔ vector de rotación (Rodrigues): eje · ángulo.
export function rotDeVec(w) {
  const th = norm3(w);
  if (th < 1e-12) return [[1, -w[2], w[1]], [w[2], 1, -w[0]], [-w[1], w[0], 1]];
  const k = mul3(w, 1 / th), c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return [
    [c + k[0] * k[0] * C, k[0] * k[1] * C - k[2] * s, k[0] * k[2] * C + k[1] * s],
    [k[1] * k[0] * C + k[2] * s, c + k[1] * k[1] * C, k[1] * k[2] * C - k[0] * s],
    [k[2] * k[0] * C - k[1] * s, k[2] * k[1] * C + k[0] * s, c + k[2] * k[2] * C]];
}
export function vecDeRot(R) {
  const c = Math.min(1, Math.max(-1, (R[0][0] + R[1][1] + R[2][2] - 1) / 2)), th = Math.acos(c);
  const v = [R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]];
  if (th < 1e-9) return mul3(v, .5);
  if (Math.PI - th < 1e-4) { // casi 180°: eje = columna de (R+I) más larga
    const B = [0, 1, 2].map(i => [0, 1, 2].map(j => (R[i][j] + (i === j ? 1 : 0)) / 2));
    let k = B.map(r => r).sort((a, b) => norm3(b) - norm3(a))[0]; k = mul3(k, 1 / norm3(k));
    return mul3(k, th);
  }
  return mul3(v, th / (2 * Math.sin(th)));
}
// Resuelve A·x = b (Gauss con pivote).
function resolver(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// ---------- Cámaras ----------
// cam = {f, cx, cy, R, t}. De píxeles a coordenadas normalizadas (como si f = 1).
const normal = (cam, p) => [(p.x - cam.cx) / cam.f, (p.y - cam.cy) / cam.f];
export function proyectar(cam, X) {
  const c = add3(matVec(cam.R, X), cam.t);
  return { x: cam.f * c[0] / c[2] + cam.cx, y: cam.f * c[1] / c[2] + cam.cy, z: c[2] };
}
export const centroCamara = cam => mul3(matVec(transp(cam.R), cam.t), -1); // C = -Rᵀ·t
// Focal aproximada de un móvil con zoom 1x (≈ 26 mm equivalentes): f ≈ 0,75 × lado largo.
export const camaraInicial = (W, H) => ({ f: .75 * Math.max(W, H), cx: W / 2, cy: H / 2, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0], W, H });

// Triangula un punto visto desde varias cámaras: obs = [{c, x, y, w}] (w = peso).
export function triangularPunto(cams, obs) {
  const filas = [];
  for (const o of obs) {
    const cam = cams[o.c], [x, y] = normal(cam, o), R = cam.R, t = cam.t, w = o.w ?? 1;
    const P = [[...R[0], t[0]], [...R[1], t[1]], [...R[2], t[2]]];
    filas.push(P[0].map((v, i) => w * (x * P[2][i] - v)));
    filas.push(P[1].map((v, i) => w * (y * P[2][i] - v)));
  }
  const h = nucleo(filas);
  if (Math.abs(h[3]) < 1e-12) return null;
  return [h[0] / h[3], h[1] / h[3], h[2] / h[3]];
}
const errorPx = (cam, X, o) => { const p = proyectar(cam, X); return p.z <= 0 ? 1e6 : Math.hypot(p.x - o.x, p.y - o.y); };

// ---------- Matriz esencial (8 puntos + RANSAC) ----------
// pares: [{a:[x,y], b:[x,y]}] en coordenadas normalizadas de la cámara 0 (a) y la otra (b).
function esencial8(pares) {
  // Normalización de Hartley para que el sistema esté bien condicionado
  const norma = k => { let mx = 0, my = 0; pares.forEach(p => { mx += p[k][0]; my += p[k][1]; }); mx /= pares.length; my /= pares.length;
    let d = 0; pares.forEach(p => { d += Math.hypot(p[k][0] - mx, p[k][1] - my); }); const s = Math.SQRT2 / (d / pares.length || 1);
    return [[s, 0, -s * mx], [0, s, -s * my], [0, 0, 1]]; };
  const Ta = norma("a"), Tb = norma("b");
  const filas = pares.map(p => { const a = matVec(Ta, [p.a[0], p.a[1], 1]), b = matVec(Tb, [p.b[0], p.b[1], 1]);
    return [b[0] * a[0], b[0] * a[1], b[0], b[1] * a[0], b[1] * a[1], b[1], a[0], a[1], 1]; });
  const e = nucleo(filas);
  let E = [[e[0], e[1], e[2]], [e[3], e[4], e[5]], [e[6], e[7], e[8]]];
  E = matMul(matMul(transp(Tb), E), Ta);
  // Una matriz esencial tiene dos valores singulares iguales y el tercero 0
  const { U, s, V } = svd3(E), m = (s[0] + s[1]) / 2;
  return matMul(matMul(U, [[m, 0, 0], [0, m, 0], [0, 0, 0]]), transp(V));
}
// Error de Sampson (distancia aproximada a la línea epipolar), en unidades normalizadas al cuadrado.
function sampson(E, a, b) {
  const x1 = [a[0], a[1], 1], x2 = [b[0], b[1], 1], Ex1 = matVec(E, x1), Etx2 = matVec(transp(E), x2), r = dot3(x2, Ex1);
  return r * r / (Ex1[0] ** 2 + Ex1[1] ** 2 + Etx2[0] ** 2 + Etx2[1] ** 2 || 1e-300);
}
// De E salen 4 posiciones posibles de la cámara; la buena es la que deja los puntos delante de las dos.
function poseDeEsencial(E, pares) {
  let { U, V } = svd3(E);
  if (det3(U) < 0) U = U.map(r => r.map(x => -x));
  if (det3(V) < 0) V = V.map(r => r.map(x => -x));
  const W = [[0, -1, 0], [1, 0, 0], [0, 0, 1]], u3 = [U[0][2], U[1][2], U[2][2]];
  const Ra = matMul(matMul(U, W), transp(V)), Rb = matMul(matMul(U, transp(W)), transp(V));
  let mejor = null;
  for (const R of [Ra, Rb]) for (const t of [u3, mul3(u3, -1)]) {
    const cams = [{ f: 1, cx: 0, cy: 0, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] }, { f: 1, cx: 0, cy: 0, R, t }];
    let delante = 0;
    for (const p of pares) {
      const X = triangularPunto(cams, [{ c: 0, x: p.a[0], y: p.a[1] }, { c: 1, x: p.b[0], y: p.b[1] }]);
      if (X && X[2] > 0 && add3(matVec(R, X), t)[2] > 0) delante++;
    }
    if (!mejor || delante > mejor.delante) mejor = { R, t, delante };
  }
  return mejor;
}
// Generador pseudoaleatorio con semilla: la misma calibración da siempre el mismo resultado.
function azar(semilla) { let s = semilla >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Giro alrededor de un eje de la cámara (x = cabeceo, y = guiñada)
const rotX = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const rotY = a => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const skew = t => [[0, -t[2], t[1]], [t[2], 0, -t[0]], [-t[1], t[0], 0]];
// Con el giro R fijo, la dirección de t sale de un sistema lineal: t · (R·x1 × x2) = 0
function tDeR(R, nor) {
  const filas = nor.map(p => cross3(matVec(R, [p.a[0], p.a[1], 1]), [p.b[0], p.b[1], 1]));
  return nucleo(filas).slice(0, 3);
}
// Huesos que no cambian de largo: brazo, antebrazo, muslo, pierna (los dos lados) y hombros
const HUESOS_FIJOS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [11, 12]];
// Cuánto varía el largo de los huesos de un instante a otro con esta posición de cámaras
// (0 = nada). Con una posición equivocada la profundidad sale mal y los huesos "estiran".
function variacionHuesos(R, t, pares) {
  const cams = [{ f: 1, cx: 0, cy: 0, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] }, { f: 1, cx: 0, cy: 0, R, t }];
  const porInstante = new Map();
  for (const p of pares) { const clave = p.i + (p.cambio ? "c" : "n"); if (!porInstante.has(clave)) porInstante.set(clave, {}); porInstante.get(clave)[p.k] = p; }
  const largos = HUESOS_FIJOS.map(() => []);
  let delante = 0, total = 0;
  for (const [clave, pts] of porInstante) {
    // Lados cambiados o no: se queda la versión que mejor encaja
    if (clave.endsWith("c") && porInstante.has(clave.slice(0, -1) + "n")) continue;
    const X = {}; for (const k in pts) { const q = pts[k]; const P = triangularPunto(cams, [{ c: 0, x: q.na[0], y: q.na[1] }, { c: 1, x: q.nb[0], y: q.nb[1] }]); total++; if (P && P[2] > 0 && add3(matVec(R, P), t)[2] > 0) { X[k] = P; delante++; } }
    HUESOS_FIJOS.forEach(([a, b], j) => { if (X[a] && X[b]) largos[j].push(norm3(sub3(X[a], X[b]))); });
  }
  const cvs = largos.filter(l => l.length >= 5).map(l => { l.sort((x, y) => x - y); const m = l[l.length >> 1]; const q1 = l[Math.floor(l.length * .25)], q3 = l[Math.floor(l.length * .75)]; return (q3 - q1) / (m || 1e-9); });
  if (cvs.length < 3 || delante < .8 * total) return Infinity;
  cvs.sort((x, y) => x - y); return cvs[cvs.length >> 1];
}

function poseRelativa(cam0, cam1, pares, umbralPx) {
  const nor = pares.map(p => ({ a: normal(cam0, p.a), b: normal(cam1, p.b) }));
  pares.forEach((p, j) => { p.na = nor[j].a; p.nb = nor[j].b; });
  const fMed = (cam0.f + cam1.f) / 2, umbral = (umbralPx / fMed) ** 2, rnd = azar(12345);
  const cuenta = E => { let n = 0; for (const p of nor) if (sampson(E, p.a, p.b) < umbral) n++; return n; };
  const candidatos = [];
  // a) Algoritmo de los 8 puntos con RANSAC: no supone nada sobre cómo están las cámaras
  let mejor = null;
  for (let it = 0; it < 400 && nor.length >= 8; it++) {
    const muestra = new Set(); while (muestra.size < 8) muestra.add(Math.floor(rnd() * nor.length));
    const E = esencial8([...muestra].map(i => nor[i])), n = cuenta(E);
    if (!mejor || n > mejor.n) mejor = { E, n };
  }
  if (mejor && mejor.n >= 16) {
    const buenos = nor.filter(p => sampson(mejor.E, p.a, p.b) < umbral), E = esencial8(buenos);
    const pose = poseDeEsencial(E, buenos.length > 400 ? buenos.filter((_, i) => i % Math.ceil(buenos.length / 400) === 0) : buenos);
    candidatos.push({ R: pose.R, t: pose.t, n: cuenta(E), origen: "8 puntos" });
  }
  // b) Móviles casi derechos (sobre un apoyo, quizá mirando un poco hacia arriba o abajo): se
  //    prueban todos los giros alrededor del eje vertical cada 5° y cabeceos de hasta ±30°.
  //    Si el tirador casi no se mueve, el método a) puede dar una solución falsa y esta no.
  const muestra = nor.length > 600 ? nor.filter((_, i) => i % Math.ceil(nor.length / 600) === 0) : nor;
  const rejilla = [];
  for (let p0 = -20; p0 <= 20; p0 += 10) for (let p1 = -30; p1 <= 30; p1 += 10) for (let y = 0; y < 360; y += 5) {
    const R = matMul(matMul(rotX(p1 * Math.PI / 180), rotY(y * Math.PI / 180)), rotX(-p0 * Math.PI / 180));
    const t = tDeR(R, muestra), E = matMul(skew(t), R);
    let n = 0; for (const p of muestra) if (sampson(E, p.a, p.b) < umbral) n++;
    rejilla.push({ R, t, n });
  }
  rejilla.sort((a, b) => b.n - a.n);
  for (const g of rejilla.slice(0, 12)) {
    // t y -t: la buena deja los puntos delante de las dos cámaras
    const E = matMul(skew(g.t), g.R), pose = poseDeEsencial(E, muestra.filter((_, i) => i % 3 === 0));
    candidatos.push({ R: pose.R, t: pose.t, n: cuenta(E), origen: "rejilla" });
  }
  if (!candidatos.length) return null;
  // Entre los que explican casi tantos puntos como el mejor, gana el que deja los huesos con largo constante
  const nMax = Math.max(...candidatos.map(c => c.n));
  const validos = candidatos.filter(c => c.n >= .7 * nMax);
  validos.forEach(c => { c.cv = variacionHuesos(c.R, c.t, pares); });
  validos.sort((a, b) => a.cv - b.cv);
  const elegido = validos[0];
  if (!elegido || elegido.n < 16) return null;
  const E = matMul(skew(elegido.t), elegido.R);
  const indices = []; nor.forEach((p, i) => { if (sampson(E, p.a, p.b) < umbral * 2.25) indices.push(i); });
  return { R: elegido.R, t: elegido.t, indices, proporcion: indices.length / nor.length, variacion: elegido.cv, origen: elegido.origen };
}

// ---------- Afinado conjunto (Levenberg-Marquardt) ----------
// Ajusta giro, posición y focal de todas las cámaras a la vez. Los puntos 3D no son
// parámetros: en cada paso se vuelven a triangular. La cámara 0 queda fija y la distancia
// entre la 0 y la 1 vale 1 (la escala real se pone después con la estatura).
function afinar(cams, grupos, iter = 25) {
  const n = cams.length, f0 = cams.map(c => c.f);
  const empaquetar = () => { const p = [Math.log(cams[0].f)]; for (let c = 1; c < n; c++) p.push(...vecDeRot(cams[c].R), ...cams[c].t, Math.log(cams[c].f)); return p; };
  const desempaquetar = p => {
    // Si el usuario dice el zoom, la focal queda fija: con el tirador lejos, focal y distancia casi se
    // confunden (lo mismo da "cerca con gran angular" que "lejos con tele") y el ajuste se la inventaría.
    const fDe = (c, x) => (cams[c].zoom ? f0[c] : Math.exp(x));
    const out = [{ ...cams[0], f: fDe(0, p[0]) }]; let k = 1;
    for (let c = 1; c < n; c++) { const R = rotDeVec(p.slice(k, k + 3)); let t = p.slice(k + 3, k + 6); if (c === 1) t = mul3(t, 1 / (norm3(t) || 1)); out.push({ ...cams[c], R, t, f: fDe(c, p[k + 6]) }); k += 7; }
    return out;
  };
  const HUBER = 4; // píxeles: por encima, un error cuenta menos (así un punto malo no tira de todo)
  const PESO_HUESO = 60; // un hueso un 10 % más largo de lo normal pesa como 6 px de error
  const instantes = [...new Set(grupos.map(g => g.i).filter(i => i != null))];
  const residuos = p => {
    const cs = desempaquetar(p), r = [], puntos = new Map();
    for (const g of grupos) {
      const X = triangularPunto(cs, g);
      if (X && g.i != null) puntos.set(g.i + "_" + g.k, X);
      for (const o of g) { let e = X ? errorPx(cs[o.c], X, o) : 50; if (e > HUBER) e = Math.sqrt(2 * HUBER * e - HUBER * HUBER); r.push(e); }
    }
    // Huesos de largo constante. Con el tirador lejos y casi plano hay un "valle" de posiciones de
    // cámara que explican igual de bien los píxeles (más giro con menos profundidad o al revés) y el
    // ajuste puede resbalar por él hasta un ángulo falso. Lo que sí cambia por el valle es el largo
    // de los huesos: con el ángulo bueno, brazo, antebrazo, muslo… miden lo mismo en todo el tiro.
    if (puntos.size) for (const [a, b] of HUESOS_FIJOS) {
      const L = []; for (const i of instantes) { const A = puntos.get(i + "_" + a), B = puntos.get(i + "_" + b); if (A && B) L.push(norm3(sub3(A, B))); }
      if (L.length < 5) continue;
      const m = [...L].sort((x, y) => x - y)[L.length >> 1];
      for (const l of L) { let e = (l / m - 1) * PESO_HUESO; const h = HUBER * 2; if (Math.abs(e) > h) e = Math.sign(e) * Math.sqrt(2 * h * Math.abs(e) - h * h); r.push(e); }
    }
    // Focal de un móvil: 0,75 × lado largo con zoom 1x, 1,5 × con zoom 2x. Fuera de 0,55-1,7 no es
    // creíble (una focal disparatada "explica" los puntos pero deforma la profundidad), así que se frena fuerte.
    // Si se sabe el zoom (c.zoom) la focal está fija (ver arriba); si no, solo se impide que se salga de
    // lo posible (de 0,55 a 2,4 × lado largo: zoom 1x a 3x).
    cs.forEach((c, i) => { const q = Math.log(c.f / f0[i]), q0 = Math.log(c.f / (Math.max(c.W, c.H) || f0[i] / .75));
      r.push(q / .5 * 3);
      r.push(q0 < Math.log(.55) ? (Math.log(.55) - q0) * 2000 : q0 > Math.log(2.4) ? (q0 - Math.log(2.4)) * 2000 : 0); });
    return r;
  };
  let p = empaquetar(), r = residuos(p), coste = r.reduce((s, x) => s + x * x, 0), lambda = 1e-2;
  for (let it = 0; it < iter; it++) {
    const J = p.map((_, j) => { const q = p.slice(), h = 1e-6 * Math.max(1, Math.abs(p[j])); q[j] += h; const r2 = residuos(q); return r2.map((x, i) => (x - r[i]) / h); });
    const m = p.length, JtJ = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => J[i].reduce((s, x, k) => s + x * J[j][k], 0)));
    const Jtr = J.map(col => col.reduce((s, x, k) => s + x * r[k], 0));
    let mejora = false;
    for (let intento = 0; intento < 8; intento++) {
      const A = JtJ.map((row, i) => row.map((x, j) => (i === j ? x * (1 + lambda) + 1e-9 : x)));
      const d = resolver(A, Jtr.map(x => -x)); if (!d) { lambda *= 10; continue; }
      const q = p.map((x, i) => x + d[i]), rq = residuos(q), cq = rq.reduce((s, x) => s + x * x, 0);
      if (cq < coste) { p = q; r = rq; mejora = coste - cq > 1e-7 * coste; coste = cq; lambda = Math.max(1e-7, lambda / 5); break; }
      lambda *= 10;
    }
    if (!mejora) break;
  }
  return desempaquetar(p);
}

// ---------- Izquierda y derecha ----------
// MediaPipe a veces cambia los lados en una vista. Pares de puntos izquierda/derecha:
const PARES_LR = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
export const cambiarLados = lm => { const o = lm.slice(); for (const [a, b] of PARES_LR) { o[a] = lm[b]; o[b] = lm[a]; } return o; };

// Puntos fiables para calibrar: nariz, hombros, codos, muñecas, caderas, rodillas, tobillos, pies.
export const PUNTOS_CALIBRAR = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];

// ---------- Calibrar ----------
// vistas: [{W, H, fotos: [lm | null por instante]}], todas con los mismos instantes (ya sincronizadas).
// lm = 33 puntos {x, y, v} en píxeles. Devuelve {cams, errorMedio (px), usados, aviso}.
// vistas[c].zoom: 1, 2, 3… si el usuario lo sabe (fija la focal); vacío = la calcula la app.
export function calibrar(vistas, { confianza = .6, umbralPx = null } = {}) {
  const n = vistas.length;
  let cams = vistas.map(v => { const c = camaraInicial(v.W, v.H); if (v.zoom) { c.f *= v.zoom; c.zoom = v.zoom; } return c; });
  const umbral = umbralPx ?? .012 * Math.max(vistas[0].W, vistas[0].H); // ≈ 23 px en 1080p
  const T = Math.min(...vistas.map(v => v.fotos.length));
  // 1) Posición inicial de cada cámara respecto a la 0
  for (let c = 1; c < n; c++) {
    const pares = [];
    for (let i = 0; i < T; i++) {
      const A = vistas[0].fotos[i], B = vistas[c].fotos[i]; if (!A || !B) continue;
      // Si en esta vista parecen cambiados los lados, también se prueba al revés: RANSAC se queda con lo que encaje
      for (const Bx of [B, cambiarLados(B)]) for (const k of PUNTOS_CALIBRAR) {
        const a = A[k], b = Bx[k]; if (a.v >= confianza && b.v >= confianza) pares.push({ a, b, i, k, cambio: Bx !== B });
      }
    }
    if (pares.length < 40) return { cams: null, aviso: `La cámara ${c + 1} y la 1 ven a la vez muy pocos puntos del cuerpo.` };
    const rel = poseRelativa(cams[0], cams[c], pares, umbral);
    if (!rel) return { cams: null, aviso: `No se ha podido situar la cámara ${c + 1}. ¿Se ve al tirador entero en las dos?` };
    cams[c] = { ...cams[c], R: rel.R, t: rel.t };
    cams[c].buenos = rel.indices.map(i => pares[i]);
  }
  // 2) Con 3 cámaras, la 2 tiene que estar en la misma escala que la 1: se compara la
  //    profundidad de los mismos puntos triangulados con cada pareja.
  if (n > 2) {
    for (let c = 2; c < n; c++) {
      const ratios = [];
      const de1 = new Map(cams[1].buenos.filter(p => !p.cambio).map(p => [p.i + "_" + p.k, p]));
      for (const p of cams[c].buenos) {
        const q = de1.get(p.i + "_" + p.k); if (!q || p.cambio) continue;
        const X1 = triangularPunto([cams[0], cams[1]], [{ c: 0, ...q.a }, { c: 1, ...q.b }].map(o => ({ ...o, c: o.c })));
        const X2 = triangularPunto([cams[0], cams[c]].map((x, j) => x), [{ c: 0, ...p.a }, { c: 1, ...p.b }]);
        if (X1 && X2 && X1[2] > 0 && X2[2] > 0) ratios.push(X1[2] / X2[2]);
      }
      if (ratios.length < 10) return { cams: null, aviso: `La cámara ${c + 1} comparte muy pocos puntos con las otras dos.` };
      ratios.sort((a, b) => a - b); cams[c].t = mul3(cams[c].t, ratios[ratios.length >> 1]);
    }
  }
  // 3) Grupos para el afinado: cada articulación en cada instante, con las vistas que la
  //    ven bien y que han salido buenas en el paso 1 (con los lados ya corregidos).
  const buenas = cams.map(c => new Map((c.buenos || []).map(p => [p.i + "_" + p.k, p])));
  let grupos = [];
  for (let i = 0; i < T; i++) for (const k of PUNTOS_CALIBRAR) {
    const A = vistas[0].fotos[i]; if (!A || A[k].v < confianza) continue;
    const g = [{ c: 0, x: A[k].x, y: A[k].y }];
    for (let c = 1; c < n; c++) { const p = buenas[c].get(i + "_" + k); if (p) g.push({ c, x: p.b.x, y: p.b.y }); }
    if (g.length >= 2) { g.i = i; g.k = k; grupos.push(g); }
  }
  if (grupos.length > 1500) { const paso = grupos.length / 1500; grupos = Array.from({ length: 1500 }, (_, j) => grupos[Math.floor(j * paso)]); }
  cams = cams.map(({ buenos, ...c }) => c);
  cams = afinar(cams, grupos);
  // 3b) Segunda vuelta: fuera las observaciones que no encajan con las demás (una pareja
  //     puede caer cerca de su línea epipolar y estar mal; con 3 vistas se nota) y se afina otra vez.
  const limpio = umbral / 2;
  grupos = grupos.map(g => {
    let obs = g;
    for (;;) {
      const X = triangularPunto(cams, obs); if (!X) return null;
      const errs = obs.map(o => errorPx(cams[o.c], X, o)), peor = errs.indexOf(Math.max(...errs));
      if (errs[peor] <= limpio) return obs;
      if (obs.length <= 2) return null;
      obs = Object.assign(obs.filter((_, j) => j !== peor), { i: g.i, k: g.k });
    }
  }).filter(Boolean);
  cams = afinar(cams, grupos);
  // 4) Calidad: error medio al volver a proyectar (en píxeles)
  let s = 0, m = 0;
  for (const g of grupos) { const X = triangularPunto(cams, g); if (!X) continue; for (const o of g) { s += Math.min(errorPx(cams[o.c], X, o), 100); m++; } }
  const errorMedio = m ? s / m : Infinity;
  return { cams, errorMedio, usados: grupos.length, aviso: errorMedio > umbral ? "La calibración ha salido con mucho error: los ángulos 3D no son fiables." : "" };
}

// ---------- Triangular un instante ----------
// fotos: [lm | null] de cada cámara en ese instante. Devuelve 33 puntos 3D (o null) y su error.
export function triangularInstante(cams, fotos, { confianza = .5, umbralPx = 25 } = {}) {
  // Corrige izquierda/derecha en las vistas 1, 2… comparando con las demás
  const errorTotal = ff => { let s = 0, m = 0; for (const k of PUNTOS_CALIBRAR) { const obs = obsDe(ff, k, confianza); if (obs.length < 2) continue; const X = triangularPunto(cams, obs); if (!X) continue; for (const o of obs) { s += Math.min(errorPx(cams[o.c], X, o), 200); m++; } } return m ? s / m : Infinity; };
  // Se prueban todas las combinaciones (con 3 cámaras son 4) y gana la que mejor encaja.
  // Cada cambio "cuesta" un 25 % para no cambiar lados sin motivo claro.
  let f = fotos.slice();
  if (fotos.filter(Boolean).length >= 2) {
    let mejor = null;
    for (let m = 0; m < 1 << (fotos.length - 1); m++) {
      const alt = fotos.map((lm, c) => (lm && c > 0 && (m >> (c - 1)) & 1 ? cambiarLados(lm) : lm));
      let cambios = 0; for (let c = 1; c < fotos.length; c++) if (fotos[c] && (m >> (c - 1)) & 1) cambios++;
      if (cambios < [...Array(fotos.length - 1)].filter((_, c) => (m >> c) & 1).length) continue; // cambiar una vista vacía no aporta
      const e = errorTotal(alt) * (1 + .25 * cambios);
      if (!mejor || e < mejor.e) mejor = { e, alt };
    }
    f = mejor.alt;
  }
  const puntos = [], errores = [];
  for (let k = 0; k < 33; k++) {
    let obs = obsDe(f, k, confianza);
    let X = obs.length >= 2 ? triangularPunto(cams, obs) : null, e = X ? Math.max(...obs.map(o => errorPx(cams[o.c], X, o))) : Infinity;
    // Con 3 vistas, si una no encaja se quita la peor y se vuelve a cruzar
    while (X && e > umbralPx && obs.length > 2) {
      const peor = obs.reduce((a, o) => (errorPx(cams[o.c], X, o) > errorPx(cams[a.c], X, a) ? o : a));
      obs = obs.filter(o => o !== peor); X = triangularPunto(cams, obs); e = X ? Math.max(...obs.map(o => errorPx(cams[o.c], X, o))) : Infinity;
    }
    const ok = X && e <= umbralPx;
    puntos.push(ok ? X : null); errores.push(ok ? e : null);
  }
  return { puntos, errores, fotos: f };
}
function obsDe(fotos, k, confianza) {
  const obs = [];
  fotos.forEach((lm, c) => { if (lm && lm[k] && lm[k].v >= confianza) obs.push({ c, x: lm[k].x, y: lm[k].y, w: .5 + lm[k].v }); });
  return obs;
}

// ---------- Escala real y orientación ----------
// Vertical: de los tobillos a los hombros, de mediana a lo largo de todos los instantes.
// Escala: de la nariz a los tobillos hay ≈ 0,865 × la estatura (dato antropométrico aproximado;
// solo afecta a distancias, nunca a ángulos). Devuelve una función que pasa un punto a metros,
// con el eje Y hacia arriba y el suelo en Y = 0.
export function marcoReal(instantes, estaturaM) {
  const mid = (P, a, b) => (P[a] && P[b] ? mul3(add3(P[a], P[b]), .5) : null);
  const ups = [], alturas = [];
  for (const P of instantes) {
    const tob = mid(P, 27, 28), hom = mid(P, 11, 12);
    if (tob && hom) { const u = sub3(hom, tob); ups.push(mul3(u, 1 / norm3(u))); }
  }
  if (!ups.length) return null;
  const med = k => { const a = ups.map(u => u[k]).sort((x, y) => x - y); return a[a.length >> 1]; };
  let up = [med(0), med(1), med(2)]; up = mul3(up, 1 / norm3(up));
  for (const P of instantes) { const tob = mid(P, 27, 28); if (tob && P[0]) alturas.push(dot3(sub3(P[0], tob), up)); }
  alturas.sort((a, b) => a - b);
  const alto = alturas[Math.floor(alturas.length * .9)] || 1; // casi de pie (no el salto ni la flexión)
  const escala = estaturaM * .865 / alto;
  // Suelo: lo más bajo de los tobillos y pies
  const bajos = [];
  for (const P of instantes) for (const k of [27, 28, 29, 30, 31, 32]) if (P[k]) bajos.push(dot3(P[k], up));
  bajos.sort((a, b) => a - b); const suelo = bajos[Math.floor(bajos.length * .05)] ?? 0;
  // Ejes: Y = arriba; Z = hacia donde mira la cámara 0, aplanado en el suelo; X = derecha de la
  // imagen de la cámara 0. Así, mirando por Z se ve lo mismo que en el vídeo lateral.
  let fwd = [0, 0, 1]; fwd = sub3(fwd, mul3(up, dot3(fwd, up))); fwd = mul3(fwd, 1 / (norm3(fwd) || 1));
  const lat = cross3(fwd, up);
  return {
    up, escala,
    aMetros: X => { if (!X) return null; const d = [dot3(X, lat), dot3(X, up) - suelo, dot3(X, fwd)]; return mul3(d, escala); },
  };
}

// ---------- Suavizado en el tiempo ----------
// Mediana de 5 instantes para cada coordenada: quita los saltos de un solo fotograma (un punto
// mal detectado en una vista) sin redondear los picos de verdad como haría una media.
export function suavizar(instantes, ancho = 2) {
  return instantes.map((P, i) => P.map((X, k) => {
    const vecinos = []; for (let j = i - ancho; j <= i + ancho; j++) { const Y = instantes[j]?.[k]; if (Y) vecinos.push(Y); }
    if (!X && vecinos.length < 3) return null;
    if (vecinos.length < 3) return X;
    return [0, 1, 2].map(d => { const v = vecinos.map(Y => Y[d]).sort((a, b) => a - b); return v[v.length >> 1]; });
  }));
}

// ---------- Sincronía por el movimiento ----------
// Si no se puede leer el sonido, los vídeos se alinean por el propio movimiento: la altura de
// la muñeca más alta respecto a la nariz, medida en "troncos" (hombros-caderas) para que no
// dependa de la distancia ni del zoom. Sube y baja igual en todas las cámaras (todas están
// derechas), así que basta buscar el desfase con el que las dos curvas se parecen más.
export function senalMovimiento(lm) {
  if (!lm) return null;
  const hom = [(lm[11].x + lm[12].x) / 2, (lm[11].y + lm[12].y) / 2], cad = [(lm[23].x + lm[24].x) / 2, (lm[23].y + lm[24].y) / 2];
  const tronco = Math.hypot(hom[0] - cad[0], hom[1] - cad[1]);
  if (tronco < 5) return null;
  return (lm[0].y - Math.min(lm[15].y, lm[16].y)) / tronco;
}
// a, b: señales muestreadas cada "paso" segundos en el reloj de su propio vídeo (null = no se ve).
// Devuelve el desfase d (en s) tal que el instante t del vídeo A es el t + d del vídeo B,
// y la correlación (1 = curvas idénticas). Se buscan desfases de hasta ±maxDesfase s.
export function desfasePorMovimiento(a, b, paso, { maxDesfase = 30, minSolape = 4 } = {}) {
  const corr = k => { // correlación de Pearson con el vídeo B adelantado k muestras
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i + k]; if (x == null || y == null) continue; n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; }
    if (n < minSolape / paso) return -2;
    const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
    return va > 1e-9 && vb > 1e-9 ? (sab - sa * sb / n) / Math.sqrt(va * vb) : -2;
  };
  const K = Math.round(maxDesfase / paso); let mejor = { k: 0, c: -2 };
  for (let k = -K; k <= K; k++) { const c = corr(k); if (c > mejor.c) mejor = { k, c }; }
  // Afinado entre muestras con una parábola por los tres mejores puntos
  const c0 = corr(mejor.k - 1), c2 = corr(mejor.k + 1); let fino = 0;
  if (c0 > -2 && c2 > -2) { const den = c0 - 2 * mejor.c + c2; if (den < 0) fino = Math.max(-.5, Math.min(.5, .5 * (c0 - c2) / den)); }
  return { desfase: (mejor.k + fino) * paso, corr: mejor.c };
}

// ---------- Ángulos ----------
export function angulo(a, b, c) { // en b, grados
  if (!a || !b || !c) return null;
  const u = sub3(a, b), v = sub3(c, b), d = dot3(u, v) / (norm3(u) * norm3(v));
  return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
}
export const util = { sub3, add3, mul3, dot3, norm3, cross3, matVec, matMul, transp, svd3, eigSym };
