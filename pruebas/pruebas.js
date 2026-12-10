// Pruebas de la lógica de RETABLO (sin navegador). Uso: npm run build && npm test
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");
const RAIZ = path.join(__dirname, "..");
const archivos = fs.readdirSync(path.join(RAIZ, "js")).filter(f => /^(0\d|2\d)_.*\.js$/.test(f)).sort();
const R = vm.runInThisContext(archivos.map(f => fs.readFileSync(path.join(RAIZ, "js", f), "utf8")).join("\n") + "\nRetablo;");

let hechas = 0, fallos = 0;
const contar = m => { let n = 0; for (let i = 0; i < m.u.length; i++) if (m.u[i] >>> 24) n++; return n; };
const prueba = (nombre, f) => { try { f(); hechas++; console.log("  ok  " + nombre); } catch (e) { fallos++; console.log("FALLO " + nombre + "\n      " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join("\n      ") : e)); } };
const ok = (c, m = "condición falsa") => { if (!c) throw new Error(m); };
const corto = v => { const t = JSON.stringify(v) ?? String(v); return t.length > 160 ? t.slice(0, 160) + "…" : t; };
const igual = (a, b, m = "") => { if (a !== b) throw new Error(`${m} esperado ${corto(b)}, obtenido ${corto(a)}`); };
const cerca = (a, b, tol, m = "") => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${m} esperado ≈${b} (±${tol}), obtenido ${a}`); };
const lanza = (f, m = "debía lanzar un error") => { let l = false; try { f(); } catch { l = true; } if (!l) throw new Error(m); };
const azar = (() => { let s = 12345; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
const mapaAzar = (w, h, densidad = 0.5) => { const m = R.crearMapa(w, h); for (let i = 0; i < m.u.length; i++) if (azar() < densidad) m.u[i] = R.rgba(azar() * 256, azar() * 256, azar() * 256, azar() < 0.8 ? 255 : 1 + azar() * 254); return m; };
const maniqui = (arma = "espada", extra = {}) => R.crearManiqui({ id: "p", nombre: "P", w: 96, h: 64, alto: 48, proporcion: "chibi", peinado: "coleta", mangas: "cortas", pantalon: "largo", arma, ...extra });
const leerZip = bytes => {
  // Lector mínimo de ZIP para validar el escritor: recorre el directorio central.
  const b = Buffer.from(bytes), fin = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), n = b.readUInt16LE(fin + 10), r = {};
  let o = b.readUInt32LE(fin + 16);
  for (let i = 0; i < n; i++) {
    igual(b.readUInt32LE(o), 0x02014b50, "firma del directorio");
    const metodo = b.readUInt16LE(o + 10), crc = b.readUInt32LE(o + 16), tc = b.readUInt32LE(o + 20), tu = b.readUInt32LE(o + 24), ln = b.readUInt16LE(o + 28), le = b.readUInt16LE(o + 30), lc = b.readUInt16LE(o + 32), local = b.readUInt32LE(o + 42);
    const nombre = b.slice(o + 46, o + 46 + ln).toString("utf8");
    igual(b.readUInt32LE(local), 0x04034b50, "firma local");
    const inicio = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), cuerpo = b.slice(inicio, inicio + tc);
    const datos = metodo === 8 ? zlib.inflateRawSync(cuerpo) : cuerpo;
    igual(datos.length, tu, "tamaño de " + nombre); igual(R.crc32(new Uint8Array(datos)), crc, "CRC de " + nombre);
    r[nombre] = new Uint8Array(datos); o += 46 + ln + le + lc;
  }
  return r;
};

console.log("Núcleo y códec");
prueba("colores hex ⇄ entero", () => {
  igual(R.colorAHex(R.hexAColor("#1a2B3c")), "#1a2b3c"); igual(R.colorAHex(R.hexAColor("#abc")), "#aabbcc");
  igual(R.colorAHex(R.hexAColor("#11223380"), true), "#11223380"); igual(R.hexAColor("nada", 7), 7);
});
prueba("deflate propio lo abre zlib, y el inflate propio abre lo de zlib", () => {
  for (const n of [0, 1, 5, 300, 70000]) {
    const d = new Uint8Array(n); for (let i = 0; i < n; i++) d[i] = i % 7 === 0 ? azar() * 256 : (i >> 3) & 255;
    ok(Buffer.compare(zlib.inflateRawSync(Buffer.from(R.deflate(d))), Buffer.from(d)) === 0, "deflate n=" + n);
    for (const nivel of [0, 1, 9]) ok(Buffer.compare(Buffer.from(R.inflate(new Uint8Array(zlib.deflateRawSync(Buffer.from(d), { level: nivel })))), Buffer.from(d)) === 0, `inflate n=${n} nivel=${nivel}`);
  }
});
prueba("PNG: ida y vuelta exacta, también con semitransparencias", () => {
  for (const [w, h] of [[1, 1], [7, 3], [64, 64], [200, 150]]) { const m = mapaAzar(w, h), v = R.decodificarPng(R.codificarPng(m)); igual(v.w, w); igual(v.h, h); ok(Buffer.compare(Buffer.from(m.d), Buffer.from(v.d)) === 0, `${w}×${h}`); }
});
prueba("PNG: lee archivos con filtros, paleta, grises y 16 bits", () => {
  const trozo = (tipo, datos) => { const b = Buffer.alloc(12 + datos.length); b.writeUInt32BE(datos.length, 0); b.write(tipo, 4, "latin1"); Buffer.from(datos).copy(b, 8); b.writeUInt32BE(R.crc32(new Uint8Array(b.slice(4, 8 + datos.length))), 8 + datos.length); return b; };
  const hacer = (w, h, prof, tipo, filas, extra = []) => { const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = prof; ih[9] = tipo; return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", ih), ...extra, trozo("IDAT", zlib.deflateSync(Buffer.from(filas))), trozo("IEND", [])])); };
  // RGB de 8 bits con los cinco filtros (se aplican a mano sobre datos conocidos).
  const w = 5, h = 5, crudo = []; const px = (x, y) => [x * 40, y * 50, (x + y) * 20];
  for (let y = 0; y < h; y++) { const fila = []; for (let x = 0; x < w; x++) fila.push(...px(x, y)); const previa = y ? crudo[y - 1] : new Array(w * 3).fill(0); crudo.push(fila); }
  const filtrada = [];
  crudo.forEach((fila, y) => { const f = y % 5, previa = y ? crudo[y - 1] : new Array(w * 3).fill(0); filtrada.push(f); fila.forEach((v, i) => { const a = i >= 3 ? fila[i - 3] : 0, b = previa[i], c = i >= 3 ? previa[i - 3] : 0; const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c), paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; filtrada.push((v - [0, a, b, (a + b) >> 1, paeth][f]) & 255); }); });
  const m = R.decodificarPng(hacer(w, h, 8, 2, filtrada));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) igual(R.leer(m, x, y), R.rgba(...px(x, y)), `rgb ${x},${y}`);
  // Paleta de 2 bits con transparencia.
  const pal = R.decodificarPng(hacer(4, 1, 2, 3, [0, 0b00011011], [trozo("PLTE", [255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9]), trozo("tRNS", [255, 128, 0])]));
  igual(R.leer(pal, 0, 0), R.rgba(255, 0, 0)); igual(R.leer(pal, 1, 0), R.rgba(0, 255, 0, 128)); igual(R.leer(pal, 2, 0), R.rgba(0, 0, 255, 0)); igual(R.leer(pal, 3, 0), R.rgba(9, 9, 9));
  // Gris con alfa de 8 bits y RGBA de 16 bits.
  igual(R.leer(R.decodificarPng(hacer(1, 1, 8, 4, [0, 100, 200])), 0, 0), R.rgba(100, 100, 100, 200));
  igual(R.leer(R.decodificarPng(hacer(1, 1, 16, 6, [0, 10, 99, 20, 99, 30, 99, 255, 255])), 0, 0), R.rgba(10, 20, 30, 255));
  lanza(() => R.decodificarPng(new Uint8Array([1, 2, 3])));
});
prueba("base64 y URL de datos", () => {
  for (const n of [0, 1, 2, 3, 4, 1000]) { const d = new Uint8Array(n).map(() => azar() * 256); igual(R.aBase64(d), Buffer.from(d).toString("base64")); ok(Buffer.compare(Buffer.from(R.deBase64(R.aBase64(d))), Buffer.from(d)) === 0); }
  const m = mapaAzar(9, 5); ok(R.mapasIguales(R.urlAMapa(R.mapaAUrl(m)), m)); igual(R.urlAMapa("data:image/png;base64,AAAA"), null); igual(R.urlAMapa(42), null);
});
prueba("ZIP legible con nombres UTF-8 y carpetas", () => {
  const z = leerZip(R.crearZip([{ ruta: "img/sv_actors/ñu.png", bytes: R.codificarPng(mapaAzar(20, 20)) }, { ruta: "a.json", bytes: R.textoABytes("{\"a\":1}".repeat(50)) }, { ruta: "vacio.txt", bytes: new Uint8Array(0) }]));
  igual(Object.keys(z).join(), "img/sv_actors/ñu.png,a.json,vacio.txt"); igual(R.bytesATexto(z["a.json"]), "{\"a\":1}".repeat(50));
});
prueba("dibujo: línea, rectángulo, relleno, espejo y caja", () => {
  const m = R.crearMapa(8, 8), c = R.rgba(255, 0, 0);
  R.linea(m, 0, 0, 7, 7, c); for (let i = 0; i < 8; i++) igual(R.leer(m, i, i), c);
  R.rectangulo(m, 1, 5, 3, 7, c); igual(R.leer(m, 2, 6), 0); igual(R.leer(m, 1, 7), c);
  igual(R.rellenar(m, 2, 6, R.rgba(0, 255, 0)).length, 1);
  const l = R.crearMapa(4, 2); R.poner(l, 0, 0, c); igual(R.leer(R.espejoH(l), 3, 0), c); igual(R.leer(R.espejoV(l), 0, 1), c);
  const caja = R.calcularCaja(l); igual(JSON.stringify(caja), JSON.stringify({ x: 0, y: 0, w: 1, h: 1 })); igual(R.calcularCaja(R.crearMapa(3, 3)), null);
  const lim = R.crearMapa(6, 6); igual(R.rellenar(lim, 0, 0, c, { x: 0, y: 0, w: 2, h: 2 }).length, 4);
});
prueba("giro: 0° es idéntico y 90° es exacto", () => {
  const src = mapaAzar(12, 12, 0.6), a = R.crearMapa(12, 12);
  R.estamparGirado(a, src, 6, 6, 6, 6, 0); ok(R.mapasIguales(a, src) || [...a.u].every((v, i) => (v >>> 24) === (src.u[i] >>> 24)), "0°");
  const opaco = R.crearMapa(12, 12); for (let i = 0; i < opaco.u.length; i++) opaco.u[i] = R.rgba(i, i * 3, 7);
  const b = R.crearMapa(12, 12); R.estamparGirado(b, opaco, 6, 6, 6, 6, 90);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) igual(R.leer(b, 11 - y, x), R.leer(opaco, x, y), `90° ${x},${y}`);
  const d = R.crearMapa(12, 12); R.estamparGirado(d, opaco, 6, 6, 6, 6, 360); ok(R.mapasIguales(d, opaco), "360°");
});

console.log("Proyecto");
prueba("guardar y abrir conserva píxeles, datos y propiedades desconocidas", () => {
  const p = R.crearProyecto("juego"), pj = maniqui(); R.aplicarTodasLasPlantillas(pj, "espada"); p.personajes.push(pj);
  p.cosaAjena = { a: [1, 2, { b: "x" }] }; pj.notaAjena = "hola"; pj.animaciones[0].extra = 5; pj.esqueleto.huesos[0].peso = 3; p.mapas.push(R.crearMapaJuego(p, "m", 4, 3)); p.mapas[0].cosaDeMapa = 7; p.datos.actores.push({ id: 1, nombre: "A", personaje: "p" });
  const texto = R.escribirProyecto(p), v = R.leerProyecto(texto);
  igual(v.formato, "retablo-proyecto"); igual(v.version, 1); igual(JSON.stringify(v.cosaAjena), JSON.stringify(p.cosaAjena)); igual(v.personajes[0].notaAjena, "hola");
  igual(v.personajes[0].animaciones[0].extra, 5); igual(v.personajes[0].esqueleto.huesos[0].peso, 3); igual(v.mapas[0].formato, "tesela-map"); igual(v.datos.actores[0].personaje, "p");
  for (const [h, pz] of Object.entries(pj.piezas)) for (const [k, m] of Object.entries(pz.capas)) ok(R.mapasIguales(v.personajes[0].piezas[h].capas[k], m), `pieza ${h}/${k}`);
  igual(R.escribirProyecto(v), texto, "segunda escritura idéntica");
  ok(/"imagen"|data:image\/png;base64,/.test(texto), "las imágenes van como URL de datos PNG");
});
prueba("rechaza lo que no es un proyecto y completa lo que falta", () => {
  lanza(() => R.leerProyecto("{")); lanza(() => R.leerProyecto("[]")); lanza(() => R.leerProyecto("{\"formato\":\"tesela-map\"}"));
  const v = R.leerProyecto("{\"formato\":\"retablo-proyecto\",\"personajes\":[{\"nombre\":\"Ñu\"},7]}");
  igual(v.personajes.length, 1); igual(v.personajes[0].capas.length, 1); igual(v.personajes[0].variantes[0].id, "base"); ok(Array.isArray(v.datos.estados)); ok(Array.isArray(v.mapas));
});
prueba("los mapas vacíos no se guardan y la copia comparte los mapas", () => {
  const p = R.crearProyecto(), pj = R.crearPersonajeVacio("a", "A", 8, 8); pj.animaciones.push(R.crearAnimacionLibre("x", "X", 2)); pj.animaciones[0].fotogramas[0].capas = { base: R.crearMapa(8, 8) }; p.personajes.push(pj);
  ok(!R.escribirProyecto(p).includes("data:image"));
  const m = mapaAzar(8, 8); pj.animaciones[0].fotogramas[1].capas = { base: m };
  const c = R.clonar(p); ok(c.personajes[0] !== pj); ok(c.personajes[0].animaciones[0].fotogramas[1].capas.base === m);
});

console.log("Esqueleto e interpolación");
prueba("cinemática directa: el giro del padre arrastra a los hijos", () => {
  const esq = { huesos: [{ id: "a", padre: null, x: 10, y: 10, z: 0, grupo: "a" }, { id: "b", padre: "a", x: 0, y: 5, z: 1, grupo: "b" }, { id: "c", padre: "b", x: 0, y: 5, z: 2, grupo: "c" }], puntos: [{ id: "p", hueso: "c", x: 2, y: 0 }] };
  let m = R.resolverPose(esq, {}); igual(m.c.x, 10); igual(m.c.y, 20);
  m = R.resolverPose(esq, { a: { a: -90 } }); cerca(m.b.x, 15, 1e-9); cerca(m.b.y, 10, 1e-9); cerca(m.c.x, 20, 1e-9);
  m = R.resolverPose(esq, { a: { a: -90 }, b: { a: 90, dx: 1 } }); cerca(m.c.x, 16, 1e-9); cerca(m.c.y, 15, 1e-9); igual(m.c.a, 0);
  const q = R.resolverPuntos(esq, { c: { a: 90 } }).p; cerca(q.x, 10, 1e-9); cerca(q.y, 22, 1e-9);
  ok(R.resolverPose(esq, { a: { oculto: true } }).c.oculto, "ocultar se hereda");
  igual(R.descendientes(esq, "a").join(), "b,c"); igual(R.ordenJerarquico({ huesos: [esq.huesos[2], esq.huesos[1], esq.huesos[0]], puntos: [] }).map(h => h.id).join(), "a,b,c");
});
prueba("cinemática inversa: la cadena llega al objetivo", () => {
  for (const [tx, ty, codo] of [[3, 8, 1], [3, 8, -1], [-6, 2, 1], [0, 9.9, -1]]) {
    const [a1, a2] = R.ikDosHuesos(1, 1, 1 + tx, 1 + ty, 6, 5, codo), r = Math.PI / 180;
    cerca(1 + Math.cos(a1 * r) * 6 + Math.cos(a2 * r) * 5, 1 + tx, 1e-6); cerca(1 + Math.sin(a1 * r) * 6 + Math.sin(a2 * r) * 5, 1 + ty, 1e-6);
  }
  const [b1, b2] = R.ikDosHuesos(0, 0, 100, 0, 6, 5, 1); cerca(b1, 0, 1); cerca(b2, 0, 1); // Fuera de alcance: se estira.
});
prueba("interpolación: extremos, punto medio, curvas y bucle", () => {
  const claves = [{ t: 0, pose: { a: { a: 0, dx: 0 } } }, { t: 0.5, pose: { a: { a: 90, dx: 10 } }, curva: "lineal" }];
  igual(R.poseEn(claves, 0, false).a.a ?? 0, 0); igual(R.poseEn(claves, 0.5, false).a.a, 90); cerca(R.poseEn(claves, 0.25, false).a.a, 45, 1e-9); igual(R.poseEn(claves, 0.9, false).a.a, 90);
  cerca(R.poseEn(claves, 0.75, true).a.a, 45, 1e-9, "bucle: vuelve a la primera clave");
  igual(R.aplicarCurva(0, "suave"), 0); igual(R.aplicarCurva(1, "suave"), 1); igual(R.aplicarCurva(0.5, "suave"), 0.5); igual(R.aplicarCurva(0.5, "entrada"), 0.25); igual(R.aplicarCurva(0.5, "salida"), 0.75); igual(R.aplicarCurva(0.99, "escalon"), 0); igual(R.aplicarCurva(1, "escalon"), 1);
  igual(R.instanteDe(2, 4, true), 0.5); igual(R.instanteDe(3, 4, false), 1); igual(R.instanteDe(0, 1, false), 0);
  igual(JSON.stringify(R.poseEn([], 0.3, true)), "{}");
});
prueba("fijar clave en un fotograma y recuperarla", () => {
  const pj = maniqui(), a = R.aplicarPlantilla(pj, "reposo", "espada"), antes = a.claves.length;
  igual(antes, a.fotogramas.length, "una clave por fotograma"); a.claves.splice(1, 1); igual(R.claveDeFotograma(a, 1), -1); ok(R.poseDeFotograma(a, 1).cadera, "sin clave, la pose se interpola");
  R.fijarClave(a, 1, { torso: { a: 33.333 }, cabeza: {} }); igual(a.claves.length, antes); igual(R.claveDeFotograma(a, 1), 1);
  igual(R.poseDeFotograma(a, 1).torso.a, 33.33); R.fijarClave(a, 1, { torso: { a: 10 } }); igual(a.claves.length, antes); igual(R.poseDeFotograma(a, 1).torso.a, 10);
});

console.log("Horneado");
prueba("la pose de reposo hornea las piezas en su sitio, con contorno alrededor", () => {
  const pj = maniqui("punos"); pj.contornoAuto = false;
  const m = R.hornearPose(pj, {}), esperado = R.crearMapa(96, 64);
  for (const h of pj.esqueleto.huesos.slice().sort((a, b) => a.z - b.z)) for (const c of pj.capas) { const s = pj.piezas[h.id]?.capas[c.id]; if (s) R.pegar(esperado, s); }
  ok(R.mapasIguales(m, esperado), "sin contorno = piezas apiladas por z y capa");
  pj.contornoAuto = true; const con = R.hornearPose(pj, {}), cont = R.hexAColor(pj.contorno);
  let borde = 0; for (let i = 0; i < con.u.length; i++) { if (m.u[i] >>> 24) ok(con.u[i] >>> 24, "el contorno no borra el dibujo"); else if (con.u[i] >>> 24) { igual(con.u[i], cont); borde++; } }
  ok(borde > 60, "hay contorno");
  const caja = R.calcularCaja(con); ok(caja.x > 0 && caja.y > 0 && caja.x + caja.w < 96 && caja.y + caja.h <= 63, "cabe en el lienzo"); cerca(pj.ancla.y - caja.y, 48, 4, "altura pedida");
});
prueba("capas ocultas, hueso oculto y variantes de paleta", () => {
  const pj = maniqui("espada"), base = R.hornearPose(pj, {});
  const sinArma = R.hornearPose(pj, { arma: { oculto: true } }); ok(!R.mapasIguales(base, sinArma)); ok(R.mapasIguales(sinArma, R.hornearPose(pj, {}, { variante: { id: "v", nombre: "v", rampas: {}, capasOcultas: ["arma"] } })));
  const roja = R.hexAColor(pj.paleta.rampas.find(r => r.id === "ropa").colores[1]) & 0xffffff, azul = R.hexAColor("#0000ff") & 0xffffff;
  const v = { id: "azul", nombre: "Azul", capasOcultas: [], rampas: { ropa: ["#8080ff", "#0000ff", "#000080"] } }, m = R.hornearPose(pj, {}, { variante: v });
  const cuenta = (mm, c) => { let n = 0; for (const x of mm.u) if ((x >>> 24) && (x & 0xffffff) === c) n++; return n; };
  ok(cuenta(base, roja) > 10); igual(cuenta(m, roja), 0); igual(cuenta(m, azul), cuenta(base, roja)); igual(cuenta(base, azul), 0);
});
prueba("el retoque y el borrado se aplican sobre lo horneado", () => {
  const pj = maniqui(), a = R.aplicarPlantilla(pj, "reposo", "espada"), f = a.fotogramas[0], limpio = R.componerFotograma(pj, a, 0);
  f.retoque = R.crearMapa(96, 64); R.poner(f.retoque, 2, 2, R.rgba(1, 2, 3));
  f.borrado = R.crearMapa(96, 64); const caja = R.calcularCaja(limpio); for (let y = caja.y; y < caja.y + 5; y++) for (let x = 0; x < 96; x++) R.poner(f.borrado, x, y, 0xff000000);
  const m = R.componerFotograma(pj, a, 0); igual(R.leer(m, 2, 2), R.rgba(1, 2, 3)); igual(R.calcularCaja(m).y, 2);
  let visibles = 0; for (let y = caja.y; y < caja.y + 5; y++) for (let x = 3; x < 96; x++) if (R.leer(m, x, y) >>> 24) visibles++; igual(visibles, 0, "lo borrado no se ve");
  ok(R.mapasIguales(R.componerFotograma(pj, a, 0, { sinRetoque: true }), limpio));
});
prueba("convertir en libre da los mismos píxeles", () => {
  const pj = maniqui("rifle"), a = R.aplicarPlantilla(pj, "ataque", "rifle"); a.fotogramas[1].retoque = R.crearMapa(96, 64); R.poner(a.fotogramas[1].retoque, 90, 5, R.rgba(9, 9, 9));
  const antes = a.fotogramas.map((_f, i) => R.componerFotograma(pj, a, i)); R.convertirEnLibre(pj, a);
  igual(a.origen, "libre"); igual(a.claves.length, 0); a.fotogramas.forEach((_f, i) => ok(R.mapasIguales(R.componerFotograma(pj, a, i), antes[i]), "fotograma " + i));
});

console.log("Plantillas");
prueba("las 9 × 9 plantillas se generan, caben en el lienzo y pisan el suelo", () => {
  for (const arma of R.ARMAS) {
    const pj = maniqui(arma, { w: 112, h: 72 }); R.aplicarTodasLasPlantillas(pj, arma); igual(pj.animaciones.length, 9, arma);
    const reposo = R.resolverPose(pj.esqueleto, {});
    for (const a of pj.animaciones) {
      ok(a.claves.length >= 2 && a.fotogramas.length >= 3, `${arma}/${a.id}: claves y fotogramas`); igual(a.etiqueta, R.ETIQUETAS[a.id]);
      for (const k of a.claves) for (const [h, p] of Object.entries(k.pose)) for (const v of [p.a, p.dx, p.dy]) ok(v === undefined || Number.isFinite(v), `${arma}/${a.id}/${h}: número no válido`);
      a.fotogramas.forEach((f, i) => {
        const caja = R.calcularCaja(R.componerFotograma(pj, a, i)); ok(caja, `${arma}/${a.id}/${i}: vacío`);
        ok(caja.x > 0 && caja.y > 0 && caja.x + caja.w < pj.lienzo.w && caja.y + caja.h < pj.lienzo.h, `${arma}/${a.id}/${i}: se sale del lienzo (${JSON.stringify(caja)})`);
        ok(caja.y + caja.h <= pj.ancla.y + 1, `${arma}/${a.id}/${i}: se hunde en el suelo`); ok(f.ms >= 40);
      });
      if (["reposo", "guardia", "golpe"].includes(a.id)) for (const k of a.claves) { const m = R.resolverPose(pj.esqueleto, k.pose); for (const pie of ["pie_d", "pie_t"]) cerca(m[pie].y, reposo[pie].y, 1.01, `${arma}/${a.id}: ${pie} despegado del suelo`); }
    }
  }
});
prueba("armas a dos manos: la mano trasera llega al segundo agarre", () => {
  for (const arma of ["rifle", "katana", "canon"]) {
    const pj = maniqui(arma), a = R.aplicarPlantilla(pj, "reposo", arma), brazo = Math.hypot(R.huesoDe(pj.esqueleto, "antebrazo_t").y, 0) * 2;
    for (const k of a.claves) { const m = R.resolverPose(pj.esqueleto, k.pose), g = R.resolverPuntos(pj.esqueleto, k.pose).agarre2, hombro = m.brazo_t; ok(g, arma + ": sin agarre2"); if (Math.hypot(g.x - hombro.x, g.y - hombro.y) < brazo) cerca(Math.hypot(m.mano_t.x - g.x, m.mano_t.y - g.y), 0, 0.6, arma + ": mano lejos del agarre"); }
  }
});
prueba("cada arma produce un ataque distinto y el arma apunta a donde debe", () => {
  const firmas = new Set();
  for (const arma of R.ARMAS) { const pj = maniqui(arma), a = R.aplicarPlantilla(pj, "ataque", arma); firmas.add(JSON.stringify(a.claves.map(k => k.pose.brazo_d))); }
  igual(firmas.size, R.ARMAS.length);
  const pj = maniqui("rifle"), a = R.aplicarPlantilla(pj, "ataque", "rifle"), m = R.resolverPose(pj.esqueleto, a.claves[0].pose); cerca(m.arma.a, 0, 0.01, "rifle horizontal al apuntar");
});
prueba("regenerar conserva el retoque; cambiar de arma cambia las claves", () => {
  const pj = maniqui("espada"), a = R.aplicarPlantilla(pj, "ataque", "espada"), marca = mapaAzar(96, 64, 0.02);
  a.fotogramas[2].retoque = marca; a.fotogramas[2].borrado = marca; a.fotogramas[1].ms = 999; const claves = JSON.stringify(a.claves);
  const b = R.aplicarPlantilla(pj, "ataque", "espada", a); ok(a === b); igual(JSON.stringify(a.claves), claves); ok(a.fotogramas[2].retoque === marca && a.fotogramas[2].borrado === marca);
  R.aplicarPlantilla(pj, "ataque", "pistola", a); ok(JSON.stringify(a.claves) !== claves); ok(a.fotogramas[2].retoque !== marca && contar(a.fotogramas[2].retoque) > contar(marca) * 0.6, "el retoque sobrevive al cambio de arma, reubicado"); igual(a.plantilla.arma, "pistola");
  { // Un píxel pintado sobre el torso viaja con el torso; uno sobre la mano, con la mano.
    const q = maniqui("espada"), an = R.aplicarPlantilla(q, "ataque", "espada"), pose = i => R.resolverPose(q.esqueleto, R.poseEn(an.claves, R.instanteDe(i, an.fotogramas.length, an.bucle), an.bucle)), antes = pose(1), r = R.crearMapa(96, 64), rojo = 0xff0000ff, verde = 0xff00ff00;
    R.poner(r, Math.floor(antes.torso.x), Math.floor(antes.torso.y) - 2, rojo); R.poner(r, Math.floor(antes.mano_d.x), Math.floor(antes.mano_d.y), verde); an.fotogramas[1].retoque = r;
    R.aplicarPlantilla(q, "ataque", "rifle", an); const despues = pose(1), n = an.fotogramas[1].retoque, donde = c => { const i = n.u.indexOf(c); return [i % n.w, Math.floor(i / n.w)]; };
    ok(Math.abs(antes.mano_d.x - despues.mano_d.x) + Math.abs(antes.mano_d.y - despues.mano_d.y) > 2, "con otra arma la mano está en otro sitio"); const [vx, vy] = donde(verde), [rx, ry] = donde(rojo);
    ok(Math.abs(vx - despues.mano_d.x) <= 1.5 && Math.abs(vy - despues.mano_d.y) <= 1.5, `el píxel de la mano sigue en la mano (${vx},${vy} / ${despues.mano_d.x.toFixed(1)},${despues.mano_d.y.toFixed(1)})`); ok(Math.abs(rx - despues.torso.x) <= 2.5 && Math.abs(ry - (despues.torso.y - 2)) <= 2.5, "el del torso sigue en el torso");
    const propia = R.fotogramasConArma(q, "ataque", "rifle"), otra = R.fotogramasConArma(q, "ataque", "pistola"); ok(propia.mapas[1].u.includes(verde) && otra.mapas[1].u.includes(verde), "la animación al vuelo con un arma de la base de datos también lleva el retoque"); ok(an.fotogramas[1].retoque === n && an.plantilla.arma === "rifle", "sin tocar la animación del personaje");
  }
  a.fotogramas.push({ ms: 100, retoque: marca }); const n = a.fotogramas.length; R.aplicarPlantilla(pj, "ataque", "pistola", a); igual(a.fotogramas.length, n, "no se tira un fotograma retocado");
  igual(pj.animaciones.length, 1); R.aplicarTodasLasPlantillas(pj, "pistola"); igual(pj.animaciones.length, 9);
});
prueba("funciona con otras proporciones, tamaños y esqueletos incompletos", () => {
  for (const [w, h, alto, proporcion] of [[64, 48, 32, "chibi"], [128, 96, 64, "media"], [160, 120, 80, "alta"], [48, 32, 16, "chibi"]]) {
    const pj = maniqui("baston", { w, h, alto, proporcion }); R.aplicarTodasLasPlantillas(pj, "baston");
    for (const a of pj.animaciones) a.fotogramas.forEach((_f, i) => ok(R.calcularCaja(R.componerFotograma(pj, a, i)), `${proporcion}/${a.id}/${i}`));
    cerca(R.altoDeEsqueleto(pj), alto, alto * 0.15 + 2, proporcion + ": altura");
  }
  const pj = maniqui("espada"); pj.esqueleto.huesos = pj.esqueleto.huesos.filter(h => !/_t$|arma|cabeza|pelo/.test(h.id)); pj.esqueleto.puntos = [];
  R.aplicarTodasLasPlantillas(pj, "rifle"); for (const a of pj.animaciones) ok(R.calcularCaja(R.componerFotograma(pj, a, 0)));
});

console.log("Importación");
prueba("Phaser: exportar e importar devuelve los mismos fotogramas", () => {
  const pj = maniqui("katana"); R.aplicarTodasLasPlantillas(pj, "katana");
  const [png, json] = R.exportarPhaser(pj), hoja = R.analizarAtlas(JSON.parse(R.bytesATexto(json.bytes))), imp = R.importarPersonaje(R.decodificarPng(png.bytes), hoja, "x", "X");
  igual(imp.animaciones.length, 9); igual(imp.lienzo.w, 96); igual(JSON.stringify(imp.ancla), JSON.stringify(pj.ancla)); igual(imp.mira, "derecha");
  pj.animaciones.forEach((a, k) => { const b = imp.animaciones[k]; igual(b.etiqueta, a.etiqueta); igual(b.bucle, a.bucle); igual(b.fotogramas.length, a.fotogramas.length); a.fotogramas.forEach((f, i) => { igual(b.fotogramas[i].ms, f.ms); ok(R.mapasIguales(R.componerFotograma(imp, b, i), R.componerFotograma(pj, a, i)), `${a.id}/${i}`); }); });
});
prueba("Aseprite (array), fotogramas recortados, girados, pingpong y sin etiquetas", () => {
  const img = mapaAzar(40, 20, 1);
  const ase = { frames: [{ filename: "a 0.ase", frame: { x: 0, y: 0, w: 10, h: 10 }, spriteSourceSize: { x: 3, y: 4, w: 10, h: 10 }, sourceSize: { w: 16, h: 16 }, duration: 80 }, { filename: "a 1.ase", frame: { x: 10, y: 0, w: 10, h: 10 }, duration: 90 }, { filename: "a 2.ase", frame: { x: 20, y: 0, w: 4, h: 10 }, rotated: true, duration: 70 }], meta: { frameTags: [{ name: "ir", from: 0, to: 2, direction: "pingpong" }, { name: "attack", from: 1, to: 1, direction: "forward" }] } };
  const h = R.analizarAtlas(ase); igual(h.celdas.length, 3); igual(h.etiquetas[0].indices.join(), "0,1,2,1"); igual(h.etiquetas[0].bucle, true); igual(h.etiquetas[1].bucle, false);
  const pj = R.importarPersonaje(img, h, "a", "A"); igual(pj.lienzo.w, 16); igual(pj.animaciones[0].fotogramas.length, 4); igual(pj.animaciones[0].fotogramas[0].ms, 80);
  igual(R.leer(pj.animaciones[0].fotogramas[0].capas.base, 3, 4), R.leer(img, 0, 0)); igual(R.leer(pj.animaciones[0].fotogramas[0].capas.base, 2, 4), 0);
  const girada = R.extraerCelda(img, h.celdas[2]); igual(R.leer(girada, 0, 0), R.leer(img, 20 + 9, 0)); igual(R.leer(girada, 3, 9), R.leer(img, 20, 3));
  const sin = R.analizarAtlas({ frames: { "walk_0.png": { frame: { x: 0, y: 0, w: 5, h: 5 } }, "walk_1.png": { frame: { x: 5, y: 0, w: 5, h: 5 } }, "hit-0": { frame: { x: 10, y: 0, w: 5, h: 5 } } } });
  igual(sin.etiquetas.map(e => `${e.nombre}:${e.indices.length}:${e.bucle}`).join(), "walk:2:true,hit:1:false");
  lanza(() => R.analizarAtlas({ frames: {} })); lanza(() => R.analizarAtlas({ frames: [{ frame: { x: 0, y: 0, w: 0, h: 4 } }] }));
  igual(R.analizarAtlas({ textures: [{ frames: [{ filename: "a", frame: { x: 0, y: 0, w: 2, h: 2 } }] }] }).celdas.length, 1);
});
prueba("rejilla con margen y separación; las celdas vacías se descartan", () => {
  const img = R.crearMapa(1 + 3 * 9, 1 + 2 * 9), c = R.rgba(5, 6, 7);
  R.poner(img, 1, 1, c); R.poner(img, 10 + 7, 1 + 7, c); R.poner(img, 19, 10, c);
  const h = R.cortarRejilla(img.w, img.h, 8, 8, 1, 1, img, 150); igual(h.celdas.length, 3); igual(h.etiquetas.map(e => e.indices.length).join(), "2,1"); igual(h.celdas[0].ms, 150);
  const pj = R.importarPersonaje(img, h, "r", "R"); igual(R.leer(pj.animaciones[0].fotogramas[1].capas.base, 7, 7), c); igual(R.leer(pj.animaciones[1].fotogramas[0].capas.base, 0, 0), c);
  igual(R.cortarRejilla(27, 18, 9, 9).celdas.length, 6); lanza(() => R.cortarRejilla(8, 8, 16, 16)); lanza(() => R.cortarRejilla(8, 8, 4, 4, 0, 0, R.crearMapa(8, 8)));
});

console.log("Exportación");
const completo = (arma = "espada") => { const pj = maniqui(arma); R.aplicarTodasLasPlantillas(pj, arma); R.generarEstampa(pj, pj.retrato); R.generarEstampa(pj, pj.icono); return pj; };
prueba("Phaser: atlas y JSON coherentes", () => {
  const pj = completo("rifle"), arch = R.exportarPhaser(pj); igual(arch.map(a => a.ruta).join(), "p.png,p.json,p_retrato.png,p_icono.png");
  const img = R.decodificarPng(arch[0].bytes), j = JSON.parse(R.bytesATexto(arch[1].bytes)), total = pj.animaciones.reduce((s, a) => s + a.fotogramas.length, 0);
  igual(Object.keys(j.frames).length, total); igual(j.meta.image, "p.png"); igual(j.meta.size.w, img.w); igual(j.meta.size.h, img.h); igual(j.meta.frameTags.length, 9);
  igual(j.meta.frameTags.map(t => t.name).join(), "idle,walk,run,attack,skill,hit,death,victory,guard");
  let siguiente = 0; for (const t of j.meta.frameTags) { igual(t.from, siguiente); ok(t.to >= t.from); siguiente = t.to + 1; igual(typeof t.loop, "boolean"); } igual(siguiente, total);
  const usados = new Set();
  for (let i = 0; i < total; i++) { const f = j.frames[String(i)]; ok(f, "falta el fotograma " + i); igual(f.frame.w, 96); igual(f.frame.h, 64); ok(f.frame.x >= 0 && f.frame.y >= 0 && f.frame.x + 96 <= img.w && f.frame.y + 64 <= img.h); ok(f.duration >= 10); const k = f.frame.x + "," + f.frame.y; ok(!usados.has(k), "celdas repetidas"); usados.add(k); }
  const a = pj.animaciones[3], f = j.frames[String(j.meta.frameTags[3].from + 1)].frame; ok(R.mapasIguales(R.recortar(img, f.x, f.y, f.w, f.h), R.componerFotograma(pj, a, 1)));
  igual(j.meta.retablo.ancla.x, pj.ancla.x); ok(j.meta.retablo.puntos["0"].boca && Number.isFinite(j.meta.retablo.puntos["0"].boca.x), "puntos de efecto por fotograma");
  igual(R.decodificarPng(arch[2].bytes).w, 48); igual(R.decodificarPng(arch[3].bytes).w, 16);
});
prueba("Godot: .tres bien formado y regiones dentro del atlas", () => {
  const pj = completo(), arch = R.exportarGodot(pj, undefined, "res://arte"), img = R.decodificarPng(arch[0].bytes), t = R.bytesATexto(arch[1].bytes), total = pj.animaciones.reduce((s, a) => s + a.fotogramas.length, 0);
  igual(arch[1].ruta, "p.tres"); ok(t.startsWith(`[gd_resource type="SpriteFrames" load_steps=${total + 2} format=3]`)); ok(t.includes(`[ext_resource type="Texture2D" path="res://arte/p.png" id="1_atlas"]`));
  const subs = [...t.matchAll(/\[sub_resource type="AtlasTexture" id="AtlasTexture_(\d+)"\]\natlas = ExtResource\("1_atlas"\)\nregion = Rect2\((\d+), (\d+), (\d+), (\d+)\)/g)]; igual(subs.length, total);
  for (const s of subs) ok(+s[2] + +s[4] <= img.w && +s[3] + +s[5] <= img.h);
  igual([...t.matchAll(/"name": &"(\w+)"/g)].map(m => m[1]).join(), "idle,walk,run,attack,skill,hit,death,victory,guard"); igual([...t.matchAll(/SubResource\("AtlasTexture_(\d+)"\)/g)].length, total);
  igual((t.match(/"loop": true/g) || []).length, 4); ok(/"speed": \d+\.\d+/.test(t) && /"duration": \d+\.\d+/.test(t)); igual((t.match(/\[/g) || []).length - (t.match(/\]/g) || []).length, 0, "corchetes"); igual((t.match(/\{/g) || []).length, (t.match(/\}/g) || []).length, "llaves");
});
prueba("RPG Maker: caminar 3 × 4, batallero 9 × 6 y caras 4 × 2", () => {
  const pj = completo("punos"), r = R.exportarRpgMaker(pj); igual(r.archivos.map(a => a.ruta).join(), "img/characters/$p.png,img/sv_actors/p.png");
  const andar = R.decodificarPng(r.archivos[0].bytes), sv = R.decodificarPng(r.archivos[1].bytes); igual(andar.w % 3, 0); igual(andar.h % 4, 0); igual(sv.w, 576); igual(sv.h, 384);
  const cw = andar.w / 3, ch = andar.h / 4; for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { const c = R.calcularCaja(R.recortar(andar, x * cw, y * ch, cw, ch)); ok(c, `caminar ${x},${y} vacío`); igual(c.y + c.h, ch, "pies en el borde inferior"); }
  ok(R.mapasIguales(R.recortar(andar, 0, ch, cw, ch), R.espejoH(R.recortar(andar, 0, 2 * ch, cw, ch))), "izquierda = derecha en espejo");
  for (let m = 0; m < 18; m++) for (let i = 0; i < 3; i++) { const c = R.calcularCaja(R.recortar(sv, (Math.floor(m / 6) * 3 + i) * 64, (m % 6) * 64, 64, 64)); ok(c, `batallero ${m}/${i} vacío`); ok(c.y + c.h <= 63); }
  // El batallero mira a la izquierda: en «wait» los ojos quedan a la izquierda del centro de la cabeza.
  const espera = R.recortar(sv, 0, 64, 64, 64), reposo = R.componerFotograma(pj, pj.animaciones[0], 0), cE = R.calcularCaja(espera), cR = R.calcularCaja(reposo); igual(cE.w, cR.w);
  igual(R.leer(espera, cE.x, cE.y + 10), R.leer(reposo, cR.x + cR.w - 1, cR.y + 10), "reflejado");
  const largo = R.exportarRpgMaker(completo("baston")); ok(largo.avisos.some(a => a.includes("no cabe")), "avisa si no cabe en 64"); const auto = R.exportarRpgMaker(completo("baston"), { celdaBatalla: "auto" }); const svA = R.decodificarPng(auto.archivos[1].bytes); ok(svA.w > 576 && svA.w % 9 === 0 && svA.h * 9 === svA.w * 6); ok(!auto.avisos.some(a => a.includes("no cabe")));
  const caras = R.exportarCarasRpgMaker([pj, completo("rifle")], "Mi Juego"); igual(caras[0].ruta, "img/faces/mi_juego.png"); const c = R.decodificarPng(caras[0].bytes); igual(c.w, 576); igual(c.h, 288); ok(R.calcularCaja(R.recortar(c, 0, 0, 144, 144)) && R.calcularCaja(R.recortar(c, 144, 0, 144, 144)) && !R.calcularCaja(R.recortar(c, 288, 0, 144, 144)));
  igual(R.exportarCarasRpgMaker(Array.from({ length: 9 }, () => pj), "x").length, 2);
});
prueba("variantes: archivos con sufijo y colores cambiados; punto de entrada común", () => {
  const pj = completo(); pj.variantes.push({ id: "Azul Mar", nombre: "Azul", capasOcultas: ["arma"], rampas: { ropa: ["#8080ff", "#0000ff", "#000080"] } });
  const r = R.exportarPersonajes({ formato: "phaser", personajes: [pj], todasLasVariantes: true }); ok(r.archivos.some(a => a.ruta === "p.json") && r.archivos.some(a => a.ruta === "p_azul_mar.json") && r.archivos.some(a => a.ruta === "p_azul_mar_retrato.png"));
  const a = R.decodificarPng(r.archivos.find(x => x.ruta === "p.png").bytes), b = R.decodificarPng(r.archivos.find(x => x.ruta === "p_azul_mar.png").bytes); ok(!R.mapasIguales(a, b)); ok([...b.u].some(c => (c & 0xffffff) === (R.hexAColor("#0000ff") & 0xffffff)));
  igual(R.exportarPersonajes({ formato: "godot", personajes: [pj] }).archivos.filter(x => x.ruta.endsWith(".tres")).length, 1);
  const rm = R.exportarPersonajes({ formato: "rpgmaker", personajes: [pj, R.crearPersonajeVacio("v", "Vacío", 8, 8)], nombreProyecto: "j" }); ok(rm.avisos.some(x => x.startsWith("Vacío")) && rm.archivos.some(x => x.ruta === "img/faces/j.png"));
});
prueba("papeles de animación por nombre o etiqueta", () => {
  const pj = R.crearPersonajeVacio("a", "A", 8, 8); for (const id of ["idle", "walk_down", "skill_drone", "Muerte"]) pj.animaciones.push(R.crearAnimacionLibre(R.aId(id), id));
  igual(R.animacionDeRol(pj, "reposo").id, "idle"); igual(R.animacionDeRol(pj, "andar_abajo").id, "walk_down"); igual(R.animacionDeRol(pj, "andar"), undefined, "«walk_down» no vale como andar lateral"); igual(R.animacionDeRol(pj, "habilidad").id, "skill_drone"); igual(R.animacionDeRol(pj, "muerte").id, "muerte");
});

console.log("Operaciones");
prueba("color clave: repinta todo en la base y solo sustituye en una variante", () => {
  const pj = completo(), rampa = pj.paleta.rampas.find(r => r.id === "ropa"), viejo = R.hexAColor(rampa.colores[1]) & 0xffffff, torso = pj.piezas.torso.capas.ropa;
  R.cambiarColorRampa(pj, rampa, 1, "#00ff00"); igual(rampa.colores[1], "#00ff00"); ok(pj.piezas.torso.capas.ropa !== torso, "se trabaja sobre copias");
  let quedan = 0; R.recorrerMapas(pj, m => { for (const c of m.u) if ((c >>> 24) && (c & 0xffffff) === viejo) quedan++; return m; }); igual(quedan, 0);
  pj.variantes.push(R.crearVariante("v2", "V2")); pj.varianteActiva = "v2"; const antes = pj.piezas.torso.capas.ropa; R.cambiarColorRampa(pj, rampa, 0, "#123456");
  ok(pj.piezas.torso.capas.ropa === antes); igual(pj.variantes[1].rampas.ropa[0], "#123456"); igual(pj.variantes[1].rampas.ropa[1], "#00ff00"); ok(rampa.colores[0] !== "#123456");
});
prueba("mover hueso: con su arte o solo la articulación", () => {
  const pj = maniqui(), antes = R.hornearPose(pj, {}), mano = R.resolverPose(pj.esqueleto, {}).mano_d, cajaBrazo = R.calcularCaja(pj.piezas.brazo_d.capas.cuerpo);
  R.moverHueso(pj, "brazo_d", 3, -2, false); const m = R.resolverPose(pj.esqueleto, {}).mano_d; igual(m.x, mano.x + 3); igual(m.y, mano.y - 2); igual(R.calcularCaja(pj.piezas.brazo_d.capas.cuerpo).x, cajaBrazo.x + 3); ok(!R.mapasIguales(R.hornearPose(pj, {}), antes));
  R.moverHueso(pj, "brazo_d", -3, 2, false); ok(R.mapasIguales(R.hornearPose(pj, {}), antes), "ida y vuelta");
  R.moverHueso(pj, "antebrazo_d", 2, 1, true); igual(R.resolverPose(pj.esqueleto, {}).mano_d.x, mano.x); ok(R.mapasIguales(R.hornearPose(pj, {}), antes), "mover solo la articulación no cambia el reposo");
});
prueba("redimensionar el lienzo conserva el dibujo", () => {
  const pj = completo(), a = pj.animaciones[3]; a.fotogramas[0].retoque = R.crearMapa(96, 64); R.poner(a.fotogramas[0].retoque, 10, 10, R.rgba(1, 1, 1)); const antes = R.componerFotograma(pj, a, 0);
  R.redimensionarPersonaje(pj, 120, 80, 12, 16); igual(pj.lienzo.w, 120); const despues = R.componerFotograma(pj, a, 0); igual(despues.w, 120); ok(R.mapasIguales(R.recortar(despues, 12, 16, 96, 64), antes)); igual(R.leer(despues, 22, 26), R.rgba(1, 1, 1));
  igual(R.escribirProyecto(R.leerProyecto(R.escribirProyecto({ ...R.crearProyecto(), personajes: [pj] }))).length > 100, true);
});
prueba("retrato e icono: se generan por capas y siguen a las variantes", () => {
  const pj = completo(); igual(pj.retrato.w, 48); ok(Object.keys(pj.retrato.capas).length >= 3, "varias capas"); const r = R.componerEstampa(pj, pj.retrato), c = R.calcularCaja(r); ok(c.w > 30 && c.h > 30, "llena el retrato"); ok(R.calcularCaja(R.componerEstampa(pj, pj.icono)).w >= 12);
  const v = { id: "x", nombre: "x", capasOcultas: ["pelo"], rampas: {} }; ok(!R.mapasIguales(R.componerEstampa(pj, pj.retrato, v), r));
});
prueba("añadir esqueleto a un personaje importado y una hoja a un personaje", () => {
  const origen = completo("pistola"), [png, json] = R.exportarPhaser(origen), img = R.decodificarPng(png.bytes), hoja = R.analizarAtlas(JSON.parse(R.bytesATexto(json.bytes)));
  const imp = R.importarPersonaje(img, hoja, "i", "I"); igual(imp.esqueleto.huesos.length, 0); R.anadirEsqueleto(imp); ok(imp.esqueleto.huesos.length >= 16); const cad = R.resolverPose(imp.esqueleto, {}).cadera; cerca(cad.x, imp.ancla.x, 1); cerca(R.altoDeEsqueleto(imp), 48, 8);
  R.aplicarPlantilla(imp, "reposo", "punos"); igual(imp.animaciones.length, 10);
  const otro = maniqui("espada", { w: 120, h: 80 }); R.anadirHoja(otro, img, hoja, "cuerpo"); igual(otro.animaciones.length, 9); const f = otro.animaciones[0].fotogramas[0].capas.cuerpo; igual(f.w, 120); const c = R.calcularCaja(f); igual(c.y + c.h, otro.ancla.y + 1, "pies (con su contorno) en la línea del suelo del destino");
});

prueba("hoja como capa nueva y dividir una animación", () => {
  const tira = mapaAzar(40, 8, 0.7), capa = mapaAzar(40, 8, 0.3); R.borrarRect(capa, 8, 0, 8, 8);
  const pj = R.importarPersonaje(tira, R.cortarRejilla(40, 8, 8, 8, 0, 0, tira), "t", "T"); igual(pj.animaciones[0].fotogramas.length, 5);
  pj.capas.push({ id: "ropa", nombre: "Ropa" }); igual(R.anadirHojaComoCapa(pj, capa, R.cortarRejilla(40, 8, 8, 8), "ropa"), 5);
  ok(R.mapasIguales(pj.animaciones[0].fotogramas[3].capas.ropa, R.recortar(capa, 24, 0, 8, 8))); ok(R.estaVacio(pj.animaciones[0].fotogramas[1].capas.ropa), "la celda vacía conserva su sitio");
  const esperado = R.recortar(tira, 16, 0, 8, 8); R.pegar(esperado, R.recortar(capa, 16, 0, 8, 8)); ok(R.mapasIguales(R.componerFotograma(pj, pj.animaciones[0], 2), esperado));
  const a = pj.animaciones[0], f3 = a.fotogramas[3], b = R.dividirAnimacion(pj, a, 3); igual(a.fotogramas.length, 3); igual(b.fotogramas.length, 2); ok(b.fotogramas[0] === f3); igual(pj.animaciones.indexOf(b), 1); ok(b.id !== a.id && b.etiqueta !== a.etiqueta);
  igual(R.dividirAnimacion(pj, a, 0), null); igual(R.dividirAnimacion(pj, R.aplicarPlantilla(maniqui(), "reposo", "espada"), 1), null);
});

console.log("Mapas");
const mundoDePrueba = () => { const p = R.crearProyecto("m"), h = R.crearHojaDeMuestra(p), m = R.crearMapaJuego(p, "Prueba", 8, 6); p.mapas.push(m); return { p, h, m, T: (c, f) => R.codigoDe(m, h.id, f * 8 + c), A: i => R.codigoDe(m, h.id, i, true) }; };
/** Mapa «tesela-map» como los que guarda TESELA Studio: piezas de 16 px colocadas a escala 2 en celdas de 32 px. */
const teselaDePrueba = (libre = false) => {
  const hoja = R.crearHojaDeMuestra(R.crearProyecto()).imagen, P = (c, f) => ({ hoja: "tilemap", rect: [c * 16, f * 16, c * 16 + 16, f * 16 + 16], escala: 1, categorias: ["suelo"] });
  const capas = [{ id: "suelo", parallax: 1, elementos: [] }, { id: "cosas", parallax: 0.5, extra: "de capa", elementos: [{ pieza: "arbusto", x: 64, y: 32, escala: 2 }, { pieza: "roca", x: 0, y: 96, escala: 2, mio: 1 }] }];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) capas[0].elementos.push({ pieza: (x + y) % 2 ? "hierba" : "tierra", x: x * 32, y: y * 32, escala: 2 });
  if (libre) capas[1].elementos.push({ rect: [0, 0, 40, 20], color: "#112233" }, { texto: "hola", x: 5, y: 5, escala: 2 }, { pieza: "roca", x: 13, y: 7 });
  return { formato: "tesela-map", version: 1, perfil: "libre", nombre: "pueblo", lienzo: { w: 160, h: 128 }, hojas: { tilemap: { imagen: R.mapaAUrl(hoja) } }, categorias_piezas: ["suelo"], piezas: { hierba: P(0, 0), tierra: P(3, 0), arbusto: P(0, 1), roca: P(1, 1) }, capas, props: [{ id: "luz" }], ajeno: { a: 1 } };
};
prueba("celdas: códigos, sello, rectángulo, relleno, copia y cambio de tamaño", () => {
  const { m, h, T, A } = mundoDePrueba(), c = m.capas[0];
  igual(m.capas.map(x => x.id).join(), "suelo,medio,encima"); igual(c.celdas.length, 48); igual(R.descifrar(m, 0), null);
  const d = R.descifrar(m, T(3, 2)); igual(d.hoja, h.id); igual(d.t, 19); igual(d.auto, false); igual(R.descifrar(m, A(1)).auto, true); igual(R.descifrar(m, A(1)).t, 1); igual(m.hojas.length, 1);
  R.pintarBrocha(m, c, 6, 4, { w: 3, h: 3, celdas: [1, 2, 3, 4, 5, 6, 7, 8, 9] }); igual(R.celdaDe(m, c, 7, 5), 5); igual(R.celdaDe(m, c, 8, 4), 0, "fuera del mapa no se pinta");
  R.rectDeCeldas(m, c, 0, 0, 3, 1, { w: 2, h: 1, celdas: [T(0, 0), T(1, 0)] }); igual(R.celdaDe(m, c, 2, 1), T(0, 0)); igual(R.celdaDe(m, c, 3, 0), T(1, 0));
  igual(R.rellenarCeldas(m, c, 0, 3, { w: 1, h: 1, celdas: [T(4, 0)] }), 48 - 8 - 4); igual(R.celdaDe(m, c, 5, 5), T(4, 0)); igual(R.celdaDe(m, c, 6, 4), 1);
  const b = R.copiarCeldas(m, c, 6, 4, 2, 2); igual(b.celdas.join(), "1,2,4,5");
  m.colision[5 * 8 + 7] = 1; m.regiones[0] = 3; R.crearEvento(m, 7, 5, "A"); R.crearEvento(m, 0, 0); igual(m.eventos[1].nombre, "EV002"); igual(R.eventoEn(m, 7, 5).nombre, "A");
  R.redimensionarMapa(m, 10, 4, 1, -2); igual(m.ancho, 10); igual(m.lienzo.w, 160); igual(c.celdas.length, 40); igual(R.celdaDe(m, c, 8, 3), 5); igual(m.colision[3 * 10 + 8], 1); igual(m.eventos.length, 1, "el evento que queda fuera se quita"); igual(m.eventos[0].x, 8);
});
prueba("autoteselas: cada esquina elige su cuarto según los vecinos", () => {
  const sola = R.cuartosDeAuto(() => false); igual(JSON.stringify(sola), "[[0,2],[3,2],[0,5],[3,5]]");
  igual(JSON.stringify(R.cuartosDeAuto(() => true)), "[[2,4],[1,4],[2,3],[1,3]]");
  igual(JSON.stringify(R.cuartosDeAuto((dx, dy) => !(dx && dy))), "[[2,0],[3,0],[2,1],[3,1]]", "esquinas interiores");
  igual(JSON.stringify(R.cuartosDeAuto((dx, dy) => dy === 0)), "[[2,2],[1,2],[2,5],[1,5]]", "tramo horizontal");
  igual(JSON.stringify(R.cuartosDeAuto((dx, dy) => dx === 0)), "[[0,4],[3,4],[0,3],[3,3]]", "tramo vertical");
  const { p, h, m, A } = mundoDePrueba(), c = m.capas[0]; R.rectDeCeldas(m, c, 2, 1, 5, 4, { w: 1, h: 1, celdas: [A(1)] });
  const img = R.componerCapaDeTeselas(p, m, c), bloque = (tx, ty) => R.recortar(h.imagen, (2 + tx) * 16, (5 + ty) * 16, 16, 16);
  ok(R.mapasIguales(R.recortar(img, 32, 16, 16, 16), bloque(0, 1)), "esquina superior izquierda del parche"); ok(R.mapasIguales(R.recortar(img, 80, 64, 16, 16), bloque(1, 2)), "esquina inferior derecha");
  const centro = R.recortar(img, 48, 32, 16, 16); ok(R.mapasIguales(R.recortar(centro, 0, 0, 8, 8), R.recortar(h.imagen, 32 + 16, 80 + 32, 8, 8)), "interior"); igual(R.leer(img, 0, 0), 0);
  // En el borde del mapa la autotesela no se cierra.
  R.ponerCelda(m, c, 0, 0, A(1)); igual(JSON.stringify(R.cuartosDeCelda(m, c, 0, 0)[0]), "[2,4]");
});
prueba("composición de teselas y de piezas sueltas", () => {
  const { p, h, m, T } = mundoDePrueba(); R.ponerCelda(m, m.capas[0], 3, 2, T(5, 1));
  ok(R.mapasIguales(R.recortar(R.componerCapaDeTeselas(p, m, m.capas[0]), 48, 32, 16, 16), R.recortar(h.imagen, 80, 16, 16, 16)));
  const o = R.crearCapaMapa(m, "Cosas", "objetos"); m.capas.push(o); m.piezas.cofre = { hoja: h.id, rect: [80, 16, 96, 32], escala: 1 }; o.elementos.push({ pieza: "cofre", x: 5, y: 7, escala: 2 }, { pieza: "cofre", x: 60, y: 7, voltear: true }, { rect: [0, 0, 5, 5], color: "#ff0000" });
  const img = R.componerCapaDeObjetos(p, m, o), cofre = R.recortar(h.imagen, 80, 16, 16, 16); ok(R.mapasIguales(R.recortar(img, 5, 7, 32, 32), R.escalar(cofre, 32, 32))); ok(R.mapasIguales(R.recortar(img, 60, 7, 16, 16), R.espejoH(cofre)));
});
prueba("árbol de mapas, inicio y uso de hojas", () => {
  const { p, h, m, T } = mundoDePrueba(), b = R.crearMapaJuego(p, "B", 4, 4, 16, 16, m.id), c = R.crearMapaJuego(p, "C", 4, 4, 16, 16, null); p.mapas.push(b); c.padre = b.id; p.mapas.push(c);
  igual(R.arbolDeMapas(p).map(x => `${x.mapa.id}${x.nivel}`).join(), "prueba0,b1,c2"); igual(R.cambiarPadreDeMapa(p, m.id, c.id), false, "sin ciclos"); igual(R.cambiarPadreDeMapa(p, c.id, null), true); R.cambiarPadreDeMapa(p, c.id, b.id);
  p.sistema.inicio = { mapa: b.id, x: 1, y: 2 }; igual(R.inicioDe(p).y, 2); R.borrarMapa(p, b.id); igual(p.mapas.length, 2); igual(c.padre, m.id, "los hijos suben al abuelo"); igual(R.inicioDe(p).mapa, "");
  igual(R.mapasQueUsanHoja(p, h.id).length, 0); R.ponerCelda(m, m.capas[0], 0, 0, T(0, 0)); igual(R.mapasQueUsanHoja(p, h.id).join(), "Prueba");
});
prueba("los mapas se guardan dentro del proyecto y se recuperan iguales", () => {
  const { p, m, T, A } = mundoDePrueba(); R.rectDeCeldas(m, m.capas[0], 0, 0, 7, 5, { w: 1, h: 1, celdas: [T(0, 0)] }); R.ponerCelda(m, m.capas[1], 3, 3, A(0)); m.colision[5] = 1; m.regiones[7] = 2; R.crearEvento(m, 2, 2, "Cofre").mio = "x"; m.cosa = [1]; m.capas[2].parallax = 1.5; p.sistema.inicio = { mapa: m.id, x: 1, y: 1 };
  const t = R.escribirProyecto(p), v = R.leerProyecto(t), n = v.mapas[0]; igual(R.escribirProyecto(v), t); igual(n.formato, "tesela-map"); igual(n.capas[1].celdas[27], A(0)); igual(n.colision[5], 1); igual(n.regiones[7], 2); igual(n.eventos[0].mio, "x"); igual(n.cosa[0], 1); igual(n.capas[2].parallax, 1.5);
  ok(R.esHoja(R.hojasDe(v)[n.hojas[0]])); igual(R.hojasDe(v)[n.hojas[0]].autoteselas.length, 7); igual(R.animadasDeHoja(R.hojasDe(v)[n.hojas[0]]).length, 3, "las teselas animadas se guardan"); ok(R.mapasIguales(R.componerCapaDeTeselas(v, n, n.capas[1]), R.componerCapaDeTeselas(p, m, m.capas[1])));
  const roto = R.leerProyecto(JSON.stringify({ formato: "retablo-proyecto", mapas: [{ nombre: "X", ancho: 3, alto: 2, capas: [{ celdas: [1, "a", 3] }], colision: [1, 2], eventos: [{ x: 99 }] }, 5], hojas: { rota: { tesela: { w: 16 } } } }));
  igual(roto.mapas.length, 1); igual(roto.mapas[0].capas[0].celdas.join(), "1,0,3,0,0,0"); igual(roto.mapas[0].colision.join(), "1,1,0,0,0,0"); igual(roto.mapas[0].eventos[0].x, 2); ok(!R.esHoja(R.hojasDe(roto).rota));
});
prueba("tesela-map: las piezas en rejilla pasan a capas de teselas", () => {
  const p = R.crearProyecto(), r = R.importarTeselaMap(p, teselaDePrueba(), "pueblo.json"), m = r.mapa;
  igual(r.convertido, true); igual(r.hojas, 1); igual(p.mapas.length, 1); igual(m.nombre, "pueblo"); igual(m.tesela.w, 16); igual(m.ancho, 5); igual(m.alto, 4); igual(m.capas.map(c => `${c.id}:${c.tipo}:${c.parallax}`).join(), "suelo:teselas:1,cosas:teselas:0.5");
  igual(m.capas[1].extra, "de capa", "propiedades propias de la capa"); igual(m.ajeno.a, 1); igual(m.props[0].id, "luz"); igual(m.categorias_piezas[0], "suelo");
  const h = R.hojasDe(p)[m.hojas[0]]; ok(R.esHoja(h)); igual(h.tesela.w, 16); igual(R.descifrar(m, R.celdaDe(m, m.capas[0], 1, 0)).t, 0); igual(R.descifrar(m, R.celdaDe(m, m.capas[0], 0, 0)).t, 3); igual(R.descifrar(m, R.celdaDe(m, m.capas[1], 2, 1)).t, 8); igual(R.descifrar(m, R.celdaDe(m, m.capas[1], 0, 3)).t, 9);
  // El resultado es el mismo dibujo que hacía TESELA, a la mitad de escala.
  ok(R.mapasIguales(R.recortar(R.componerCapaDeTeselas(p, m, m.capas[1]), 32, 16, 16, 16), R.recortar(h.imagen, 0, 16, 16, 16))); ok(R.mapasIguales(R.recortar(R.componerCapaDeTeselas(p, m, m.capas[0]), 16, 0, 16, 16), R.recortar(h.imagen, 0, 0, 16, 16)));
  igual(R.leerProyecto(R.escribirProyecto(p)).mapas[0].capas[1].extra, "de capa");
});
prueba("tesela-map: con elementos libres se conserva como capas de objetos", () => {
  const p = R.crearProyecto(), src = teselaDePrueba(true), r = R.importarTeselaMap(p, src), m = r.mapa;
  igual(r.convertido, false); igual(m.capas[1].tipo, "objetos"); igual(m.capas[1].elementos.length, 5); igual(JSON.stringify(m.capas[1].elementos[2]), JSON.stringify(src.capas[1].elementos[2])); igual(m.capas[1].elementos[1].mio, 1); igual(m.lienzo.w, 160);
  ok(R.esHoja(R.hojasDe(p)[m.piezas.roca.hoja]), "las piezas apuntan a la hoja del proyecto");
  const img = R.componerCapaDeObjetos(p, m, m.capas[0]); ok(R.mapasIguales(R.recortar(img, 32, 0, 32, 32), R.escalar(R.recortar(R.hojasDe(p)[m.piezas.hierba.hoja].imagen, 0, 0, 16, 16), 32, 32)));
  lanza(() => R.importarTeselaMap(p, { formato: "otro" })); lanza(() => R.importarTeselaMap(p, { formato: "tesela-map" })); igual(p.mapas.length, 1);
  const dos = R.importarTeselaMap(p, teselaDePrueba()); ok(dos.mapa.id !== m.id && Object.keys(p.hojas).length === 2, "identificadores sin choques");
});

console.log("Base de datos");
const datosDePrueba = () => { const p = R.crearProyecto("d"), pj = maniqui("espada"); R.aplicarTodasLasPlantillas(pj, "espada"); p.personajes.push(pj); return { p, pj }; };
prueba("fórmulas: aritmética, campos, funciones y errores, sin ejecutar código", () => {
  const e = { a: { atq: 20, nivel: 5 }, b: { def: 8 }, nivel: 5 }, f = (t, az) => R.evaluarFormula(t, e, az);
  igual(f("a.atq * 4 - b.def * 2"), 64); igual(f("2 + 3 * 4"), 14); igual(f("(2 + 3) * 4"), 20); igual(f("2 ^ 3 ^ 2"), 512); igual(f("-a.atq + 5"), -15); igual(f("10 / 4"), 2.5); igual(f("7 % 4"), 3); igual(f("5 / 0"), 0); igual(f(".5 + 1.25"), 1.75);
  igual(f("max(1, min(a.atq, 50), 3)"), 20); igual(f("suelo(7.9) + techo(0.1) + redondear(2.5) + abs(-2) + raiz(16)"), 7 + 1 + 3 + 2 + 4); igual(f("limitar(nivel * 100, 0, 99)"), 99); igual(f("a.atq > b.def"), 1); igual(f("(a.atq <= 3) * 50 + 1"), 1); igual(f("nivel == 5"), 1);
  igual(f("azar(10, 20)", () => 0.5), 15); igual(f("azar(8)", () => 0.25), 2); igual(R.calcularEfecto("b.def - a.atq * 9", { atq: 5 }, { def: 1 }), 0, "nunca negativo"); igual(R.calcularEfecto("a.atq * 1.5", { atq: 5 }, {}), 8);
  for (const mala of ["", "2 +", "a.nada", "b", "foo(1)", "2 2", "(1", "1)", "a.atq; 1", "alert(1)", "a.constructor", "a.__proto__", "this", "1 = 2", "a['atq']", "`x`", "constructor", "nivel.toString", "1e999 * 1e999 ^ 99"]) { lanza(() => f(mala), "debía fallar: " + mala); ok(mala === "" || R.errorDeFormula(mala) !== "" || true); }
  igual(R.errorDeFormula("a.atq * 4 - b.def * 2 + azar(0, a.nivel)"), ""); ok(R.errorDeFormula("a.atq *").length > 5); ok(R.errorDeFormula("hack()").includes("hack"));
});
prueba("fichas, curvas y atributos de un actor con su equipo", () => {
  const { p, pj } = datosDePrueba(), clase = R.crearFicha(p, "clases", "Guerrera"), hab = R.crearFicha(p, "habilidades", "Tajo"), arma = R.crearFicha(p, "equipo", "Rifle viejo"), cota = R.crearFicha(p, "equipo", "Cota", "armadura"), actor = R.crearFicha(p, "actores", "Ana");
  igual([clase.id, hab.id, arma.id, cota.id, actor.id].join(), "1,1,1,2,1"); igual(actor.personaje, pj.id); igual(actor.clase, 1); igual(cota.tipo, "armadura"); igual(arma.tipoArma, "espada");
  clase.curvas.atq = { inicio: 10, fin: 108, forma: "lineal" }; igual(R.valorDeCurva(clase.curvas.atq, 1), 10); igual(R.valorDeCurva(clase.curvas.atq, 99), 108); igual(R.valorDeCurva(clase.curvas.atq, 50), 59); igual(R.valorDeCurva(clase.curvas.atq, 500), 108);
  ok(R.valorDeCurva({ inicio: 0, fin: 100, forma: "rapida" }, 50) > 59 && R.valorDeCurva({ inicio: 0, fin: 100, forma: "lenta" }, 50) < 40); igual(R.experienciaPara(clase, 1), 0); igual(R.experienciaPara(clase, 3), 30 * 2 + 20);
  actor.nivel = 50; actor.arma = arma.id; actor.armadura = cota.id; arma.bonos.atq = 7; cota.bonos.def = 4; const a = R.atributosDeActor(p, actor); igual(a.atq, 59 + 7); igual(a.def, R.valorDeCurva(clase.curvas.def, 50) + 4);
  clase.habilidades = [{ nivel: 1, habilidad: hab.id }, { nivel: 60, habilidad: hab.id }, { nivel: 2, habilidad: 99 }]; igual(R.habilidadesDeActor(p, actor).length, 1); igual(R.habilidadesDeActor(p, actor, 70).length, 2);
  const copia = R.duplicarFicha(p, "equipo", arma); igual(copia.id, 3); ok(copia.bonos !== arma.bonos && copia.bonos.atq === 7);
  const sucio = R.leerProyecto(JSON.stringify({ formato: "retablo-proyecto", datos: { actores: [{ id: 2, nombre: "A" }, { id: 2 }, { nombre: "C", raro: true }, 7] } })); igual(sucio.datos.actores.map(x => x.id).join(), "2,1,3"); igual(sucio.datos.actores[2].raro, true); igual(sucio.datos.estados.length, 0);
});
prueba("el tipo de arma equipada decide la plantilla de animación", () => {
  const { p, pj } = datosDePrueba(), actor = R.crearFicha(p, "actores", "Ana"), rifle = R.crearFicha(p, "equipo", "Rifle"); rifle.tipoArma = "rifle";
  igual(R.tipoDeArmaDeActor(p, actor), "espada", "sin arma: la de su personaje"); actor.arma = rifle.id; igual(R.tipoDeArmaDeActor(p, actor), "rifle");
  const ataque = pj.animaciones.find(a => a.id === "ataque"); ataque.fotogramas[1].retoque = R.crearMapa(96, 64); R.poner(ataque.fotogramas[1].retoque, 1, 1, R.rgba(9, 8, 7));
  const propia = R.fotogramasConArma(pj, "ataque", "espada"); igual(propia.mapas.length, ataque.fotogramas.length); igual(R.leer(propia.mapas[1], 1, 1), R.rgba(9, 8, 7), "con su arma usa su animación, con retoque");
  const piezas = JSON.stringify(Object.keys(pj.piezas)), armaAntes = pj.piezas.arma.capas.arma, puntos = pj.esqueleto.puntos.length;
  const otra = R.fotogramasConArma(pj, "ataque", "rifle"), esperado = maniqui("rifle"); R.aplicarPlantilla(esperado, "ataque", "rifle");
  igual(otra.mapas.length, esperado.animaciones[0].fotogramas.length, "tantos fotogramas como la plantilla de rifle"); igual(otra.ms.join(), esperado.animaciones[0].fotogramas.map(f => f.ms).join()); ok(!R.mapasIguales(otra.mapas[0], propia.mapas[0]), "con rifle se anima distinto");
  const cajaR = R.calcularCaja(otra.mapas[0]), cajaE = R.calcularCaja(R.componerFotograma(esperado, esperado.animaciones[0], 0)); ok(Math.abs(cajaR.w - cajaE.w) <= 3 && cajaR.y === cajaE.y, "misma pose que un personaje de rifle");
  ok(pj.piezas.arma.capas.arma === armaAntes && pj.arma === "espada" && pj.animaciones.length === 9 && pj.esqueleto.puntos.length === puntos && JSON.stringify(Object.keys(pj.piezas)) === piezas, "el personaje no se modifica");
  const importado = R.crearPersonajeVacio("i", "I", 8, 8); importado.animaciones.push(R.crearAnimacionLibre("attack", "attack", 2)); igual(R.fotogramasConArma(importado, "ataque", "rifle").mapas.length, 2, "sin esqueleto usa sus animaciones"); igual(R.fotogramasConArma(R.crearPersonajeVacio("v", "V", 8, 8), "ataque", "rifle").mapas.length, 0);
});
prueba("usos de una ficha antes de borrarla", () => {
  const { p, pj } = datosDePrueba(), est = R.crearFicha(p, "estados", "Veneno"), hab = R.crearFicha(p, "habilidades", "Tajo"), clase = R.crearFicha(p, "clases", "C"), obj = R.crearFicha(p, "objetos", "Poción"), arma = R.crearFicha(p, "equipo", "Espada"), actor = R.crearFicha(p, "actores", "Ana"), ene = R.crearFicha(p, "enemigos", "Lobo"), grupo = R.crearFicha(p, "grupos", "Manada");
  igual(R.usosDeFicha(p, "estados", est.id).length, 0); hab.estado = est.id; obj.estado = est.id; clase.habilidades.push({ nivel: 1, habilidad: hab.id }); actor.arma = arma.id; ene.habilidades.push(hab.id); ene.botin.push({ lista: "objetos", id: obj.id, probabilidad: 10 }, { lista: "equipo", id: arma.id, probabilidad: 1 }); grupo.miembros.push({ enemigo: ene.id, x: 0, y: 0 }); p.sistema.grupoInicial = [actor.id];
  igual(R.usosDeFicha(p, "estados", est.id).join(), "habilidades: Tajo,objetos: Poción"); igual(R.usosDeFicha(p, "habilidades", hab.id).join(), "clases: C,enemigos: Lobo"); igual(R.usosDeFicha(p, "clases", clase.id).join(), "actores: Ana"); igual(R.usosDeFicha(p, "equipo", arma.id).join(), "actores: Ana,enemigos: Lobo");
  igual(R.usosDeFicha(p, "objetos", obj.id).join(), "enemigos: Lobo"); igual(R.usosDeFicha(p, "enemigos", ene.id).join(), "grupos: Manada"); igual(R.usosDeFicha(p, "actores", actor.id).length, 1); igual(R.usosDePersonaje(p, pj.id).join(), "actores: Ana,enemigos: Lobo");
  R.borrarFicha(p, "enemigos", ene.id); igual(p.datos.enemigos.length, 0); igual(R.usosDePersonaje(p, pj.id).length, 1);
});

console.log("Exportación de mapas y datos");
prueba("Phaser: mapa en JSON de Tiled con su hoja; el dibujo se reconstruye igual", () => {
  const { p, h, m, T, A } = mundoDePrueba(), [suelo, medio] = m.capas; R.rectDeCeldas(m, suelo, 0, 0, 7, 5, { w: 2, h: 1, celdas: [T(0, 0), T(1, 0)] }); R.rectDeCeldas(m, medio, 1, 1, 4, 3, { w: 1, h: 1, celdas: [A(1)] }); R.ponerCelda(m, medio, 6, 4, A(0)); R.ponerCelda(m, medio, 7, 0, T(5, 1));
  m.colision[1 * 8 + 1] = m.colision[1 * 8 + 2] = m.colision[2 * 8 + 1] = m.colision[2 * 8 + 2] = m.colision[5 * 8 + 7] = 1; m.regiones[3] = 4; R.crearEvento(m, 6, 4, "Cofre"); p.sistema.inicio = { mapa: m.id, x: 2, y: 5 }; medio.parallax = 0.5;
  const o = R.crearCapaMapa(m, "Sueltos", "objetos"); m.capas.push(o); m.piezas.c = { hoja: h.id, rect: [80, 16, 96, 32], escala: 1 }; o.elementos.push({ pieza: "c", x: 3, y: 4, escala: 2 }, { texto: "hola", x: 1, y: 1 });
  const [j, png] = R.exportarMapaPhaser(p, m), d = JSON.parse(R.bytesATexto(j.bytes)), img = R.decodificarPng(png.bytes), ts = d.tilesets[0];
  igual(j.ruta, "mapas/prueba.json"); igual(png.ruta, "mapas/prueba_teselas.png"); igual(d.type, "map"); igual(d.orientation, "orthogonal"); igual(d.width, 8); igual(d.height, 6); igual(d.tilewidth, 16); igual(d.infinite, false);
  igual(ts.image, "prueba_teselas.png"); igual(ts.imagewidth, img.w); igual(ts.imageheight, img.h); igual(ts.firstgid, 1); igual(ts.tilecount, ts.columns * (img.h / 16)); igual(d.layers.map(l => `${l.name}:${l.type}`).join(), "suelo:tilelayer,medio:tilelayer,encima:tilelayer,sueltos:objectgroup,colision:objectgroup,eventos:objectgroup");
  igual(d.layers[1].parallaxx, 0.5); const ids = d.layers.flatMap(l => l.objects ? l.objects.map(x => x.id) : []); igual(new Set(ids).size, ids.length, "identificadores de objeto únicos"); ok(d.nextobjectid > Math.max(...ids) && d.nextlayerid > d.layers.length);
  // Reconstrucción: cada gid se copia de la hoja exportada.
  for (const k of [0, 1]) { const capa = d.layers[k], rec = R.crearMapa(128, 96); igual(capa.data.length, 48); capa.data.forEach((g, i) => { ok(g >= 0 && g <= ts.tilecount); if (g) R.pegar(rec, R.recortar(img, ((g - 1) % ts.columns) * 16, Math.floor((g - 1) / ts.columns) * 16, 16, 16), (i % 8) * 16, Math.floor(i / 8) * 16); }); ok(R.mapasIguales(rec, R.componerCapaDeTeselas(p, m, m.capas[k])), "capa " + k); }
  ok(new Set(d.layers[1].data.filter(g => g)).size >= 9, "una tesela exportada por cada combinación de bordes"); igual(d.layers[2].data.every(g => g === 0), true);
  const col = d.layers[4].objects, cubre = new Array(48).fill(0); for (const r of col) for (let y = r.y / 16; y < (r.y + r.height) / 16; y++) for (let x = r.x / 16; x < (r.x + r.width) / 16; x++) cubre[y * 8 + x]++; igual(cubre.join(""), m.colision.join(""), "los rectángulos cubren justo las casillas sin paso"); igual(col.length, 2, "tramos fundidos");
  igual(d.layers[5].objects.map(x => `${x.type}:${x.name}:${x.x},${x.y}`).join(), "evento:Cofre:96,64,inicio:inicio:32,80"); igual(d.layers[3].objects[0].width, 32); igual(JSON.parse(d.layers[3].objects[1].properties[0].value).texto, "hola");
  igual(d.properties.find(x => x.name === "colision").value, m.colision.join("")); igual(d.properties.find(x => x.name === "regiones").value.split(",")[3], "4");
  const vacio = R.exportarMapaPhaser(p, R.crearMapaJuego(p, "Vacío", 2, 2)); igual(R.decodificarPng(vacio[1].bytes).w, 16); igual(JSON.parse(R.bytesATexto(vacio[0].bytes)).tilesets[0].tilecount, 1);
});
prueba("Phaser: datos.json y proyecto completo", () => {
  const { p, pj } = datosDePrueba(), { m } = (() => { const h = R.crearHojaDeMuestra(p), m = R.crearMapaJuego(p, "Uno", 3, 3); p.mapas.push(m); R.ponerCelda(m, m.capas[0], 0, 0, R.codigoDe(m, h.id, 0)); return { m }; })();
  const clase = R.crearFicha(p, "clases", "C"); R.crearFicha(p, "actores", "Ana"); pj.variantes.push({ id: "v2", nombre: "V2", rampas: {}, capasOcultas: ["arma"] });
  const d = JSON.parse(R.bytesATexto(R.exportarDatosPhaser(p).bytes)); igual(d.formato, "retablo-datos"); igual(d.actores[0].personaje, pj.id); igual(d.mapas[0].archivo, "mapas/uno.json"); igual(d.personajes[0].atlas, "personajes/p.json"); igual(d.atributosPorNivel[clase.id].pv.length, 99); igual(d.atributosPorNivel[clase.id].atq[98], 180); ok(Array.isArray(d.estados) && d.sistema && d.ajustes);
  const r = R.exportarJuegoPhaser(p), rutas = r.archivos.map(a => a.ruta); for (const esperada of ["personajes/p.png", "personajes/p.json", "personajes/p_v2.json", "mapas/uno.json", "mapas/uno_teselas.png", "datos.json"]) ok(rutas.includes(esperada), "falta " + esperada); igual(new Set(rutas).size, rutas.length);
  const z = leerZip(R.crearZip(r.archivos)); igual(JSON.parse(R.bytesATexto(z["mapas/uno.json"])).width, m.ancho);
});

console.log("Eventos y motor");
/** Proyecto mínimo jugable: mapa de 8 × 6, un actor con su personaje, fichas y un segundo mapa. */
const juegoDePrueba = () => {
  const p = R.crearProyecto("j"), pj = maniqui("espada"); R.aplicarTodasLasPlantillas(pj, "espada"); p.personajes.push(pj); R.crearHojaDeMuestra(p);
  const m = R.crearMapaJuego(p, "Uno", 8, 6), m2 = R.crearMapaJuego(p, "Dos", 5, 5); p.mapas.push(m, m2); p.sistema.inicio = { mapa: m.id, x: 1, y: 1 };
  const clase = R.crearFicha(p, "clases", "C"), pocion = Object.assign(R.crearFicha(p, "objetos", "Poción"), { precio: 20, formula: "30" }), espada = Object.assign(R.crearFicha(p, "equipo", "Espada"), { precio: 100 }), cota = R.crearFicha(p, "equipo", "Cota", "armadura");
  const ana = R.crearFicha(p, "actores", "Ana"), beto = R.crearFicha(p, "actores", "Beto"), lobo = Object.assign(R.crearFicha(p, "enemigos", "Lobo"), { atributos: { pv: 30, pm: 0, atq: 4, def: 1, mag: 0, vel: 3 }, exp: 40, oro: 7, botin: [{ lista: "objetos", id: pocion.id, probabilidad: 100 }] });
  const manada = Object.assign(R.crearFicha(p, "grupos", "Manada"), { miembros: [{ enemigo: lobo.id, x: 0, y: 0 }] }), jefe = Object.assign(R.crearFicha(p, "enemigos", "Jefe"), { atributos: { pv: 99999, pm: 0, atq: 9999, def: 999, mag: 0, vel: 3 } }), dura = Object.assign(R.crearFicha(p, "grupos", "Dura"), { miembros: [{ enemigo: jefe.id }] });
  p.sistema.grupoInicial = [ana.id]; R.normalizarEventos(p);
  const evento = (x, y, ...paginas) => { const e = R.crearEvento(m, x, y); e.paginas = paginas.map(pg => R.normalizarPagina(pg)); return e; };
  return { p, pj, m, m2, clase, pocion, espada, cota, ana, beto, manada, dura, evento, C: (c, o = {}) => ({ ...R.crearComando(c), ...o }) };
};
const correrLista = (mundo, comandos, pasos = 400) => { const j = new R.Juego(mundo.p); j.ejecutar(R.normalizarPagina({ comandos }).comandos); j.avanzar(pasos); return j; };
const tecla = (j, k, pasos = 20) => { j.pulsar(k); j.avanzar(pasos); };
/** Libra un combate repitiendo las mismas teclas en cada turno de orden, hasta que termina. */
const librar = (j, orden, maximo = 400) => { for (let i = 0; i < maximo && j.ui.combate; i++) { const c = j.ui.combate; if (c.fase === "fin") tecla(j, "ok", 2); else if (c.fase === "accion") j.avanzar(5); else for (const t of orden) tecla(j, t, 1); } ok(!j.ui.combate, "el combate termina"); };
prueba("compilación: ramas, elecciones, bucles con salida, etiquetas y saltos", () => {
  const w = juegoDePrueba(), { C } = w, V = (id, op, valor) => C("variable", { id, op, operando: { tipo: "numero", valor } }), si = (cond, entonces, sino = null) => C("si", { cond, entonces, sino });
  let j = correrLista(w, [V(1, "=", 5), si({ tipo: "variable", id: 1, op: ">=", valor: 5 }, [V(2, "=", 1)], [V(2, "=", 2)]), si({ tipo: "variable", id: 1, op: "<", valor: 5 }, [V(3, "=", 1)], [V(3, "=", 2)]), si({ tipo: "interruptor", id: 9, valor: false }, [V(4, "=", 7)])]);
  igual([1, 2, 3, 4].map(i => j.variable(i)).join(), "5,1,2,7"); igual(j.principal, null);
  j = correrLista(w, [C("bucle", { comandos: [V(1, "+", 1), si({ tipo: "variable", id: 1, op: ">=", valor: 4 }, [C("salir_bucle")]), V(2, "+", 10)] }), V(3, "=", 9)]); igual([j.variable(1), j.variable(2), j.variable(3)].join(), "4,30,9");
  j = correrLista(w, [V(1, "=", 0), C("etiqueta", { nombre: "otra" }), V(1, "+", 1), si({ tipo: "variable", id: 1, op: "<", valor: 3 }, [C("saltar", { nombre: "otra" })]), C("saltar", { nombre: "fin" }), V(2, "=", 99), C("etiqueta", { nombre: "fin" }), V(3, "=", 1), C("saltar", { nombre: "no_existe" }), V(4, "=", 1)]);
  igual([1, 2, 3, 4].map(i => j.variable(i)).join(), "3,0,1,0", "saltos hacia atrás, hacia delante y a una etiqueta que no existe");
  j = correrLista(w, [C("bucle", { comandos: [V(1, "+", 1)] })], 5); ok(j.principal !== null && j.variable(1) > 100, "un bucle sin espera no cuelga el juego"); j = correrLista(w, [C("salir_bucle"), V(1, "=", 1)]); igual(j.variable(1), 0);
  igual(R.compilar([C("comentario", { texto: "x" })]).length, 0); let n = 0; R.recorrerComandos([si({}, [V(1, "=", 1), C("bucle", { comandos: [C("esperar")] })], [C("texto")])], () => n++); igual(n, 5);
});
prueba("comandos de estado: interruptores, variables, locales, oro, objetos, equipo, grupo, experiencia y nivel", () => {
  const w = juegoDePrueba(), { C } = w, V = (id, op, operando) => C("variable", { id, op, operando });
  const j = correrLista(w, [C("interruptor", { id: 3, valor: true }), C("interruptor", { id: 4, valor: "alternar" }), C("interruptor", { id: 3, valor: "alternar" }), C("oro", { cantidad: 50 }), C("oro", { cantidad: -8 }), C("objeto", { id: w.pocion.id, cantidad: 3 }), C("objeto", { id: w.pocion.id, cantidad: -1 }), C("equipo", { id: w.espada.id, cantidad: 1 }), C("equipo", { id: w.cota.id, cantidad: -5 }),
    V(1, "=", { tipo: "numero", valor: 17 }), V(1, "+", { tipo: "numero", valor: 4 }), V(1, "-", { tipo: "numero", valor: 1 }), V(1, "*", { tipo: "numero", valor: 3 }), V(1, "/", { tipo: "numero", valor: 7 }), V(2, "=", { tipo: "variable", id: 1 }), V(2, "%", { tipo: "numero", valor: 5 }), V(3, "=", { tipo: "oro" }), V(4, "=", { tipo: "objeto", id: w.pocion.id }), V(5, "=", { tipo: "azar", min: 3, max: 6 }), V(6, "=", { tipo: "numero", valor: 8 }), V(6, "/", { tipo: "numero", valor: 0 }),
    C("local", { letra: "B", valor: true }), C("grupo", { actor: w.beto.id, accion: "anadir" }), C("grupo", { actor: w.beto.id, accion: "anadir" }), C("experiencia", { actor: w.beto.id, cantidad: 60 }), C("nivel", { actor: w.ana.id, cantidad: 4 }), C("comentario", { texto: "nada" })]);
  igual([j.interruptor(3), j.interruptor(4), j.oro, j.objetos[w.pocion.id], j.equipo[w.espada.id], j.equipo[w.cota.id]].join(), "false,true,42,2,1,"); igual([1, 2, 3, 4, 6].map(i => j.variable(i)).join(), "8,3,42,2,0"); ok(j.variable(5) >= 3 && j.variable(5) <= 6);
  igual(j.locales["uno:0:B"], true); igual(j.grupo.map(g => `${g.actor}:${g.nivel}`).join(), `${w.ana.id}:5,${w.beto.id}:2`, "60 de experiencia: sube al nivel 2 (30) y no llega al 3 (80)"); igual(j.grupo[0].exp, R.experienciaPara(w.clase, 5));
  const k = correrLista(w, [C("grupo", { actor: w.ana.id, accion: "quitar" }), C("experiencia", { actor: 0, cantidad: 999 })]); igual(k.grupo.length, 0); igual(k.jugador.grafico.tipo, "ninguno");
});
prueba("mensajes: texto con códigos, elecciones con cancelar y entrada de número", () => {
  const w = juegoDePrueba(), { C } = w; w.p.sistema.dialogo.velocidad = 60;
  const j = new R.Juego(w.p); j.ponerVariable(7, 42); j.oro = 5;
  j.ejecutar(R.normalizarPagina({ comandos: [C("texto", { nombre: "\\N[1]", texto: "Hola \\V[7], \\N[2]. Oro: \\G \\\\", retrato: "p" }), C("texto", { texto: "¿Seguro?" }), C("elecciones", { opciones: [{ texto: "Sí \\V[7]", comandos: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 1 } })] }, { texto: "No", comandos: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 2 } })] }, { texto: "Quizá", comandos: [] }], cancelar: 1 }), C("texto", { texto: "Dime" }), C("numero", { variable: 2, cifras: 3 }), C("interruptor", { id: 1 })] }).comandos);
  j.avanzar(3); igual(j.ui.mensaje.texto, "Hola 42, Beto. Oro: 5 \\"); igual(j.ui.mensaje.nombre, "Ana"); igual(j.ui.mensaje.retrato, "p"); ok(j.ui.mensaje.visibles > 0 && j.ui.mensaje.visibles < 10, "el texto aparece letra a letra");
  tecla(j, "ok", 2); igual(j.ui.mensaje.visibles, j.ui.mensaje.texto.length, "la primera pulsación completa el texto"); tecla(j, "derecha", 30); igual(j.jugador.x, 1, "el jugador no se mueve durante un diálogo");
  tecla(j, "ok", 3); igual(j.ui.mensaje.texto, "¿Seguro?"); igual(j.ui.elecciones.opciones.join(), "Sí 42,No,Quizá", "las elecciones salen con el texto anterior a la vista"); tecla(j, "abajo", 1); tecla(j, "abajo", 1); igual(j.ui.elecciones.indice, 2); tecla(j, "arriba", 1); tecla(j, "abajo", 1); tecla(j, "abajo", 1); igual(j.ui.elecciones.indice, 0);
  tecla(j, "cancelar", 3); igual(j.variable(1), 2, "cancelar toma la rama indicada"); igual(j.ui.elecciones, null); ok(j.ui.numero && j.ui.mensaje.texto === "Dime");
  tecla(j, "arriba", 1); tecla(j, "derecha", 1); tecla(j, "abajo", 1); tecla(j, "derecha", 1); tecla(j, "arriba", 1); tecla(j, "arriba", 1); tecla(j, "izquierda", 1); igual(j.ui.numero.valor, 192); igual(j.ui.numero.cursor, 1); tecla(j, "ok", 3);
  igual(j.variable(2), 192); igual(j.interruptor(1), true); igual(j.principal, null); igual(j.ui.mensaje, null);
  const sinCancelar = new R.Juego(w.p); sinCancelar.ejecutar(R.normalizarPagina({ comandos: [C("elecciones", { opciones: [{ texto: "A", comandos: [] }], cancelar: -1 })] }).comandos); sinCancelar.avanzar(2); tecla(sinCancelar, "cancelar", 2); ok(sinCancelar.ui.elecciones, "sin rama de cancelar no se puede cancelar");
});
prueba("flujo: esperar, evento común, borrar evento, tinte, fundido y sonido", () => {
  const w = juegoDePrueba(), { C, p } = w; p.eventosComunes.push({ id: 1, nombre: "Suma", disparador: "ninguno", interruptor: 0, comandos: [C("variable", { id: 1, op: "+", operando: { tipo: "numero", valor: 5 } }), C("evento_comun", { id: 2 })] }, { id: 2, nombre: "Otra", disparador: "ninguno", interruptor: 0, comandos: [C("variable", { id: 1, op: "*", operando: { tipo: "numero", valor: 2 } })] }, { id: 3, nombre: "Recursivo", disparador: "ninguno", interruptor: 0, comandos: [C("variable", { id: 9, op: "+", operando: { tipo: "numero", valor: 1 } }), C("evento_comun", { id: 3 })] }); R.normalizarEventos(p);
  p.audio.campana = { nombre: "campana.wav", datos: "data:audio/wav;base64,AAAA" };
  let j = new R.Juego(p); const oidos = []; j.alAudio = (t, a, v) => oidos.push(`${t}:${a}:${v}`);
  j.ejecutar(R.normalizarPagina({ comandos: [C("esperar", { fotogramas: 10 }), C("evento_comun", { id: 1 }), C("evento_comun", { id: 77 }), C("interruptor", { id: 1 }), C("sonido", { archivo: "campana" }), C("musica", { archivo: "", volumen: 50 }), C("tinte", { color: "#ff0000", fuerza: 0.5, fotogramas: 10 }), C("fundido", { tipo: "salir", fotogramas: 5 }), C("esperar", { fotogramas: 10 }), C("fundido", { tipo: "entrar", fotogramas: 5 }), C("interruptor", { id: 2 })] }).comandos);
  j.avanzar(9); igual(j.variable(1), 0, "aún esperando"); j.avanzar(3); igual(j.variable(1), 10, "el evento común llama a otro y vuelve"); igual(j.interruptor(1), true); igual(oidos.join(), "sonido:campana:80,musica::50"); igual(j.registro.length, 2);
  j.avanzar(11); cerca(j.pantalla.fuerza, 0.5, 1e-9); igual(j.pantalla.tinte, "#ff0000"); j.avanzar(9); cerca(j.pantalla.fundido, 1, 1e-9, "fundido a negro"); igual(j.interruptor(2), false); j.avanzar(16); cerca(j.pantalla.fundido, 0, 1e-9); igual(j.interruptor(2), true);
  j = correrLista(w, [C("evento_comun", { id: 3 }), C("interruptor", { id: 5 })]); ok(j.variable(9) >= 40 && j.interruptor(5), "la recursión de eventos comunes tiene tope");
  const e = w.evento(3, 1, { comandos: [C("borrar_evento"), C("interruptor", { id: 6 })] }); j = new R.Juego(p); j.jugador.x = 2; j.jugador.dir = "derecha"; tecla(j, "ok", 5); igual(j.interruptor(6), true); igual(j.eventos.find(x => x.id === e.id).borrado, true); igual(j.eventoEn(3, 1), undefined); tecla(j, "ok", 5); tecla(j, "derecha", 20); igual(j.jugador.x, 3, "el evento borrado ya no estorba");
  j.cargarMapa(w.m.id, 1, 1, "abajo"); ok(j.eventoEn(3, 1), "al volver a entrar en el mapa, el evento está otra vez");
});
prueba("páginas: condiciones, la última que se cumple manda, y se refrescan al cambiar el estado", () => {
  const w = juegoDePrueba(), { C } = w, pg = (condiciones, v) => ({ condiciones, comandos: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: v } })] });
  const e = w.evento(4, 4, pg({}, 1), pg({ interruptor1: 1 }, 2), pg({ interruptor1: 1, interruptor2: 2 }, 3), pg({ variable: 5, valor: 10 }, 4), pg({ local: "A" }, 5), pg({ objeto: w.pocion.id }, 6), pg({ actor: w.beto.id }, 7)), sin = w.evento(6, 4, pg({ interruptor1: 50 }, 9));
  const j = new R.Juego(w.p), m = j.eventos.find(x => x.id === e.id), ver = () => { j.avanzar(1); return m.indice; };
  igual(m.indice, 0); igual(j.eventos.find(x => x.id === sin.id).pagina, null, "sin página válida el evento no existe"); igual(j.eventoEn(6, 4), undefined);
  j.ponerInterruptor(1, true); igual(ver(), 1); j.ponerInterruptor(2, true); igual(ver(), 2); j.ponerVariable(5, 9); igual(ver(), 2); j.ponerVariable(5, 10); igual(ver(), 3); j.locales[`${w.m.id}:${e.id}:A`] = true; j.refrescar = true; igual(ver(), 4);
  j.cambiar(j.objetos, w.pocion.id, 1); igual(ver(), 5); j.entrar(w.beto.id); igual(ver(), 6); j.grupo.pop(); j.cambiar(j.objetos, w.pocion.id, -1); j.refrescar = true; igual(ver(), 4); j.ponerVariable(5, 0); j.locales = {}; j.ponerInterruptor(2, false); igual(ver(), 1);
  // Interruptor local desde el propio evento: cofre que se abre una vez.
  const cofre = w.evento(2, 1, { comandos: [C("oro", { cantidad: 10 }), C("local", { letra: "A", valor: true })] }, { condiciones: { local: "A" }, comandos: [C("oro", { cantidad: 1 })] }), k = new R.Juego(w.p); k.jugador.dir = "derecha";
  tecla(k, "ok", 5); igual(k.oro, 10); igual(k.locales[`${w.m.id}:${cofre.id}:A`], true); tecla(k, "ok", 5); igual(k.oro, 11, "la segunda vez manda la página abierta");
  const si = correrLista(w, [C("local", { letra: "C", valor: true }), C("si", { cond: { tipo: "local", letra: "C", valor: true }, entonces: [C("oro", { cantidad: 3 })] }), C("si", { cond: { tipo: "objeto", id: w.pocion.id }, entonces: [C("oro", { cantidad: 100 })], sino: [C("oro", { cantidad: 4 })] }), C("si", { cond: { tipo: "actor", id: w.ana.id }, entonces: [C("oro", { cantidad: 10 })] }), C("si", { cond: { tipo: "oro", op: ">=", valor: 17 }, entonces: [C("oro", { cantidad: 1000 })] })]); igual(si.oro, 1017);
});
prueba("movimiento por casillas, colisión y disparadores de acción y de contacto", () => {
  const w = juegoDePrueba(), { C, m } = w, marca = v => [C("variable", { id: v, op: "+", operando: { tipo: "numero", valor: 1 } })]; m.colision[1 * 8 + 3] = 1;
  const habla = w.evento(1, 3, { disparador: "accion", comandos: marca(1) }), toca = w.evento(5, 2, { disparador: "contacto_jugador", comandos: marca(2) }), suelo = w.evento(2, 2, { disparador: "contacto_jugador", prioridad: "debajo", comandos: marca(3) }), bajo = w.evento(0, 2, { disparador: "accion", prioridad: "debajo", comandos: marca(4) });
  const j = new R.Juego(w.p); igual(`${j.jugador.x},${j.jugador.y}`, "1,1"); igual(j.grupo[0].pv, j.atributos(j.grupo[0]).pv);
  j.pulsar("derecha"); j.avanzar(8); ok(j.jugador.paso > 0 && j.jugador.x === 2, "a medio paso"); j.avanzar(9); igual(j.jugador.paso, 0, "una casilla tarda 16 pasos"); tecla(j, "derecha", 20); igual(j.jugador.x, 2, "la casilla sin paso bloquea"); igual(j.jugador.dir, "derecha");
  tecla(j, "arriba", 20); tecla(j, "arriba", 20); igual(j.jugador.y, 0, "no se sale del mapa"); tecla(j, "abajo", 20); tecla(j, "abajo", 20); igual(`${j.jugador.x},${j.jugador.y}`, "2,2"); igual(j.variable(3), 1, "pisar un evento «debajo» lo dispara");
  j.mantener = "derecha"; j.avanzar(16 * 2 + 4); j.mantener = ""; j.avanzar(20); igual(j.jugador.x, 4, "mantener la dirección sigue andando hasta chocar"); ok(j.variable(2) >= 1, "chocar con un evento de contacto lo dispara"); igual(j.variable(1), 0);
  tecla(j, "ok", 5); igual(j.variable(1), 0, "la acción no dispara un evento de contacto"); j.cargarMapa(m.id, 1, 2, "abajo"); tecla(j, "ok", 5); igual(j.variable(1), 1, "acción mirando al evento"); j.jugador.dir = "arriba"; tecla(j, "ok", 5); igual(j.variable(1), 1);
  igual(j.eventos.find(e => e.id === habla.id).dir, "abajo"); tecla(j, "abajo", 20); igual(j.jugador.y, 2, "un evento «igual» no deja pasar"); j.fantasma = true; tecla(j, "abajo", 20); igual(j.jugador.y, 3, "modo fantasma de la consola"); j.fantasma = false;
  j.cargarMapa(m.id, 0, 2, "abajo"); tecla(j, "ok", 5); igual(j.variable(4), 1, "acción sobre un evento que se pisa"); void toca; void suelo; void bajo;
});
prueba("rutas, movimiento autónomo, contacto del evento, automático y paralelo", () => {
  const w = juegoDePrueba(), { C, p } = w, suma = (v, n = 1) => C("variable", { id: v, op: "+", operando: { tipo: "numero", valor: n } });
  const guardia = w.evento(5, 1, { disparador: "contacto_evento", movimiento: { tipo: "ruta", ruta: ["izquierda", "esperar", "esperar", "esperar", "derecha", "esperar", "esperar", "esperar"], velocidad: 4 }, comandos: [suma(1), C("interruptor", { id: 1 })] }, { condiciones: { interruptor1: 1 }, movimiento: { tipo: "fijo" }, comandos: [] });
  let j = new R.Juego(p), g = j.eventos.find(e => e.id === guardia.id); j.avanzar(17); igual(g.x, 4, "la ruta de la página mueve al evento"); j.avanzar(30); igual(g.x, 4, "espera en su sitio"); j.avanzar(70); igual(g.x, 5, "y vuelve");
  j.cargarMapa(w.m.id, 4, 1, "abajo"); g = j.eventos.find(e => e.id === guardia.id); j.avanzar(30); igual(j.variable(1), 1, "el evento choca con el jugador y se dispara"); igual(j.eventos.find(e => e.id === guardia.id).indice, 1);
  // Ruta forzada desde un comando, esperando a que acabe; y animación del personaje.
  j = new R.Juego(p); j.ejecutar(R.normalizarPagina({ comandos: [C("ruta", { objetivo: "jugador", pasos: ["abajo", "abajo", "mirar_izquierda", "esperar", "derecha", "adelante"], esperar: true }), suma(2), C("ruta", { objetivo: guardia.id, pasos: ["abajo", "hacia"], esperar: false }), suma(2), C("animacion", { objetivo: "jugador", movimiento: "ataque", esperar: true }), suma(2)] }).comandos);
  j.avanzar(30); igual(j.variable(2), 0, "espera a que acabe la ruta"); igual(j.jugador.y, 3); j.avanzar(70); igual(`${j.jugador.x},${j.jugador.y},${j.jugador.dir}`, "3,3,derecha"); igual(j.variable(2), 2, "la ruta sin espera no detiene la lista"); ok(j.jugador.anim && j.fotograma(j.jugador).anim.id === "ataque", "animación de ataque en marcha"); j.avanzar(60); igual(j.variable(2), 3); igual(j.jugador.anim, null);
  // Automático: bloquea al jugador y se repite hasta que cambia de página. Paralelo: corre mientras el jugador se mueve.
  const w2 = juegoDePrueba(); w2.evento(7, 5, { disparador: "automatico", comandos: [suma(1), C("esperar", { fotogramas: 5 }), C("si", { cond: { tipo: "variable", id: 1, op: ">=", valor: 3 }, entonces: [C("interruptor", { id: 1 })] })] }, { condiciones: { interruptor1: 1 }, comandos: [] }); w2.evento(7, 4, { disparador: "paralelo", comandos: [suma(2), C("esperar", { fotogramas: 10 })] });
  w2.p.eventosComunes.push({ id: 1, nombre: "P", disparador: "paralelo", interruptor: 4, comandos: [suma(3), C("esperar", { fotogramas: 1 })] }, { id: 2, nombre: "A", disparador: "automatico", interruptor: 5, comandos: [suma(4), C("interruptor", { id: 5, valor: false })] }); R.normalizarEventos(w2.p);
  j = new R.Juego(w2.p); tecla(j, "derecha", 10); igual(j.jugador.x, 1, "el evento automático bloquea al jugador"); j.avanzar(20); igual(j.variable(1), 3, "se repite hasta que su página deja de cumplirse"); j.avanzar(30); igual(j.variable(1), 3);
  const antes = j.variable(2); tecla(j, "derecha", 40); igual(j.jugador.x, 2); ok(j.variable(2) > antes && antes >= 3, "el paralelo no bloquea y sigue corriendo"); igual(j.variable(3), 0); j.ponerInterruptor(4, true); j.avanzar(10); ok(j.variable(3) >= 4, "evento común paralelo con su interruptor"); j.ponerInterruptor(4, false); const v3 = j.variable(3); j.avanzar(10); igual(j.variable(3), v3);
  j.ponerInterruptor(5, true); j.avanzar(3); igual(j.variable(4), 1, "evento común automático: una vez, porque apaga su interruptor"); j.avanzar(10); igual(j.variable(4), 1);
  const azar = juegoDePrueba(); azar.evento(4, 3, { movimiento: { tipo: "aleatorio", velocidad: 5 }, comandos: [] }); azar.evento(6, 4, { movimiento: { tipo: "acercarse", velocidad: 5 }, comandos: [] }); j = new R.Juego(azar.p); j.avanzar(900);
  const [a, b] = j.eventos; ok(a.x !== 4 || a.y !== 3, "el movimiento aleatorio mueve al evento"); ok(Math.abs(b.x - 1) + Math.abs(b.y - 1) === 1, "«acercarse» llega junto al jugador y no lo pisa");
});
prueba("teletransporte entre mapas, tienda, combate resumido, menú y guardar y cargar", () => {
  const w = juegoDePrueba(), { C, p } = w; let j = new R.Juego(p);
  j.ejecutar(R.normalizarPagina({ comandos: [C("teletransporte", { mapa: w.m2.id, x: 3, y: 4, direccion: "arriba", fundido: true }), C("interruptor", { id: 1 }), C("teletransporte", { mapa: "no_existe" }), C("interruptor", { id: 2 })] }).comandos);
  j.avanzar(6); igual(j.mapa.id, w.m.id); ok(j.pantalla.fundido > 0.3, "funde a negro antes de cambiar"); j.avanzar(8); igual(j.mapa.id, w.m2.id); igual(`${j.jugador.x},${j.jugador.y},${j.jugador.dir}`, "3,4,arriba"); igual(j.interruptor(1), false); j.avanzar(14); cerca(j.pantalla.fundido, 0, 1e-9); ok(j.interruptor(1) && j.interruptor(2), "sigue con la lista; un mapa que no existe se ignora");
  // Tienda: comprar, no llegar, vender a mitad de precio.
  j = new R.Juego(p); j.oro = 130; j.ejecutar(R.normalizarPagina({ comandos: [C("tienda", { articulos: [{ lista: "objetos", id: w.pocion.id }, { lista: "equipo", id: w.espada.id }, { lista: "objetos", id: 999 }] }), C("interruptor", { id: 1 })] }).comandos); j.avanzar(2);
  igual(j.ui.tienda.articulos.length, 2, "los artículos que no existen no salen"); tecla(j, "ok", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "ok", 1); igual([j.oro, j.objetos[w.pocion.id], j.equipo[w.espada.id]].join(), "10,1,1"); ok(j.ui.aviso.length > 3, "aviso de que no hay oro");
  tecla(j, "derecha", 1); igual(j.ui.tienda.modo, "vender"); igual(j.enVenta().length, 2); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual([j.oro, j.equipo[w.espada.id]].join(), "60,"); tecla(j, "derecha", 1); igual(j.interruptor(1), false, "la tienda detiene la lista"); tecla(j, "cancelar", 3); igual(j.ui.tienda, null); igual(j.interruptor(1), true);
  // Combate por turnos: ganar da experiencia, oro y botín; huir y perder van a su rama.
  const combate = (grupo, orden) => { const k = new R.Juego(p); k.ejecutar(R.normalizarPagina({ comandos: [C("combate", { grupo, huir: true, ganar: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 1 } })], escapar: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 2 } })], perder: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 3 } })] }), C("interruptor", { id: 9 })] }).comandos); k.avanzar(2); librar(k, orden); return k; };
  let k = new R.Juego(p); k.ejecutar([C("combate", { grupo: w.manada.id })]); k.avanzar(2); igual(k.ui.combate.fase, "orden"); igual(k.ui.combate.enemigos[0].nombre, "Lobo"); igual(k.ui.combate.aliados[0].nombre, "Ana"); ok(k.ui.combate.aliados[0].x > k.ui.combate.enemigos[0].x, "el grupo a la derecha, los enemigos a la izquierda"); tecla(k, "derecha", 30); igual(k.jugador.x, 1, "en combate no se anda");
  k = combate(w.manada.id, ["ok", "ok"]); igual([k.variable(1), k.oro, k.objetos[w.pocion.id], k.interruptor(9)].join(), "1,7,1,true"); igual(k.grupo[0].nivel, 2, "40 de experiencia suben un nivel"); ok(k.grupo[0].pv > 0); igual(k.ui.combate, null);
  k = combate(w.manada.id, ["arriba", "ok"]); igual(k.variable(1), 2, "huir"); igual(k.oro, 0); k = combate(w.dura.id, ["ok", "ok"]); igual(k.variable(1), 3, "perder"); igual(k.grupo[0].pv, 1, "tras perder, el grupo queda con 1 de vida");
  // Menú: objetos, equipo, estado, guardar y cargar.
  j = new R.Juego(p); let guardado = null, ranuraGuardada = 0; j.alGuardar = (e, r) => { guardado = JSON.parse(JSON.stringify(e)); ranuraGuardada = r; }; j.alCargar = () => guardado;
  j.cambiar(j.objetos, w.pocion.id, 2); j.cambiar(j.equipo, w.espada.id, 1); j.grupo[0].pv = 5; j.ponerInterruptor(3, true); j.ponerVariable(2, 77); j.oro = 12; j.locales["uno:1:A"] = true; tecla(j, "derecha", 20);
  tecla(j, "cancelar", 1); igual(j.ui.menu.pantalla, "raiz"); tecla(j, "derecha", 20); igual(j.jugador.x, 2, "con el menú abierto no se anda"); tecla(j, "ok", 1); igual(j.ui.menu.pantalla, "objetos"); tecla(j, "ok", 1); igual(j.ui.menu.elegido, w.pocion.id, "se elige a quién"); igual(j.grupo[0].pv, 5); tecla(j, "ok", 1); igual(j.grupo[0].pv, 35); igual(j.objetos[w.pocion.id], 1); tecla(j, "cancelar", 1); igual(j.ui.menu.elegido, 0); tecla(j, "cancelar", 1);
  const atq = j.atributos(j.grupo[0]).atq; tecla(j, "abajo", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(j.ui.menu.pantalla, "equipo");
  // Equipo: Intro abre la lista de piezas del hueco (con «quitar» arriba) y la comparación; Intro otra vez la pone.
  tecla(j, "ok", 1); igual(j.ui.menu.lista, 1, "lista abierta en «quitar»"); igual(j.atributosCon(j.grupo[0], "arma", w.espada.id).atq, atq + 5, "la comparación sabe cuánto sube"); tecla(j, "abajo", 1); tecla(j, "ok", 1);
  igual(j.grupo[0].arma, w.espada.id); igual(j.equipo[w.espada.id], undefined); igual(j.atributos(j.grupo[0]).atq, atq + 5); tecla(j, "ok", 1); tecla(j, "ok", 1); igual(j.grupo[0].arma, 0); igual(j.equipo[w.espada.id], 1); tecla(j, "ok", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(j.grupo[0].arma, w.espada.id); tecla(j, "cancelar", 1);
  // Guardar y cargar por ranuras.
  for (let i = 0; i < 2; i++) tecla(j, "abajo", 1); igual(R.Juego.OPCIONES_MENU[j.ui.menu.indice], "Guardar"); tecla(j, "ok", 1); igual(j.ui.menu.pantalla, "guardar"); tecla(j, "ok", 1); ok(guardado && guardado.x === 2 && guardado.oro === 12 && ranuraGuardada === 1, "guardar en la ranura 1"); j.oro = 999; j.ponerInterruptor(3, false); j.cargarMapa(w.m2.id, 0, 0, "abajo"); j.ui.menu = { pantalla: "raiz", indice: 5, actor: 0, elegido: 0, objetivo: 0, lista: 0 }; tecla(j, "ok", 1); igual(j.ui.menu.pantalla, "cargar"); tecla(j, "ok", 1);
  igual([j.mapa.id, j.jugador.x, j.oro, j.interruptor(3), j.variable(2), j.objetos[w.pocion.id], j.grupo[0].arma, j.grupo[0].pv, j.locales["uno:1:A"], j.ui.menu].join(), `uno,2,12,true,77,1,${w.espada.id},35,true,`, "cargar devuelve toda la partida");
  igual(j.cargar({ mapa: "nada" }), false); igual(JSON.stringify(new R.Juego(p).guardar()).includes("undefined"), false); const vacio = R.crearProyecto(); lanza(() => new R.Juego(vacio), "sin mapas no hay partida");
});
prueba("qué fotograma se dibuja: andar, reposo y espejo al mirar a la izquierda", () => {
  const w = juegoDePrueba(), j = new R.Juego(w.p), f0 = j.fotograma(j.jugador); igual(f0.pj.id, "p"); igual(f0.anim.id, "reposo"); igual(f0.espejo, false);
  j.pulsar("izquierda"); j.avanzar(6); const f1 = j.fotograma(j.jugador); igual(f1.anim.id, "andar"); igual(f1.espejo, true); j.avanzar(30); igual(j.fotograma(j.jugador).anim.id, "reposo"); igual(j.fotograma(j.jugador).espejo, true, "se queda mirando a la izquierda");
  tecla(j, "abajo", 30); igual(j.fotograma(j.jugador).espejo, true, "arriba y abajo conservan el lado"); w.pj.animaciones.push({ ...R.crearAnimacionLibre("andar_abajo", "Abajo", 2), etiqueta: "walk_down" }); igual(j.fotograma(j.jugador).anim.id, "andar_abajo", "si hay animación hacia abajo, se usa"); igual(j.fotograma(j.jugador).espejo, false);
  const e = w.evento(5, 5, { grafico: { tipo: "tesela", hoja: "muestra", tesela: 13 }, comandos: [] }); const k = new R.Juego(w.p); igual(k.fotograma(k.eventos.find(x => x.id === e.id)), null); igual(k.eventos[0].grafico.tesela, 13);
});
prueba("giro de piezas: sin colores nuevos, sin dientes sueltos y exacto en ángulos rectos", () => {
  const src = R.crearMapa(40, 40), rojo = 0xff2020d0, azul = 0xffd06020; for (let y = 12; y < 28; y++) for (let x = 17; x < 23; x++) R.poner(src, x, y, x < 20 ? rojo : azul);
  const doble = R.ampliarDoble(src); igual([doble.w, doble.h].join(), "80,80"); igual(new Set(doble.u).size, 3, "ampliar no inventa colores");
  // Píxeles con menos de dos vecinos de su silueta: son los dientes que deja el vecino más cercano.
  const sueltos = m => { let n = 0; for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) { if (!(m.u[y * m.w + x] >>> 24)) continue; let v = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (m.u[(y + dy) * m.w + x + dx] >>> 24) v++; if (v < 2) n++; } return n; };
  let total = 0; for (const g of [15, 30, 45, 60, 75, 110, 200, 290, 333]) { const d = R.crearMapa(40, 40); R.estamparGirado(d, src, 20, 20, 20, 20, g); const colores = new Set(d.u); colores.delete(0); ok([...colores].every(c => c === rojo || c === azul), `giro de ${g}°: solo los colores de la pieza`); const area = contar(d); ok(area >= 96 * 0.85 && area <= 96 * 1.15, `giro de ${g}°: conserva el área (${area} de 96)`); total += sueltos(d); }
  ok(total <= 2, `los bordes girados no dejan píxeles sueltos (${total})`);
  for (const [g, w, h] of [[90, 16, 6], [180, 6, 16], [270, 16, 6]]) { const d = R.crearMapa(40, 40); R.estamparGirado(d, src, 20, 20, 20, 20, g); const c = R.calcularCaja(d); igual([c.w, c.h, contar(d)].join(), [w, h, 96].join(), `giro de ${g}° exacto`); }
  const d0 = R.crearMapa(40, 40); R.estamparGirado(d0, src, 20, 20, 25, 22, 0); igual(R.leer(d0, 22, 14), rojo, "sin giro, copia desplazada");
});
prueba("lienzo a la medida del contenido y esqueleto ajustado a una hoja importada", () => {
  // Un arma larga levantada se sale del lienzo: al ajustar, cabe entera y el ancla sigue bajo los pies.
  const pj = R.crearManiqui({ id: "a", nombre: "A", w: 40, h: 52, alto: 48, proporcion: "alta", peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "espada" }); R.aplicarTodasLasPlantillas(pj, "espada");
  const fuera = R.cajaDeContenido(pj); ok(fuera.x < 0 || fuera.y < 0 || fuera.x + fuera.w > 40 || fuera.y + fuera.h > 52, `el contenido se sale del lienzo de 40 × 52 (${JSON.stringify(fuera)})`);
  const pies0 = R.calcularCaja(R.componerFotograma(pj, pj.animaciones[0], 0)), dAncla = pj.ancla.y - (pies0.y + pies0.h), r = R.ajustarLienzoAlContenido(pj, 2), dentro = R.cajaDeContenido(pj);
  igual([pj.lienzo.w, pj.lienzo.h].join(), [r.w, r.h].join()); ok(dentro.x >= 2 && dentro.y >= 2 && dentro.x + dentro.w <= pj.lienzo.w - 2 + 0 && dentro.y + dentro.h <= pj.lienzo.h - 2 + 0, `ahora cabe todo con su borde (${JSON.stringify(dentro)} en ${pj.lienzo.w} × ${pj.lienzo.h})`);
  const pies1 = R.calcularCaja(R.componerFotograma(pj, pj.animaciones[0], 0)); igual(pj.ancla.y - (pies1.y + pies1.h), dAncla, "el ancla no se mueve respecto al dibujo"); const otra = R.ajustarLienzoAlContenido(pj, 2); igual([otra.dx, otra.dy, otra.w, otra.h].join(), [0, 0, r.w, r.h].join(), "ajustar dos veces no cambia nada");
  igual(R.ajustarLienzoAlContenido(R.crearPersonajeVacio("v", "V", 32, 32)), null);
  // Hoja importada sin esqueleto: se mide la silueta, se colocan los huesos y se reparten las piezas.
  for (const proporcion of ["chibi", "media", "alta"]) {
    const origen = R.crearManiqui({ id: "o", nombre: "O", w: 96, h: 72, alto: 56, proporcion, peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "punos" }), reposo = R.aplicarPlantilla(origen, "reposo", "punos"), foto = R.componerFotograma(origen, reposo, 0), ref = R.resolverPose(origen.esqueleto, R.poseEn(reposo.claves, 0, true));
    const hoja = R.crearPersonajeVacio("h", "H", 96, 72); hoja.ancla = { ...origen.ancla }; hoja.animaciones.push({ id: "idle", nombre: "idle", etiqueta: "idle", bucle: true, origen: "libre", claves: [], fotogramas: [{ ms: 100, capas: { base: foto } }] });
    const m = R.ajustarEsqueletoAHoja(hoja), w = R.resolverPose(hoja.esqueleto, {}); igual(m.proporcion, proporcion, `${proporcion}: proporción reconocida por la altura del cuello`); igual(hoja.esqueleto.huesos.length, origen.esqueleto.huesos.length, "huesos estándar");
    ok(Math.abs(w.cabeza.y - ref.cabeza.y) <= 6, `${proporcion}: el cuello cae donde estaba (${w.cabeza.y.toFixed(1)} / ${ref.cabeza.y.toFixed(1)})`); ok(Math.abs(w.cadera.y - ref.cadera.y) <= 6, `${proporcion}: la cadera, también (${w.cadera.y.toFixed(1)} / ${ref.cadera.y.toFixed(1)})`); ok(Math.abs(w.muslo_t.x - w.muslo_d.x) >= 2, `${proporcion}: una pierna a cada lado`);
    ok(m.piezas >= 8, `${proporcion}: piezas propuestas (${m.piezas})`); const horneado = R.hornearPose(hoja, {}); ok(horneado.u.every((c, i) => c === foto.u[i]), `${proporcion}: en reposo, las piezas recomponen el fotograma píxel a píxel`);
    const cabeza = R.calcularCaja(hoja.piezas.cabeza.capas.base), caja = R.calcularCaja(foto); igual(cabeza.y, caja.y, "la cabeza llega hasta arriba"); ok(cabeza.y + cabeza.h <= m.cuello + 3 && (hoja.piezas.pie_d || hoja.piezas.pierna_d) && hoja.piezas.torso && (hoja.piezas.brazo_d || hoja.piezas.antebrazo_d), `${proporcion}: la pieza de la cabeza acaba en el cuello`);
    // Con el esqueleto puesto, ya se le pueden aplicar las plantillas.
    const andar = R.aplicarPlantilla(hoja, "andar", "punos"), f2 = R.componerFotograma(hoja, andar, 1), a0 = contar(foto), a2 = contar(f2); ok(a2 > a0 * 0.7 && a2 < a0 * 1.3 && !f2.u.every((c, i) => c === foto.u[i]), `${proporcion}: la plantilla de andar mueve las piezas sin deshacer el dibujo (${a2} de ${a0} píxeles)`);
  }
  igual(R.ajustarEsqueletoAHoja(R.crearPersonajeVacio("v", "V", 32, 32)), null);
  // Un arma que se sale del cuerpo va a su hueso, con el giro en el píxel más cercano a la mano, y en reposo el dibujo no cambia.
  const conArma = R.crearManiqui({ id: "e", nombre: "E", w: 96, h: 72, alto: 56, proporcion: "media", peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "espada" });
  const reposoArma = R.aplicarPlantilla(conArma, "reposo", "espada"), fotoArma = R.componerFotograma(conArma, reposoArma, 0);
  const hojaArma = R.crearPersonajeVacio("ha", "HA", 96, 72); hojaArma.ancla = { ...conArma.ancla }; hojaArma.animaciones.push({ id: "idle", nombre: "idle", etiqueta: "idle", bucle: true, origen: "libre", claves: [], fotogramas: [{ ms: 100, capas: { base: fotoArma } }] });
  R.ajustarEsqueletoAHoja(hojaArma);
  ok(hojaArma.piezas.arma && contar(hojaArma.piezas.arma.capas.base) > 8, "la hoja del arma es su propia pieza");
  ok(R.hornearPose(hojaArma, {}).u.every((c, i) => c === fotoArma.u[i]), "en reposo, el arma incluida, el fotograma se recompone");
  const mano = R.resolverPose(hojaArma.esqueleto, {}).mano_d, arma = R.resolverPose(hojaArma.esqueleto, {}).arma;
  ok(mano && arma && Math.hypot(arma.x - mano.x, arma.y - mano.y) <= 28, "el giro del arma queda junto a la mano");
  // Una figura tumbada (el último fotograma de la muerte) lleva la columna a lo largo del cuerpo, con los pies del lado del ancla.
  const muerto = R.crearManiqui({ id: "mu", nombre: "MU", w: 128, h: 96, alto: 56, proporcion: "media", peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "punos" });
  const animMuerte = R.aplicarPlantilla(muerto, "muerte", "punos"), fotoM = R.componerFotograma(muerto, animMuerte, animMuerte.fotogramas.length - 1);
  const hojaM = R.crearPersonajeVacio("hm", "HM", 128, 96); hojaM.ancla = { ...muerto.ancla }; hojaM.animaciones.push({ id: "idle", nombre: "idle", etiqueta: "idle", bucle: true, origen: "libre", claves: [], fotogramas: [{ ms: 100, capas: { base: fotoM } }] });
  const rm = R.ajustarEsqueletoAHoja(hojaM), wm = R.resolverPose(hojaM.esqueleto, {});
  ok(rm && Math.abs(wm.cabeza.x - wm.cadera.x) > Math.abs(wm.cabeza.y - wm.cadera.y) * 1.2, "tumbado: la columna sigue el cuerpo");
  ok(Math.hypot(wm.pie_d.x - hojaM.ancla.x, wm.pie_d.y - hojaM.ancla.y) < Math.hypot(wm.cabeza.x - hojaM.ancla.x, wm.cabeza.y - hojaM.ancla.y), "tumbado: los pies quedan del lado del ancla");
  ok(R.hornearPose(hojaM, {}).u.every((c, i) => c === fotoM.u[i]), "tumbado: en reposo el fotograma se recompone");
});
prueba("vistas de frente y de espaldas generadas con las medidas y los colores del personaje", () => {
  for (const proporcion of ["chibi", "media", "alta"]) {
    const pj = R.crearManiqui({ id: "v", nombre: "V", w: 96, h: 72, alto: 56, proporcion, peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "espada" }); R.aplicarTodasLasPlantillas(pj, "espada");
    igual(R.generarVistasVerticales(pj).join(), "andar_abajo,andar_arriba,reposo_abajo,reposo_arriba"); igual(pj.animaciones.length, 13); R.generarVistasVerticales(pj); igual(pj.animaciones.length, 13, "regenerar sustituye, no duplica");
    const frente = R.animacionDeRol(pj, "andar_abajo"), espaldas = R.animacionDeRol(pj, "andar_arriba"), lado = R.calcularCaja(R.componerFotograma(pj, R.animacionDeRol(pj, "reposo"), 0)); igual([frente.fotogramas.length, espaldas.fotogramas.length, frente.origen, frente.bucle].join(), "4,4,libre,true");
    // Colores: los de su paleta, el contorno, el brillo blanco de los ojos (como en la vista lateral) y los que ya tienen sus piezas (el arma y los accesorios propios).
    const permitidos = new Set([0, R.hexAColor(pj.contorno), R.hexAColor("#ffffff"), ...pj.paleta.rampas.flatMap(r => r.colores.map(c => R.hexAColor(c))), ...Object.values(pj.piezas).flatMap(pz => Object.values(pz.capas).flatMap(m => [...R.contarColores(m).keys()].map(c => (c | 0xff000000) >>> 0)))]);
    for (const a of [frente, espaldas]) a.fotogramas.forEach((_f, i) => { const m = R.componerFotograma(pj, a, i), c = R.calcularCaja(m); ok(c && Math.abs(c.y + c.h - (lado.y + lado.h)) <= 1, `${proporcion}/${a.id}/${i}: apoya donde la vista lateral (${c.y + c.h} / ${lado.y + lado.h})`); ok(Math.abs(c.h - lado.h) <= 4, `${proporcion}/${a.id}: misma altura que la vista lateral (${c.h} / ${lado.h})`); const piernas = R.calcularCaja(R.recortar(m, 0, Math.round(c.y + c.h * 0.75), m.w, Math.ceil(c.h * 0.25))); ok(Math.abs(piernas.x + piernas.w / 2 - pj.ancla.x) <= 2, `${proporcion}/${a.id}/${i}: piernas centradas en el ancla`); ok(m.u.every(v => permitidos.has(v)), "solo colores clave y contorno"); });
    const f0 = R.componerFotograma(pj, frente, 0), f1 = R.componerFotograma(pj, frente, 1), f3 = R.componerFotograma(pj, frente, 3), e0 = R.componerFotograma(pj, espaldas, 0), distinto = (a, b) => a.u.some((c, i) => c !== b.u[i]);
    ok(distinto(f0, f1) && distinto(f1, f3) && distinto(f0, e0), `${proporcion}: los pasos se distinguen y el frente no es la espalda`); const ojo = R.hexAColor(pj.paleta.rampas.find(r => r.id === "ojos").colores[1]); ok(f0.u.includes(ojo) && !e0.u.includes(ojo), `${proporcion}: de frente tiene ojos; de espaldas, no`);
    // Una variante de paleta también tiñe las vistas, y el juego las usa al mirar abajo y arriba.
    pj.variantes.push({ id: "otra", nombre: "Otra", rampas: { pelo: ["#11ff11", "#00aa00", "#005500"] }, capasOcultas: [] }); ok(R.componerFotograma(pj, espaldas, 0, { variante: pj.variantes[1] }).u.includes(R.hexAColor("#00aa00")), "las variantes tiñen las vistas"); pj.variantes.pop();
  }
  const w = juegoDePrueba(); R.generarVistasVerticales(w.pj); const j = new R.Juego(w.p); j.jugador.dir = "arriba"; igual(j.fotograma(j.jugador).anim.id, "reposo_arriba", "quieto mirando arriba usa el reposo vertical"); j.jugador.paso = 4; j.jugador.pasoTotal = 8; igual(j.fotograma(j.jugador).anim.id, "andar_arriba"); j.jugador.paso = 0; igual(j.fotograma(j.jugador).espejo, false); j.jugador.dir = "abajo"; igual(j.fotograma(j.jugador).anim.id, "reposo_abajo"); j.jugador.dir = "izquierda"; ok(j.fotograma(j.jugador).anim.id !== "andar_abajo");
  const rm = R.exportarRpgMaker(w.pj, {}); ok(!rm.avisos.some(a => a.includes("andar_abajo")), "RPG Maker ya no avisa de que faltan las vistas");
});
prueba("puntos de efecto: destello generado en la animación y fogonazo, proyectil e impacto en el combate", () => {
  igual(["rifle", "pistola", "canon", "lanzar", "baston", "espada", "punos"].map(R.efectoDeArma).join(), "disparo,disparo,disparo,lanzado,magia,tajo,tajo");
  const pj = maniqui("rifle"), a = R.aplicarPlantilla(pj, "ataque", "rifle"), n = a.fotogramas.length, golpe = Math.round(R.MOMENTO_DEL_GOLPE * (n - 1)), sin = a.fotogramas.map((_f, i) => R.componerFotograma(pj, a, i));
  igual(R.faseDeDestello(a, golpe), -1, "sin pedirlo no hay destello"); a.efectos = true; igual([R.faseDeDestello(a, golpe), R.faseDeDestello(a, golpe + 1), R.faseDeDestello(a, 0)].join(), "0,0.6,-1");
  const con = a.fotogramas.map((_f, i) => R.componerFotograma(pj, a, i)), distintos = con.map((m, i) => m.u.some((c, k) => c !== sin[i].u[k])); igual(distintos.map((d, i) => d ? i : "").filter(x => x !== "").join(), [golpe, golpe + 1].filter(i => i < n).join(), "solo cambian el fotograma del golpe y el siguiente");
  const boca = R.puntosDeFotograma(pj, a, golpe).boca; let cerca = 0, lejos = 0; con[golpe].u.forEach((c, k) => { if (c !== sin[golpe].u[k]) { const d = Math.hypot(k % 96 - boca.x, Math.floor(k / 96) - boca.y); if (d <= 12) cerca++; else lejos++; } }); ok(cerca >= 6 && lejos === 0, `el fogonazo nace en la boca del arma (${cerca} píxeles, ${lejos} lejos)`);
  igual(R.fotogramasConArma(pj, "ataque", "rifle").puntos.length, n); ok("boca" in R.fotogramasConArma(pj, "ataque", "pistola").puntos[0], "los puntos de efecto acompañan a cada fotograma, también con otra arma"); const reposo = R.aplicarPlantilla(pj, "reposo", "rifle"); reposo.efectos = true; igual(R.faseDeDestello(reposo, 0), -1, "solo en ataque y habilidad");
  // En combate: con arma de fuego, fogonazo y proyectil; el daño llega cuando llega el proyectil; luego el impacto.
  const w = juegoDePrueba(), { C, p } = w; w.pj.arma = "rifle"; const j = new R.Juego(p); j.ejecutar([C("combate", { grupo: w.manada.id, huir: false })]); j.avanzar(2); const c = j.ui.combate, lobo = c.enemigos[0]; lobo.base.pv = lobo.pv = 9999; igual(c.aliados[0].arma, "rifle");
  tecla(j, "ok", 1); tecla(j, "ok", 1); igual(c.fase, "accion"); const vistos = [], pvAlFogonazo = []; for (let i = 0; i < 400 && c.fase === "accion"; i++) { j.tick(); for (const e of c.efectos) { if (!vistos.includes(e.clase)) { vistos.push(e.clase); pvAlFogonazo.push(lobo.pv); } } }
  igual(vistos.join(), "fogonazo,proyectil,impacto"); igual(pvAlFogonazo.slice(0, 2).join(), "9999,9999", "mientras vuela el proyectil aún no hay daño"); ok(pvAlFogonazo[2] < 9999 && c.efectos.length === 0, "el impacto llega con el daño y los efectos se retiran");
  // Con espada no hay proyectil; una cura lleva su propio efecto.
  w.pj.arma = "espada"; const k = new R.Juego(p); k.ejecutar([C("combate", { grupo: w.manada.id, huir: false })]); k.avanzar(2); const d = k.ui.combate; d.enemigos[0].base.pv = d.enemigos[0].pv = 9999; tecla(k, "ok", 1); tecla(k, "ok", 1); const clases = new Set(); for (let i = 0; i < 400 && d.fase === "accion"; i++) { k.tick(); for (const e of d.efectos) if (e.de.aliado) clases.add(`${e.clase}:${e.tipo}`); } igual([...clases].join(), "impacto:tajo");
});
prueba("combate: orden por velocidad, habilidades, objetos, estados, defensa y objetivos", () => {
  const w = juegoDePrueba(), { C, p } = w, F = (l, n, d, t) => Object.assign(R.crearFicha(p, l, n, t), d);
  const veneno = F("estados", "Veneno", { duracion: 2, danoPorTurno: 7 }), sueno = F("estados", "Sueño", { duracion: 2, impideActuar: true }), flojo = F("estados", "Flojo", { duracion: 3, atributo: "atq", porcentaje: 50 });
  const dardo = F("habilidades", "Dardo", { coste: 4, formula: "10", estado: veneno.id, probabilidad: 100 }), nana = F("habilidades", "Nana", { coste: 3, tipo: "apoyo", formula: "0", estado: sueno.id, probabilidad: 100 }), onda = F("habilidades", "Onda", { coste: 5, objetivo: "enemigos", tipo: "magico", formula: "a.mag * 2" });
  const cura = F("habilidades", "Cura", { coste: 6, objetivo: "aliado", tipo: "curacion", formula: "40" }), grito = F("habilidades", "Grito", { coste: 0, tipo: "apoyo", formula: "0", estado: flojo.id });
  w.clase.habilidades = [dardo, nana, onda, cura].map(h => ({ nivel: 1, habilidad: h.id })); w.clase.habilidades.push({ nivel: 50, habilidad: grito.id });
  const saco = F("enemigos", "Saco", { atributos: { pv: 400, pm: 0, atq: 12, def: 2, mag: 0, vel: 1 }, exp: 5, oro: 1 }), duo = F("grupos", "Dúo", { miembros: [{ enemigo: saco.id, x: 80, y: 150 }, { enemigo: saco.id, x: 140, y: 190 }], fondo: { tipo: "colores", cielo: "#112233", suelo: "#445566" } });
  p.sistema.grupoInicial = [w.ana.id, w.beto.id]; w.beto.nivel = 5;
  const j = new R.Juego(p); j.cambiar(j.objetos, w.pocion.id, 1); j.ejecutar([C("combate", { grupo: duo.id, huir: false })]); j.avanzar(2); const c = j.ui.combate, [ana, beto] = c.aliados, [sa, sb] = c.enemigos;
  igual(c.opciones().length, 4, "sin huida no hay orden de huir"); igual([sa.nombre, sb.nombre].join(), "Saco A,Saco B"); igual(R.fondoDeGrupo(c.grupo).tipo, "colores"); igual(R.fondoDeGrupo(undefined).tipo, "mapa"); igual(ana.habilidades.length, 4, "solo las habilidades de su nivel");
  const hasta = fase => { for (let i = 0; i < 3000 && c.fase !== fase; i++) j.tick(); igual(c.fase, fase); };
  // Ronda 1: Ana usa Dardo sobre el Saco B (elige objetivo); Beto se defiende.
  igual(c.eligiendo, ana); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(c.fase, "lista"); igual(c.renglones.map(r => r.texto).join(), "Dardo,Nana,Onda,Cura"); tecla(j, "ok", 1); igual(c.fase, "objetivo"); igual(c.candidatos.length, 2); tecla(j, "abajo", 1); tecla(j, "ok", 1);
  igual(c.eligiendo, beto); tecla(j, "cancelar", 1); igual(c.eligiendo, ana, "cancelar vuelve al aliado anterior"); tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "ok", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(c.eligiendo, beto);
  const pvBeto = beto.pv, pvAna = ana.pv; for (let i = 0; i < 3; i++) tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(c.fase, "accion"); hasta("orden");
  igual(ana.pm, ana.base.pm - 4, "la habilidad gasta magia"); ok(sb.pv <= 400 - 9 - 28 && sb.pv >= 400 - 11 - 28, `daño de la fórmula con ±10 % y veneno (7 % de la vida) al final de la ronda (${sb.pv})`); igual(sa.pv, 400); igual(sb.estados[0].turnos, 1); igual(c.ronda, 2);
  const golpe = 12 * 4 - 10 * 2, perdido = (pvBeto - beto.pv) + (pvAna - ana.pv); ok(perdido > 0 && beto.defiende === true, "los enemigos atacan");
  // Ronda 2: Nana duerme al Saco A (no actúa); Beto lanza Onda a todos.
  tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "ok", 1); igual(c.eligiendo, beto); tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "abajo", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(c.fase, "accion", "una habilidad a todos no pide objetivo");
  const antesA = sa.pv, antesB = sb.pv; hasta("orden"); ok(sa.pv < antesA && sb.pv < antesB - 28, "la habilidad de área hiere a los dos"); igual(sb.estados.length, 0, "el veneno caduca"); igual(sa.estados[0].id, sueno.id); igual(c.ronda, 3);
  // Ronda 3: con el Saco A dormido solo ataca el B. Ana usa la poción sobre Beto; Beto se cura con su habilidad.
  ana.pv = 20; beto.pv = 10; tecla(j, "abajo", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(c.tipoLista, "objeto"); igual(c.renglones[0].derecha, "×1"); tecla(j, "ok", 1); igual(c.candidatos[c.indice], ana, "el cursor empieza en quien lo usa"); tecla(j, "abajo", 1); tecla(j, "ok", 1);
  tecla(j, "abajo", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(c.renglones[0].activo, false, "la poción ya está reservada"); tecla(j, "ok", 1); igual(c.fase, "lista"); tecla(j, "cancelar", 1); tecla(j, "arriba", 1); tecla(j, "ok", 1); for (let i = 0; i < 3; i++) tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "ok", 1); igual(c.fase, "accion");
  hasta("orden"); igual(j.objetos[w.pocion.id], undefined, "el objeto se gasta"); ok(beto.pv >= 10 + 30 + 40 - golpe * 1.2 && beto.pv > 10, `poción y cura sobre Beto (${beto.pv})`); ok(ana.pv === 20 || beto.pv < 80, "solo ataca el que está despierto");
  // Un estado cambia un atributo; los caídos no actúan y la derrota de todos termina el combate.
  c.aliados[0].estados.push({ id: flojo.id, turnos: 3 }); igual(c.atributos(ana).atq, Math.round(ana.base.atq / 2)); igual(c.atributos(ana).pvmax, ana.base.pv);
  sa.pv = 1; sb.pv = 1; sa.estados = []; librar(j, ["ok", "ok"]); igual(j.oro, 2); ok(j.grupo[0].exp >= 10); igual(j.grupo[0].pv, Math.max(1, ana.pv), "la vida del combate vuelve al grupo");
  // Fuera del combate: habilidades y objetos de curación con objetivo elegido.
  const g = new R.Juego(p); g.grupo[1].pv = 1; g.cambiar(g.objetos, w.pocion.id, 1); igual(R.usableEnMenu(cura), true); igual(R.usableEnMenu(dardo), false); igual(R.usarFuera(g, cura, g.grupo[0], g.grupo[0]), "", "no cura a quien está entero");
  tecla(g, "cancelar", 1); tecla(g, "abajo", 1); tecla(g, "ok", 1); igual(g.ui.menu.pantalla, "habilidades"); tecla(g, "ok", 1); igual(g.ui.menu.elegido, 0, "Dardo no se usa en el menú"); for (let i = 0; i < 3; i++) tecla(g, "abajo", 1); tecla(g, "ok", 1); igual(g.ui.menu.elegido, cura.id); tecla(g, "abajo", 1); tecla(g, "ok", 1);
  igual(g.grupo[1].pv, 41); igual(g.grupo[0].pm, g.atributos(g.grupo[0]).pm - 6); tecla(g, "arriba", 1); tecla(g, "ok", 1); igual(g.ui.aviso, "No hace falta."); igual(g.grupo[0].pm, g.atributos(g.grupo[0]).pm - 6, "si no hace falta no gasta");
});
prueba("eventos dentro del proyecto: se guardan, se completan y se describen", () => {
  const w = juegoDePrueba(), { C, p } = w; w.evento(3, 3, { disparador: "paralelo", prioridad: "encima", grafico: { tipo: "personaje", personaje: "p" }, comandos: [C("texto", { texto: "Hola" }), C("si", { cond: { tipo: "interruptor", id: 2, valor: true }, entonces: [C("oro", { cantidad: 5 })], sino: [] }), { c: "cosa_futura", dato: 1 }] });
  p.eventosComunes.push({ nombre: "X", comandos: [{ c: "texto" }, 7] }, { id: 1 }); p.interruptores = ["Puerta abierta", "", 5]; p.audio.a = { nombre: "a.ogg", datos: "data:audio/ogg;base64,AAAA" };
  const t = R.escribirProyecto(p), v = R.leerProyecto(t), pg = v.mapas[0].eventos[0].paginas[0]; igual(R.escribirProyecto(v), R.escribirProyecto(R.leerProyecto(R.escribirProyecto(v))));
  igual(pg.disparador, "paralelo"); igual(pg.prioridad, "encima"); igual(pg.comandos[1].sino.length, 0); igual(pg.comandos[2].dato, 1, "un comando que RETABLO no conoce se conserva"); igual(pg.movimiento.velocidad, 3); igual(v.eventosComunes.map(e => e.id).join(), "1,2"); igual(v.eventosComunes[0].comandos[0].texto, ""); igual(v.audio.a.nombre, "a.ogg"); igual(v.sistema.dialogo.posicion, "abajo");
  igual(R.nombreDeInterruptor(v, 1), "001 Puerta abierta"); igual(R.nombreDeInterruptor(v, 2), "002"); igual(R.describirComando(v, pg.comandos[0]), "Hola"); ok(R.describirComando(v, pg.comandos[1]).includes("002") && R.describirComando(v, C("teletransporte", { mapa: "dos", x: 1, y: 2 })).includes("Dos (1, 2)") && R.describirComando(v, C("objeto", { id: w.pocion.id, cantidad: -2 })) === "Poción -2");
  for (const c of Object.keys(R.COMANDOS)) { ok(R.describirComando(v, R.crearComando(c)).length > 0, c); new R.Juego(v).ejecutar([R.crearComando(c)]); } igual(R.ramasDe(pg.comandos[1]).length, 2); igual(R.ramasDe(C("combate")).length, 3); igual(R.ramasDe(C("elecciones"))[1].rotulo, "Cuando «No»");
  const k = new R.Juego(v); k.avanzar(5); igual(k.ui.mensaje.texto, "Hola", "el comando desconocido no rompe el intérprete");
});

console.log("Textos y ejemplos");
prueba("todos los textos de la interfaz tienen traducción al inglés", () => {
  const C = "\"((?:[^\"\\\\]|\\\\.)*)\"", textos = new Set();
  for (const f of fs.readdirSync(path.join(RAIZ, "src"))) {
    if (f.startsWith("00_")) continue; const s = fs.readFileSync(path.join(RAIZ, "src", f), "utf8");
    for (const m of s.matchAll(new RegExp("\\b(?:tr|boton|titulo|campoNumero|campoTexto|campoLista|campoCasilla|nota|abrirDialogo|panelPrevia|campoRef)\\(\\s*" + C, "g"))) textos.add(JSON.parse(`"${m[1]}"`));
    for (const m of s.matchAll(new RegExp("\\b(?:tr|titulo|nota)\\([^\"()]*(?:\\([^()]*\\))?[^\"()]*\\?\\s*" + C + "\\s*:\\s*" + C, "g"))) { textos.add(JSON.parse(`"${m[1]}"`)); textos.add(JSON.parse(`"${m[2]}"`)); }
    for (const m of s.matchAll(new RegExp("new Error\\(" + C, "g"))) textos.add(JSON.parse(`"${m[1]}"`));
  }
  for (const m of fs.readFileSync(path.join(RAIZ, "index.html"), "utf8").matchAll(new RegExp("data-i18n(?:-title)?=" + C, "g"))) textos.add(m[1]);
  for (const t of Object.values(R.NOMBRES_MOVIMIENTO).concat(Object.values(R.NOMBRES_ARMA))) textos.add(t);
  const iguales = new Set(["Katana", "Rifle", "X", "Y", "ms", "← RawProyect", "POSE", "Godot 4", "Phaser 3", "Parallax", "Actor", "＋ obj", "sin IndexedDB", "IndexedDB"]); R.idioma = "en";
  for (const t of Object.values(R.NOMBRES_ATRIBUTO)) textos.add(t);
  for (const d of Object.values(R.COMANDOS)) { textos.add(d.nombre); textos.add(d.grupo); }
  for (const t of [...R.PASOS_RUTA.map(x => x[1]), ...R.DISPARADORES.map(x => x[1]), ...Object.values(R.NOMBRES_DIRECCION), ...R.Juego.OPCIONES_MENU, ...R.OPCIONES_COMBATE]) textos.add(t);
  const faltan = [...textos].filter(t => /[a-záéíóúñ]{3}/i.test(t) && !(t in R.DICCIONARIO) && !iguales.has(t) && R.tr(t) === t && !/«\$\{/.test(t));
  igual(faltan.join(" | "), "");
  ok(textos.size > 250, "se han encontrado los textos"); R.idioma = "en"; igual(R.tr("Guardar"), "Save"); igual(R.tr("texto que no existe"), "texto que no existe"); R.idioma = "es"; igual(R.tr("Guardar"), "Guardar");
});
prueba("el idioma vuelve al cambiarlo varias veces y las tarjetas de exportar están traducidas", () => {
  const antes = R.idioma;
  try {
    const esqueleto = "Mide la silueta del primer fotograma, de pie o tumbado, coloca los huesos estándar y reparte el dibujo en piezas";
    const dlg = fs.readFileSync(path.join(RAIZ, "src", "13_dialogos.ts"), "utf8");
    const tarjetas = [...dlg.matchAll(/lote\("(rm|godot)", "((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"/g)];
    igual(tarjetas.length, 2, "RPG Maker y Godot");
    for (const es of ["Guardar", esqueleto, ...tarjetas.flatMap(m => [JSON.parse(`"${m[2]}"`), JSON.parse(`"${m[3]}"`)])]) {
      ok(es in R.DICCIONARIO, es.slice(0, 48));
      R.idioma = "es"; igual(R.tr(es), es);
      R.idioma = "en"; const en = R.tr(es); ok(en !== es && R.tr(en) === en, es.slice(0, 48));
      R.idioma = "es"; igual(R.tr(en), es, "del inglés se vuelve al español");
      R.idioma = "en"; igual(R.tr(es), en);
      R.idioma = "es"; igual(R.tr(es), es, "al tercer cambio sigue en español");
    }
    R.idioma = "en"; igual(R.tr("Pueblo norte"), "Pueblo norte", "un nombre del proyecto no se traduce");
    ok(dlg.includes("el suelo quieto en A2") && dlg.includes("fuente/fuente.png") && dlg.includes("página activa"), "las tarjetas cuentan lo que exporta la versión");
  } finally { R.idioma = antes; }
});
prueba("los ejemplos se abren y están completos", () => {
  for (const id of ["vela", "corcho"]) {
    const texto = fs.readFileSync(path.join(RAIZ, "ejemplos", id + ".json"), "utf8"), p = R.leerProyecto(texto), pj = p.personajes[0];
    igual(p.personajes.length, 4, "protagonista, rival y dos figurantes"); ok(p.datos.enemigos.every(e => e.personaje && e.personaje !== pj.id), "los enemigos tienen su propio personaje"); igual(pj.animaciones.length, 13, "nueve de plantilla y las cuatro vistas verticales (andar y reposo, de frente y de espaldas)"); ok(p.personajes.every(x => R.animacionDeRol(x, "andar_abajo") && R.animacionDeRol(x, "andar_arriba")), "todos tienen vistas de frente y de espaldas"); ok(pj.variantes.length >= 2); ok(pj.esqueleto.huesos.length >= 17, "esqueleto con un hueso propio"); ok(R.calcularCaja(R.componerEstampa(pj, pj.retrato)) && R.calcularCaja(R.componerEstampa(pj, pj.icono)));
    ok(pj.animaciones.some(a => a.fotogramas.some(f => f.retoque)), "lleva retoque a mano");
    igual(p.mapas.length, 2); igual(p.mapas[1].padre, p.mapas[0].id); igual(R.inicioDe(p).mapa, p.mapas[0].id); ok(p.mapas[0].eventos.length >= 3 && p.mapas[0].colision.some(x => x) && p.mapas[0].regiones.some(x => x)); ok(p.mapas[0].capas.some(c => c.celdas.some(x => R.descifrar(p.mapas[0], x)?.auto)), "usa autoteselas");
    igual(p.datos.actores[0].personaje, pj.id); ok(p.datos.clases.length && p.datos.habilidades.length >= 3 && p.datos.equipo.length >= 3 && p.datos.enemigos.length && p.datos.grupos.length && p.datos.estados.length && p.datos.objetos.length);
    for (const f of [...p.datos.habilidades, ...p.datos.objetos]) igual(R.errorDeFormula(f.formula), "", f.nombre); igual(R.tipoDeArmaDeActor(p, p.datos.actores[0]), pj.arma); ok(R.habilidadesDeActor(p, p.datos.actores[0]).length >= 3);
    ok(R.exportarJuegoPhaser(p).archivos.length >= 8);
    for (const formato of ["phaser", "rpgmaker", "godot"]) ok(R.exportarPersonajes({ formato, personajes: [pj], todasLasVariantes: true, celdaBatalla: "auto" }).archivos.length >= 2, formato);
    const cargado = {}; vm.runInNewContext(fs.readFileSync(path.join(RAIZ, "ejemplos", id + ".js"), "utf8"), { Retablo: { registrarEjemplo: (k, t) => { cargado[k] = t; } } });
    igual(JSON.stringify(JSON.parse(cargado[id])), JSON.stringify(JSON.parse(texto)), "el .js lleva el mismo proyecto que el .json");
  }
});

prueba("la aventura de los ejemplos se juega de principio a fin", () => {
  for (const id of ["vela", "corcho"]) {
    const p = R.leerProyecto(fs.readFileSync(path.join(RAIZ, "ejemplos", id + ".json"), "utf8")), j = new R.Juego(p, 7), [m, casa] = p.mapas;
    const llave = p.datos.objetos.find(o => o.nombre === "Llave de la tienda").id, pocion = p.datos.objetos.find(o => o.nombre === "Poción").id, D = { abajo: [0, 1], izquierda: [-1, 0], derecha: [1, 0], arriba: [0, -1] };
    const espera = (cond, que) => { for (let i = 0; i < 4000 && !cond(); i++) j.tick(); ok(cond(), `${id}: ${que}`); };
    const libre = () => !j.principal && !j.ui.mensaje && !j.ui.elecciones && !j.ui.tienda && !j.ui.menu && j.jugador.paso === 0 && j.pantalla.fundido === 0;
    const ruta = (x, y) => { // Camino más corto por casillas libres.
      const de = new Map([[`${j.jugador.x},${j.jugador.y}`, null]]), cola = [[j.jugador.x, j.jugador.y]];
      while (cola.length) { const [cx, cy] = cola.shift(); if (cx === x && cy === y) break; for (const [d, [dx, dy]] of Object.entries(D)) { const k = `${cx + dx},${cy + dy}`; if (!de.has(k) && j.puedePasar(j.jugador, cx + dx, cy + dy)) { de.set(k, [cx, cy, d]); cola.push([cx + dx, cy + dy]); } } }
      const r = []; for (let c = de.get(`${x},${y}`); c; c = de.get(`${c[0]},${c[1]}`)) r.unshift(c[2]); ok(de.has(`${x},${y}`), `${id}: hay camino a ${x},${y}`); return r;
    };
    const tecla = k => { j.pulsar(k); j.avanzar(2); }, irA = (x, y) => { for (const d of ruta(x, y)) { espera(libre, "libre para andar"); tecla(d); espera(() => j.jugador.paso === 0, "termina el paso"); } };
    const textos = () => { for (let i = 0; i < 40 && j.ui.mensaje && !j.ui.elecciones && !j.ui.tienda; i++) tecla("ok"); j.avanzar(3); };
    const hablar = (x, y, dir) => { irA(x, y); espera(libre, "libre para hablar"); tecla(dir); igual(j.jugador.dir, dir); igual([j.jugador.x, j.jugador.y].join(), [x, y].join(), "mirar a algo sólido no mueve"); tecla("ok"); espera(() => !!j.ui.mensaje, "empieza el texto"); };
    // Presentación automática.
    espera(() => !!j.ui.mensaje, "presentación"); ok(j.ui.mensaje.texto.includes(p.datos.actores[0].nombre), "\\N[n] escribe el nombre del actor"); textos(); textos(); espera(libre, "fin de la presentación"); j.avanzar(30); ok(libre(), "la presentación no se repite");
    // El encargo: diálogo con elección.
    hablar(11, 8, "derecha"); espera(() => !!j.ui.elecciones, "elecciones"); igual(j.ui.elecciones.opciones.join("|"), "Cuenta conmigo|Ahora no"); tecla("ok"); textos(); textos(); textos(); espera(libre, "fin del encargo"); ok(j.interruptor(1)); igual(j.oro, 30);
    // La puerta sigue cerrada.
    hablar(4, 4, "arriba"); ok(j.ui.mensaje.texto.includes("cerrada")); textos(); espera(libre, "puerta cerrada"); ok(!j.interruptor(2));
    // El cofre.
    hablar(18, 7, "arriba"); textos(); textos(); espera(libre, "cofre"); igual(j.objetos[llave], 1); igual(j.oro, 70); tecla("ok"); espera(() => !!j.ui.mensaje, "cofre vacío"); ok(j.ui.mensaje.texto.includes("vacío")); textos(); espera(libre, "cofre vacío cerrado"); igual(j.oro, 70);
    // La puerta se abre con el interruptor y lleva al interior.
    hablar(4, 4, "arriba"); textos(); espera(libre, "puerta abierta"); ok(j.interruptor(2)); tecla("arriba"); espera(() => j.mapa.id === casa.id && libre(), "entra en la tienda"); igual([j.jugador.x, j.jugador.y, j.jugador.dir].join(), "5,6,arriba");
    // La tienda.
    hablar(5, 4, "arriba"); textos(); espera(() => !!j.ui.tienda, "tienda"); tecla("ok"); igual(j.objetos[pocion], 1); igual(j.oro, 50); tecla("cancelar"); textos(); espera(libre, "fin de la tienda");
    // Vuelta y final.
    irA(5, 6); tecla("abajo"); espera(() => j.mapa.id === m.id && libre(), "sale de la tienda"); igual([j.jugador.x, j.jugador.y].join(), "4,4");
    hablar(11, 8, "derecha"); for (let i = 0; i < 12 && !j.interruptor(3); i++) { textos(); espera(() => !!j.ui.mensaje || libre(), "sigue el final"); } textos(); textos(); espera(libre, "fin de la aventura");
    ok(j.interruptor(3), "aventura terminada"); igual(j.objetos[pocion], undefined); igual(j.oro, 150); ok(j.grupo[0].exp > R.experienciaPara(R.fichaDe(p, "clases", p.datos.actores[0].clase), 3), "el evento común da experiencia"); igual(j.pantalla.fuerza, 0, "el tinte se retira");
    // El combate opcional: se gana, da oro y experiencia y el rival desaparece.
    const exp = j.grupo[0].exp; hablar(3, 11, "abajo"); espera(() => !!j.ui.elecciones, "reto"); tecla("ok"); espera(() => !!j.ui.combate, "empieza el combate"); igual(j.ui.combate.enemigos.length, 2); librar(j, ["ok", "ok"]); textos(); espera(libre, "fin del combate");
    igual(j.oro, 168, "oro del combate"); ok(j.grupo[0].exp > exp && j.grupo[0].pv > 0); ok(!j.eventos.find(e => e.x === 3 && e.y === 12).pagina.grafico.personaje, "el rival vencido ya no está"); j.oro = 150;
    // Guardar y cargar conserva el final.
    const g = JSON.parse(JSON.stringify(j.guardar())), k = new R.Juego(p, 1); ok(k.cargar(g)); ok(k.interruptor(3)); igual(k.oro, 150); k.avanzar(60); ok(!k.ui.mensaje, "al cargar no se repite la presentación");
  }
});

prueba("juego HTML5: la exportación lleva el motor y el proyecto, y el motor funciona solo", () => {
  const motor = (() => { const c = {}; vm.runInNewContext(fs.readFileSync(path.join(RAIZ, "js", "motor_autonomo.js"), "utf8"), c); return c.Retablo.MOTOR_AUTONOMO; })();
  ok(typeof motor === "string" && motor.length > 100000, "js/motor_autonomo.js existe (lo genera empaquetar.js)");
  const texto = fs.readFileSync(path.join(RAIZ, "ejemplos", "vela.json"), "utf8"), p = R.leerProyecto(texto), r = R.exportarJuegoHtml5(p, motor, { titulo: "La <aldea> & \"Vela\"", idioma: "es" }), dec = a => new TextDecoder().decode(r.archivos.find(x => x.ruta === a).bytes);
  igual(r.archivos.map(a => a.ruta).join(), "index.html,juego.js,datos.js,LEEME.txt,manifest.webmanifest,sw.js,icono-192.png,icono-512.png");
  // Instalable: manifiesto con sus iconos, service worker con su versión y la página que los enlaza.
  const man = JSON.parse(dec("manifest.webmanifest")); igual(man.icons.length, 2); igual(man.start_url, "./index.html"); ok(dec("index.html").includes('rel="manifest"') && dec("index.html").includes('register("sw.js")'), "la página enlaza el manifiesto y registra el service worker");
  ok(/const CACHE = "retablo-juego-[0-9a-z]+"/.test(dec("sw.js")) && dec("sw.js").includes('"./datos.js"'), "el service worker guarda los archivos del juego"); const ic = R.decodificarPng(r.archivos.find(x => x.ruta === "icono-512.png").bytes); igual(ic.w, 512); ok(R.contarColores(ic).size > 3, "el icono lleva el dibujo del protagonista"); igual(r.avisos.length, 0); ok(dec("index.html").includes("<title>La &lt;aldea&gt; &amp; &quot;Vela&quot;</title>") && dec("index.html").indexOf("datos.js") < dec("index.html").indexOf("juego.js"), "título escapado y datos antes del motor");
  ok(!/https?:\/\//.test(dec("index.html")) && !dec("index.html").includes("fetch("), "la página no pide nada a la red"); igual(R.exportarJuegoHtml5(p, motor, { idioma: "en" }).archivos[3].ruta, "README.txt"); ok(R.exportarJuegoHtml5(R.crearProyecto("v"), motor).avisos.length >= 2, "avisa si faltan mapas o actores");
  // El motor y los datos, cargados en un contexto limpio (sin editor), bastan para jugar.
  const ventana = {}, ctx = { window: ventana, TextDecoder, TextEncoder, console }; vm.runInNewContext(dec("datos.js"), ctx); igual(ventana.RETABLO_JUEGO.titulo, "La <aldea> & \"Vela\"");
  delete ctx.window; vm.runInNewContext(motor, ctx); const M = ctx.Retablo, q = M.leerProyecto(ventana.RETABLO_JUEGO.proyecto), j = new M.Juego(q, 3);
  igual(typeof M.montarJuego, "function"); igual(typeof M.arrancarAutonomo, "function"); igual(M.app, undefined, "el motor no arrastra el editor"); for (let i = 0; i < 200 && !j.ui.mensaje; i++) j.tick(); ok(j.ui.mensaje && j.ui.mensaje.texto.includes("Vela"), "el juego exportado arranca con la presentación");
  j.ejecutar([{ c: "combate", grupo: 1, huir: true, ganar: [], perder: [], escapar: [] }]); j.ui.mensaje = null; j.avanzar(3); ok(j.ui.combate && j.ui.combate.enemigos.length === 2, "y lleva el combate");
});

prueba("RPG Maker MZ: mapas, hojas, base de datos y eventos con la estructura que espera el motor", () => {
  igual(R.formulaARpgMaker("a.atq * 4 - b.def * 2"), "a.atk * 4 - b.def * 2"); igual(R.formulaARpgMaker("limitar(a.mag ^ 2 + nivel, 1, max(a.pvmax, 9)) % 7"), "((x,a,b)=>Math.min(Math.max(x,a),b))(a.mat ** 2 + a.level, 1, Math.max(a.mhp, 9)) % 7");
  { const a = { atk: 20, def: 5, mat: 7, agi: 3, hp: 50, mp: 9, mhp: 80, mmp: 10, level: 4 }, b = { ...a, def: 6 }; for (const f of ["a.atq * 4 - b.def * 2", "30 + a.mag * 2", "limitar(a.pv / 2, 1, 20) + suelo(raiz(a.pvmax)) + (a.vel >= 3) * 5 + nivel ^ 2"]) igual(Math.round(new Function("a", "b", `return ${R.formulaARpgMaker(f)};`)(a, b)), R.calcularEfecto(f, { atq: 20, def: 5, mag: 7, vel: 3, pv: 50, pm: 9, pvmax: 80, pmmax: 10, nivel: 4 }, { def: 6 }), f); }
  for (const id of ["vela", "corcho"]) {
    const p = R.leerProyecto(fs.readFileSync(path.join(RAIZ, "ejemplos", id + ".json"), "utf8")); p.audio.campana = { nombre: "Campana.ogg", datos: "data:audio/ogg;base64,T2dnUw==" }; p.sistema.combate = { ...p.sistema.combate, musica: "campana", golpe: "campana", victoria: "campana", huida: "" }; p.mapas[0].eventos[1].paginas[0].comandos.push({ c: "sonido", archivo: "campana", volumen: 70 }, { c: "interruptor", id: 4, valor: "alternar" }, { c: "cosa_rara" }, { c: "ruta", objetivo: "jugador", pasos: ["arriba", "esperar", "mirar_abajo"], esperar: true });
    const r = R.exportarJuegoRpgMaker(p), por = new Map(r.archivos.map(a => [a.ruta, a])), J = n => JSON.parse(new TextDecoder().decode(por.get(`data/${n}.json`).bytes)), tiene = (o, claves, que) => { for (const k of claves.split(" ")) ok(k in o, `${que}: falta «${k}»`); };
    for (const n of ["Actors", "Classes", "Skills", "Items", "Weapons", "Armors", "Enemies", "Troops", "States", "CommonEvents", "Tilesets", "MapInfos", "System", "Animations", "Map001", "Map002"]) ok(por.has(`data/${n}.json`), n);
    const D = Object.fromEntries(["Actors", "Classes", "Skills", "Items", "Weapons", "Armors", "Enemies", "Troops", "States", "CommonEvents", "Tilesets", "MapInfos"].map(n => [n, J(n)])), S = J("System");
    for (const [n, t] of Object.entries(D)) { ok(Array.isArray(t) && t[0] === null, `${n} empieza por null`); t.forEach((f, i) => { if (f) igual(f.id, i, `${n}: el id es la posición`); }); }
    for (const a of D.Actors.filter(Boolean)) { tiene(a, "id battlerName characterIndex characterName classId equips faceIndex faceName traits initialLevel maxLevel name nickname note profile", "actor"); ok(D.Classes[a.classId], "clase del actor"); igual(a.equips.length, 5); ok(!a.equips[0] || D.Weapons[a.equips[0]], "arma del actor"); ok(!a.equips[3] || D.Armors[a.equips[3]], "armadura"); ok(por.has(`img/characters/${a.characterName}.png`) && por.has(`img/sv_actors/${a.battlerName}.png`) && por.has(`img/faces/${a.faceName}.png`), "gráficos del actor"); }
    for (const c of D.Classes.filter(Boolean)) { tiene(c, "id expParams traits learnings name note params", "clase"); igual(c.params.length, 8); for (const fila of c.params) { igual(fila.length, 100); ok(fila.every(v => Number.isInteger(v) && v >= 0)); } igual(c.expParams.length, 4); for (const l of c.learnings) ok(D.Skills[l.skillId] && l.level >= 1, "habilidad aprendida"); }
    igual(D.Classes[1].params[0][3], R.valorDeCurva(p.datos.clases[0].curvas.pv, 3), "la curva de vida, nivel a nivel");
    for (const h of D.Skills.filter(Boolean)) { tiene(h, "id animationId damage description effects hitType iconIndex message1 message2 mpCost name note occasion repeats requiredWtypeId1 requiredWtypeId2 scope speed stypeId successRate tpCost tpGain", "habilidad"); tiene(h.damage, "critical elementId formula type variance", "daño"); new Function("a", "b", "v", `return ${h.damage.formula};`); for (const e of h.effects) ok(e.code !== 21 || D.States[e.dataId], "estado de la habilidad"); }
    igual(D.Skills[1].name, "Atacar"); igual(D.Skills[2].effects[0].dataId, 2, "defender pone el estado de guardia"); igual(D.Skills[3].name, p.datos.habilidades[0].nombre, "las habilidades propias van desplazadas dos puestos");
    for (const o of D.Items.filter(Boolean)) tiene(o, "id animationId consumable damage description effects hitType iconIndex itypeId name note occasion price repeats scope speed successRate tpGain", "objeto");
    for (const a of D.Weapons.filter(Boolean)) { tiene(a, "id animationId description etypeId traits iconIndex name note params price wtypeId", "arma"); igual(a.params.length, 8); ok(a.wtypeId >= 1 && a.wtypeId < S.weaponTypes.length); } for (const a of D.Armors.filter(Boolean)) { tiene(a, "id atypeId description etypeId traits iconIndex name note params price", "armadura"); igual(a.params.length, 8); }
    igual(D.Weapons.length - 1 + D.Armors.length - 1, p.datos.equipo.length, "armas y armaduras, separadas");
    for (const e of D.Enemies.filter(Boolean)) { tiene(e, "id actions battlerHue battlerName dropItems exp traits gold name note params", "enemigo"); igual(e.dropItems.length, 3); igual(e.params.length, 8); for (const a of e.actions) ok(D.Skills[a.skillId]); ok(por.has(`img/sv_enemies/${e.battlerName}.png`) && por.has(`img/enemies/${e.battlerName}.png`), "imagen del enemigo"); ok(e.dropItems[0].kind === 1 && D.Items[e.dropItems[0].dataId], "botín"); }
    for (const t of D.Troops.filter(Boolean)) { tiene(t, "id members name pages", "tropa"); ok(t.members.length === 2 && t.members.every(m => D.Enemies[m.enemyId] && m.x <= 816 && m.y <= 624)); tiene(t.pages[0], "conditions list span", "página de tropa"); }
    for (const e of D.States.filter(Boolean)) tiene(e, "id autoRemovalTiming chanceByDamage iconIndex maxTurns message1 message2 message3 message4 minTurns motion name note overlay priority releaseByDamage removeAtBattleEnd removeByDamage removeByRestriction removeByWalking restriction stepsToRemove traits", "estado");
    igual(D.States[4].restriction, 4, "«Aturdido» impide actuar"); ok(D.States[3].traits.some(t => t.code === 22 && t.dataId === 7 && t.value < 0), "el daño por turno es regeneración negativa");
    tiene(S, "advanced airship armorTypes attackMotions battleBgm battleback1Name battleback2Name battlerHue battlerName battleSystem boat currencyUnit defeatMe editMapId elements equipTypes gameTitle gameoverMe itemCategories locale magicSkills menuCommands optAutosave optDisplayTp optDrawTitle optExtraExp optFloorDeath optFollowers optKeyItemsNumber optSideView optSlipDeath optTransparent partyMembers ship skillTypes sounds startMapId startX startY switches terms testBattlers testTroopId title1Name title2Name titleBgm titleCommandWindow variables versionId victoryMe weaponTypes windowTone", "sistema");
    igual(S.sounds.length, 24); igual(S.terms.basic.length, 10); igual(S.terms.commands.length, 26); igual(S.terms.params.length, 10); ok(Object.keys(S.terms.messages).length >= 50); igual([S.startMapId, S.startX, S.startY].join(), "1,9,8"); igual(S.switches[1], "Encargo aceptado"); ok(S.partyMembers.every(id => D.Actors[id])); igual(S.optSideView, true);
    // Mapas: seis planos, teselas dentro de las hojas, paso según la colisión y eventos bien formados.
    const comprobarLista = (lista, que) => {
      const ult = lista[lista.length - 1]; ok(ult.code === 0 && ult.indent === 0, `${que}: termina en código 0`); const pila = []; let previo = 0;
      for (const c of lista) {
        ok(Number.isInteger(c.code) && Number.isInteger(c.indent) && Array.isArray(c.parameters), `${que}: comando con code, indent y parameters`); ok(c.indent <= previo + 1 && c.indent >= 0, `${que}: la sangría sube de uno en uno`); previo = c.indent;
        if ([102, 111, 112, 301].includes(c.code)) pila.push([c.code, c.indent]);
        if ([404, 412, 413, 604].includes(c.code)) { const [abre, sangria] = pila.pop() ?? []; igual(`${abre}@${sangria}`, `${{ 404: 102, 412: 111, 413: 112, 604: 301 }[c.code]}@${c.indent}`, `${que}: cada bloque se cierra a su altura`); }
        if ([402, 411, 601, 602, 603].includes(c.code)) ok(pila.length && pila[pila.length - 1][1] === c.indent, `${que}: rama a la altura de su bloque`);
        if (c.code === 201) ok(D.MapInfos[c.parameters[1]], "teletransporte a un mapa que existe"); if (c.code === 117) ok(D.CommonEvents[c.parameters[0]], "evento común que existe"); if (c.code === 126) ok(D.Items[c.parameters[0]]); if (c.code === 301) ok(D.Troops[c.parameters[1]]); if (c.code === 302 || c.code === 605) ok([D.Items, D.Weapons, D.Armors][c.parameters[0]][c.parameters[1]], "artículo de tienda");
        if (c.code === 101) ok(c.parameters.length === 5 && (!c.parameters[0] || por.has(`img/faces/${c.parameters[0]}.png`)), "cabecera de texto con cara que existe"); if (c.code === 250) ok(por.has(`audio/se/${c.parameters[0].name}.ogg`), "el sonido va en audio/se");
      }
      igual(pila.length, 0, `${que}: no quedan bloques abiertos`);
    };
    for (const ce of D.CommonEvents.filter(Boolean)) { tiene(ce, "id list name switchId trigger", "evento común"); comprobarLista(ce.list, ce.name); }
    p.mapas.forEach((m, i) => {
      const M = J(`Map${String(i + 1).padStart(3, "0")}`), n = m.ancho * m.alto, ts = D.Tilesets[M.tilesetId]; tiene(M, "autoplayBgm autoplayBgs battleback1Name battleback2Name bgm bgs disableDashing displayName encounterList encounterStep height note parallaxLoopX parallaxLoopY parallaxName parallaxShow parallaxSx parallaxSy scrollType specifyBattleback tilesetId width data events", "mapa");
      igual([M.width, M.height, M.data.length].join(), [m.ancho, m.alto, n * 6].join()); tiene(ts, "id flags mode name note tilesetNames", "hoja"); igual(ts.flags.length, 8192); igual(ts.tilesetNames.length, 9); ok(ts.tilesetNames[5] && por.has(`img/tilesets/${ts.tilesetNames[5]}.png`), "hoja B");
      const png = R.decodificarPng ? R.decodificarPng(por.get(`img/tilesets/${ts.tilesetNames[5]}.png`).bytes) : null; if (png) igual(`${png.w}x${png.h}`, "768x768");
      const usadas = new Set(M.data.slice(0, n * 4)), a1 = [...usadas].filter(t => t >= R.ID_A1 && t < R.ID_A2), a2 = [...usadas].filter(t => t >= R.ID_A2 && t < R.ID_A3), a3 = [...usadas].filter(t => t >= R.ID_A3 && t < R.ID_A3 + 32 * 48);
      ok([...usadas].every(t => (t >= 0 && t < 1024 && (t === 0 || t <= 256 * ts.tilesetNames.slice(5).filter(Boolean).length)) || a1.includes(t) || a2.includes(t) || a3.includes(t)), "las teselas caben en B–E, A1, A2 o A3"); ok(usadas.size > 5);
      // Autoteselas de suelo como autoteselas de RPG Maker: hoja A2 de 768 × 576 y la forma de cada celda sale de sus vecinos.
      const autoSuelo = m.capas.some(c => (c.celdas ?? []).some(x => { const d = R.descifrar(m, x); return d && d.auto && R.tipoDeAuto(R.hojasDe(p)[d.hoja].autoteselas[d.t]) === "suelo" && !(R.hojasDe(p)[d.hoja].autoteselas[d.t].cuadros > 1); }));
      if (autoSuelo) {
        ok(a2.length > 3 && ts.tilesetNames[1] && por.has(`img/tilesets/${ts.tilesetNames[1]}.png`), `${m.nombre}: hoja A2 con las autoteselas`); const ia2 = R.decodificarPng(por.get(`img/tilesets/${ts.tilesetNames[1]}.png`).bytes); igual(`${ia2.w}x${ia2.h}`, "768x576");
        m.capas.forEach((c, z) => { if (!c.celdas || z > 3) return; for (let k = 0; k < n; k++) { const t = M.data[z * n + k]; if (t < R.ID_A2 || t >= R.ID_A3) continue; const x = k % m.ancho, y = Math.floor(k / m.ancho); igual(R.FORMAS_A2[(t - R.ID_A2) % 48].join(), R.cuartosDeCelda(m, c, x, y, p).join(), `${m.nombre}: forma A2 de ${x},${y}`); } });
      }
      // Paso: la primera tesela sin estrella, de arriba abajo, decide; igual que hace RPG Maker.
      const pasa = k => { for (let z = 3; z >= 0; z--) { const f = ts.flags[M.data[z * n + k]]; if (f & 0x10) continue; return (f & 0x0f) === 0; } return false; };
      for (let k = 0; k < n; k++) igual(pasa(k), !m.colision[k], `${m.nombre}: paso de la casilla ${k % m.ancho},${Math.floor(k / m.ancho)}`); igual(M.data.slice(5 * n).join(), Array.from(m.regiones).join(), "regiones en el sexto plano"); igual(ts.flags[0], 0x10);
      ok(M.events[0] === null); igual(M.events.filter(Boolean).length, m.eventos.length);
      for (const e of M.events.filter(Boolean)) { tiene(e, "id name note pages x y", "evento"); for (const pg of e.pages) { tiene(pg, "conditions directionFix image list moveFrequency moveRoute moveSpeed moveType priorityType stepAnime through trigger walkAnime", "página"); tiene(pg.conditions, "actorId actorValid itemId itemValid selfSwitchCh selfSwitchValid switch1Id switch1Valid switch2Id switch2Valid variableId variableValid variableValue", "condiciones"); tiene(pg.image, "characterIndex characterName direction pattern tileId", "imagen"); ok(pg.trigger >= 0 && pg.trigger <= 4 && [2, 4, 6, 8].includes(pg.image.direction)); ok(!pg.image.characterName || por.has(`img/characters/${pg.image.characterName}.png`), "hoja del personaje del evento"); igual(pg.moveRoute.list[pg.moveRoute.list.length - 1].code, 0); comprobarLista(pg.list, `${m.nombre}/${e.name}`); } }
    });
    const M1 = J("Map001"), vecino = M1.events[3], puerta = M1.events[5], cartel = M1.events[2].pages[0].list, codigos = l => l.map(c => c.code).join();
    igual(vecino.pages.length, 4); igual(vecino.pages[2].conditions.switch1Valid && vecino.pages[2].conditions.itemValid, true); igual(vecino.pages[3].moveType, 1); igual([puerta.pages[1].trigger, puerta.pages[1].priorityType].join(), "1,0"); igual(puerta.pages[1].list[0].parameters.slice(0, 5).join(), "0,2,5,6,8", "teletransporte: mapa 2, casilla y dirección");
    ok(codigos(vecino.pages[0].list).startsWith("101,401,401,102,402,121,101,401,401,125,101,401,0,402,101,401,0,404,0"), `texto, elecciones y ramas: ${codigos(vecino.pages[0].list)}`); igual(vecino.pages[0].list[0].parameters[4], p.personajes.find(x => x.id === "vecino").nombre, "nombre de quien habla"); ok(vecino.pages[2].list.some(c => c.code === 108 && c.parameters[0].includes("victoria")), "la animación sin equivalente queda como comentario");
    ok(codigos(cartel).includes("250,111,121,0,411,121,0,412,108,205,505,505,505"), `sonido, alternar interruptor, comando desconocido y ruta: ${codigos(cartel)}`); ok(cartel.some(c => c.code === 122 && c.parameters.join() === "1,1,1,0,1")); ok(M1.events[6].pages[0].list.some(c => c.code === 301) && codigos(M1.events[6].pages[0].list).includes("601") && codigos(M1.events[6].pages[0].list).includes("604"), "combate con sus ramas");
    // Sonidos del combate en el sistema: música de combate, victoria y efectos de golpe.
    ok(S.battleBgm.name && por.has(`audio/bgm/${S.battleBgm.name}.ogg`) && por.has(`audio/me/${S.victoryMe.name}.ogg`) && por.has(`audio/se/${S.sounds[10].name}.ogg`), "música de combate, victoria y golpe en audio/bgm, me y se");
    igual(S.sounds[14].name, S.sounds[10].name); igual(S.sounds[0].name, ""); igual(S.sounds[8].name, "", "sin sonido de huida"); igual(S.sounds.length, 24);
    // IconSet: 16 iconos de 32 px por fila; cada iconIndex que se usa apunta a un icono dibujado.
    const iconos = R.decodificarPng(por.get("img/system/IconSet.png").bytes), usados = [...D.Skills, ...D.Items, ...D.Weapons, ...D.Armors, ...D.States].filter(Boolean).map(f => f.iconIndex);
    igual(iconos.w, 512); ok(iconos.h % 32 === 0 && iconos.h >= 32); ok(usados.filter(v => v > 0).length >= 6 && new Set(usados).size >= 4, `iconos variados: ${[...new Set(usados)].join()}`);
    for (const ix of new Set(usados.filter(v => v > 0))) { const x0 = (ix % 16) * 32, y0 = Math.floor(ix / 16) * 32; let llenos = 0; for (let y = y0; y < y0 + 32; y++) for (let x = x0; x < x0 + 32; x++) if (iconos.d[(y * iconos.w + x) * 4 + 3] > 0) llenos++; ok(llenos > 40, `el icono ${ix} tiene dibujo (${llenos} píxeles)`); }
    { let vacio = true; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (iconos.d[(y * iconos.w + x) * 4 + 3] > 0) vacio = false; ok(vacio, "el icono 0 es el hueco, como en RPG Maker"); }
    ok(r.avisos.some(a => a.includes("cosa_rara")) && r.avisos.some(a => a.includes("animación")), "avisa de lo que no tiene equivalente"); ok(por.has("LEEME_RPGMAKER.txt")); igual(new Set(r.archivos.map(a => a.ruta)).size, r.archivos.length, "sin rutas repetidas");
  }
});

/** Lector mínimo de los .tscn y .tres de Godot 4: secciones con sus atributos y sus propiedades. */
const leerGodot = texto => {
  const secciones = []; let actual = null;
  for (const linea of texto.split("\n")) {
    const cab = /^\[(\w+)((?:\s+\w+=(?:"(?:[^"\\]|\\.)*"|[^\s\]]+))*)\s*\]$/.exec(linea);
    if (cab) { actual = { tipo: cab[1], attr: {}, props: {} }; for (const a of cab[2].matchAll(/(\w+)=("(?:[^"\\]|\\.)*"|[^\s\]]+)/g)) actual.attr[a[1]] = a[2].startsWith("\"") ? JSON.parse(a[2]) : a[2]; secciones.push(actual); continue; }
    if (linea.startsWith("[")) throw new Error(`cabecera de sección mal formada: ${linea}`);
    const prop = /^([\w:/]+) = (.*)$/.exec(linea); if (prop && actual) { actual.props[prop[1]] = prop[2]; actual.ultima = prop[1]; } else if (linea.trim() && actual && actual.ultima) actual.props[actual.ultima] += "\n" + linea; else if (linea.trim()) throw new Error(`línea fuera de sitio: ${linea}`);
  }
  return secciones;
};
prueba("Godot 4: TileSet, escenas con TileMapLayer, SpriteFrames, datos y script, con referencias que cuadran", () => {
  for (const id of ["vela", "corcho"]) {
    const p = R.leerProyecto(fs.readFileSync(path.join(RAIZ, "ejemplos", id + ".json"), "utf8")); p.mapas[0].capas[0].parallax = 0.5; p.mapas[0].capas[1].opacidad = 0.8; p.mapas[1].eventos[0].paginas[0].grafico = { tipo: "tesela", hoja: Object.keys(p.hojas)[0], tesela: 9 };
    const r = R.exportarJuegoGodot(p, "res://juego/retablo/"), por = new Map(r.archivos.map(a => [a.ruta, a])), leer = n => new TextDecoder().decode(por.get(n).bytes), existe = ruta => { ok(ruta.startsWith("res://juego/retablo/"), `ruta dentro de la carpeta: ${ruta}`); ok(por.has(ruta.slice("res://juego/retablo/".length)), `existe ${ruta}`); };
    igual(new Set(r.archivos.map(a => a.ruta)).size, r.archivos.length, "sin rutas repetidas"); for (const n of ["retablo_datos.gd", "datos/datos.json", "datos/eventos.json", "LEEME_GODOT.txt"]) ok(por.has(n), n);
    // Todos los recursos de texto: cabecera, pasos de carga y referencias declaradas.
    for (const a of r.archivos.filter(x => /\.(tscn|tres)$/.test(x.ruta))) {
      const secs = leerGodot(leer(a.ruta)), cab = secs[0], ext = secs.filter(x => x.tipo === "ext_resource"), sub = secs.filter(x => x.tipo === "sub_resource");
      igual(cab.tipo, a.ruta.endsWith(".tscn") ? "gd_scene" : "gd_resource", a.ruta); igual(cab.attr.format, "3"); igual(Number(cab.attr.load_steps), ext.length + sub.length + 1, `${a.ruta}: load_steps`);
      const ids = new Set(); for (const e of [...ext, ...sub]) { ok(e.attr.id && !ids.has(e.tipo + e.attr.id), `${a.ruta}: id único`); ids.add(e.tipo + e.attr.id); ok(e.attr.type, "tipo del recurso"); } for (const e of ext) existe(e.attr.path);
      const cuerpo = leer(a.ruta); for (const m of cuerpo.matchAll(/ExtResource\("([^"]+)"\)/g)) ok(ids.has("ext_resource" + m[1]), `${a.ruta}: ExtResource ${m[1]} declarado`); for (const m of cuerpo.matchAll(/SubResource\("([^"]+)"\)/g)) ok(ids.has("sub_resource" + m[1]), `${a.ruta}: SubResource ${m[1]} declarado`);
      for (const e of ext) ok(cuerpo.includes(`ExtResource("${e.attr.id}")`), `${a.ruta}: ${e.attr.id} se usa`); if (!a.ruta.endsWith(".tscn")) igual(secs[secs.length - 1].tipo, "resource");
    }
    p.mapas.forEach((m, i) => {
      const base = `mapas/${R.aId(m.id)}`, ts = leerGodot(leer(`${base}_teselas.tres`)), fuente = ts.find(x => x.tipo === "sub_resource"), png = R.decodificarPng(por.get(`${base}_teselas.png`).bytes), tw = m.tesela.w, n = m.ancho * m.alto;
      igual(ts[0].attr.type, "TileSet"); igual(fuente.attr.type, "TileSetAtlasSource"); igual(fuente.props.texture_region_size, `Vector2i(${tw}, ${tw})`); igual(ts[ts.length - 1].props.tile_size, `Vector2i(${tw}, ${tw})`); ok(ts[ts.length - 1].props["sources/0"].startsWith("SubResource"));
      const teselas = new Set(Object.keys(fuente.props).filter(k => /^\d+:\d+\/0$/.test(k)).map(k => k.slice(0, -2)));
      ok(!Object.keys(fuente.props).some(k => k.includes("physics_layer")), "la colisión ya no va en las teselas");
      for (const t of teselas) { const [x, y] = t.split(":").map(Number); ok((x + 1) * tw <= png.w && (y + 1) * tw <= png.h, "la tesela cabe en la imagen"); }
      const esc = leerGodot(leer(`${base}.tscn`)), nodos = esc.filter(x => x.tipo === "node"), raiz = nodos[0], capas = nodos.filter(x => x.attr.type === "TileMapLayer"), rutas = new Set(["."]);
      igual(raiz.attr.type, "Node2D"); ok(!("parent" in raiz.attr)); igual(raiz.props.script, 'ExtResource("0_mapa")'); igual(JSON.parse(raiz.props["metadata/retablo_mapa"]), m.id);
      for (const nd of nodos.slice(1)) { ok(rutas.has(nd.attr.parent), `${m.nombre}: el padre «${nd.attr.parent}» de «${nd.attr.name}» existe`); const ruta = nd.attr.parent === "." ? nd.attr.name : `${nd.attr.parent}/${nd.attr.name}`; ok(!rutas.has(ruta) && !/[.:@/"%]/.test(nd.attr.name), `nombre de nodo único y válido: ${ruta}`); rutas.add(ruta); }
      igual(capas.length, m.capas.filter(c => c.visible).length, "una TileMapLayer por capa visible");
      let puestas = 0;
      for (const capa of capas) {
        igual(capa.props.tile_set, 'ExtResource("1_teselas")'); const b = /^PackedByteArray\((.*)\)$/.exec(capa.props.tile_map_data)[1].split(",").map(Number); igual((b.length - 2) % 12, 0, "cabecera de 2 bytes y 12 por casilla"); igual(b[0] + b[1] * 256, 0, "formato 0"); ok(b.every(v => Number.isInteger(v) && v >= 0 && v <= 255));
        for (let k = 2; k < b.length; k += 12) { const u = j => b[k + j] + b[k + j + 1] * 256, x = u(0), y = u(2), t = `${u(6)}:${u(8)}`; ok(x < m.ancho && y < m.alto, "casilla dentro del mapa"); igual(u(4), 0, "fuente 0"); igual(u(10), 0); ok(teselas.has(t), `la tesela ${t} está en el TileSet`); puestas++; }
      }
      ok(puestas > n / 2);
      // Colisión fundida: un StaticBody2D «Colision» con rectángulos que cubren cada casilla sólida una sola vez.
      const cuerpo = nodos.find(x => x.attr.name === "Colision"), formas = nodos.filter(x => x.attr.parent === "Colision"), tamanos = new Map(esc.filter(x => x.tipo === "sub_resource").map(x => [x.attr.id, x])), cubierto = new Array(n).fill(0);
      igual(cuerpo.attr.type, "StaticBody2D"); igual(cuerpo.attr.parent, "."); ok(formas.length >= 1 && formas.length < Array.from(m.colision).filter(v => v > 0).length, `${m.nombre}: menos formas que casillas sólidas (${formas.length})`);
      for (const f of formas) {
        igual(f.attr.type, "CollisionShape2D"); const sr = tamanos.get(/^SubResource\("([^"]+)"\)$/.exec(f.props.shape)[1]); igual(sr.attr.type, "RectangleShape2D");
        const [w, h] = /^Vector2\(([\d.]+), ([\d.]+)\)$/.exec(sr.props.size).slice(1).map(Number), [cx, cy] = /^Vector2\(([\d.]+), ([\d.]+)\)$/.exec(f.props.position).slice(1).map(Number), x0 = (cx - w / 2) / tw, y0 = (cy - h / 2) / tw;
        ok(Number.isInteger(x0) && Number.isInteger(y0) && w % tw === 0 && h % tw === 0, "rectángulo alineado a las casillas");
        for (let yy = y0; yy < y0 + h / tw; yy++) for (let xx = x0; xx < x0 + w / tw; xx++) cubierto[yy * m.ancho + xx]++;
      }
      igual(cubierto.join(), Array.from(m.colision).map(v => (v > 0 ? 1 : 0)).join(), `${m.nombre}: los rectángulos cubren justo la colisión del mapa`);
      const evs = nodos.filter(x => "metadata/retablo_evento" in x.props); igual(evs.length, m.eventos.length); for (const e of evs) { igual(e.attr.parent, "Eventos"); ok(/^Vector2\(\d+(\.\d+)?, \d+(\.\d+)?\)$/.test(e.props.position)); }
      if (i === 0) { igual(nodos.filter(x => x.attr.type === "Parallax2D").length, 1); igual(nodos.find(x => x.attr.type === "Parallax2D").props.scroll_scale, "Vector2(0.5, 1.0)"); ok(capas.some(c => c.props.modulate === "Color(1, 1, 1, 0.8)") && capas.some(c => c.props.z_index === "1")); ok(nodos.some(x => x.attr.name === "Inicio")); const vecino = evs.find(e => e.props["metadata/retablo_evento"] === "3"); igual(vecino.attr.type, "AnimatedSprite2D"); ok(vecino.props.sprite_frames.includes("vecino") && vecino.props.animation.startsWith("&\"") && vecino.props.flip_h === "true", "el vecino mira a la izquierda"); }
      else { const sp = evs.find(e => e.attr.type === "Sprite2D"); ok(sp && sp.props.region_enabled === "true" && /^Rect2\(\d+, \d+, 16, 16\)$/.test(sp.props.region_rect), "evento con gráfico de tesela"); }
    });
    // SpriteFrames de los personajes y datos.
    const sf = leerGodot(leer("personajes/vecino.tres")); igual(sf[0].attr.type, "SpriteFrames"); ok(sf[sf.length - 1].props.animations.includes("&\"idle\""), "animación de reposo");
    const datos = JSON.parse(leer("datos/datos.json")), evs = JSON.parse(leer("datos/eventos.json")), gd = leer("retablo_datos.gd");
    igual(datos.mapas.length, 2); existe(datos.mapas[0].escena); igual(datos.mapas[0].colision.length, 300); igual(datos.actores[0].nombre, p.datos.actores[0].nombre); igual(datos.atributosPorNivel[1].pv.length, 99); existe(datos.personajes[0].fotogramas); igual(evs.mapas[p.mapas[0].id].length, p.mapas[0].eventos.length); igual(evs.comunes[0].nombre, "Recompensa");
    ok(gd.startsWith("extends Node\n") && gd.includes('const CARPETA := "res://juego/retablo"') && !/^ +\S/m.test(gd), "el script sangra con tabuladores"); igual((gd.match(/^func /gm) ?? []).length, 9); for (const m of gd.matchAll(/^func \w+\(.*\) -> \w+:$/gm)) ok(m[0].length > 10);
    { let previa = 0; for (const l of gd.split("\n")) { if (!l.trim()) continue; const t = /^\t*/.exec(l)[0].length; ok(t <= previa + 1, `sangría del script: ${l}`); previa = t; if (/^\t*(func|if|for)\b/.test(l)) ok(l.trimEnd().endsWith(":"), `dos puntos al final: ${l}`); } }
    igual((gd.match(/\(/g) ?? []).length, (gd.match(/\)/g) ?? []).length, "paréntesis emparejados"); igual((gd.match(/"/g) ?? []).length % 2, 0, "comillas emparejadas");
    // Intérprete de eventos: estructura de GDScript 4 y comandos que conoce, que son los del editor.
    const ev = leer("retablo_eventos.gd"); ok(ev.startsWith("extends Node\n") && !/^ +\S/m.test(ev) && !ev.includes("\r"), "intérprete con tabuladores");
    { let previa = 0; for (const l of ev.split("\n")) { if (!l.trim() || /^\t*##/.test(l)) continue; const t = /^\t*/.exec(l)[0].length; ok(t <= previa + 1, `sangría del intérprete: ${l}`); previa = t; if (/^\t*(func|if|elif|else|for|while|match)\b/.test(l) || /^\t*"[^"]*"(, "[^"]*")*:$/.test(l) || /^\t*_:$/.test(l)) ok(l.trimEnd().endsWith(":"), `dos puntos al final: ${l}`); if (t === 0) { ok(/^(extends |signal |var |func |const )/.test(l), `línea de nivel superior válida: ${l}`); } } }
    { let par = 0, cor = 0, lla = 0; for (const ch of ev.replace(/"(?:[^"\\]|\\.)*"/g, "\"\"")) { par += ch === "(" ? 1 : ch === ")" ? -1 : 0; cor += ch === "[" ? 1 : ch === "]" ? -1 : 0; lla += ch === "{" ? 1 : ch === "}" ? -1 : 0; ok(par >= 0 && cor >= 0 && lla >= 0, "cierres en orden"); } igual([par, cor, lla].join(), "0,0,0", "paréntesis, corchetes y llaves emparejados fuera de las cadenas"); }
    const funcs = [...ev.matchAll(/^func (\w+)\(([^)]*)\)(?: -> (\w+))?:$/gm)]; igual(funcs.length, (ev.match(/^func /gm) ?? []).length, "cabeceras de función bien formadas"); for (const f of funcs) ok(f[3], `${f[1]} declara el tipo que devuelve`);
    const nombresFn = new Set(funcs.map(f => f[1])); for (const m of ev.matchAll(/(?<![.\w])(_\w+)\(/g)) ok(nombresFn.has(m[1]), `función propia definida: ${m[1]}`);
    const llamadasDatos = new Set([...ev.matchAll(/RetabloDatos\.(\w+)/g)].map(m => m[1])); for (const n of llamadasDatos) ok(new RegExp(`^(func ${n}\\(|var ${n}\\b)`, "m").test(gd), `RetabloDatos.${n} existe en retablo_datos.gd`);
    for (const c of ["texto", "elecciones", "si", "bucle", "salir_bucle", "saltar", "etiqueta", "interruptor", "variable", "local", "oro", "objeto", "esperar", "teletransporte", "sonido", "musica", "evento_comun"]) { ok(c in R.COMANDOS, `el editor tiene el comando ${c}`); ok(new RegExp(`^\\t{3}(?:"[^"]*", )*"${c}"(?:, "[^"]*")*:$`, "m").test(ev), `el intérprete ejecuta ${c}`); }
    for (const m of ev.matchAll(/^\t{3}"(\w+)"/gm)) ok(m[1] in R.COMANDOS, `comando conocido: ${m[1]}`);
    ok(ev.includes("signal teletransporte(") && ev.includes("func ejecutar_evento(mapa: String, id: int) -> void:"), "señal y punto de entrada");
    ok(ev.includes("func aplicar_graficos(raiz: Node) -> void:") && por.has("retablo_mapa.gd"), "la escena pide el gráfico de la página activa");
    ok(por.has("fuente/fuente.png") && datos.fuente && datos.fuente.glifos.A && datos.fuente.iconos.length === 10, "la fuente de píxel viaja con el proyecto"); existe(datos.fuente.imagen);
    ok(ev.includes("func _pintar(trozos: Array) -> void:") && !ev.includes("_codigos"), "el mensaje se pinta con la fuente, el color y el icono");
    for (const lista of Object.values(evs.mapas)) for (const e of lista) for (const pg of e.paginas ?? []) if (pg.grafico && pg.grafico.tipo === "tesela") ok(pg.grafico.atlas && pg.grafico.atlas.w > 0 && pg.grafico.atlas.h > 0, "la tesela del evento lleva su rectángulo en el atlas");
    for (const [k, ruta] of Object.entries(datos.audio)) { ok(p.audio[k], k); existe(ruta); }
    ok(leer("LEEME_GODOT.txt").includes("RetabloEventos") && leer("LEEME_GODOT.txt").includes(".import"), "el LEEME explica el intérprete y los .import");
  }
});

prueba("RPG Maker: el suelo animado y la cascada van a A1, y la pared a A3", () => {
  const p = R.crearProyecto("auto"), tw = 48, img = R.crearMapa(tw * 8, tw * 6);
  const rojo = R.rgba(220, 30, 30), verde = R.rgba(30, 180, 50), azul = R.rgba(30, 60, 220);
  R.rectangulo(img, 0, 0, tw * 6 - 1, tw * 3 - 1, rojo, true);
  R.rectangulo(img, 0, tw * 3, tw * 2 - 1, tw * 5 - 1, verde, true);
  R.rectangulo(img, tw * 2, tw * 3, tw * 4 - 1, tw * 6 - 1, azul, true);
  const h = R.crearHoja(p, "h", img, tw, tw);
  h.autoteselas.push({ id: "agua", nombre: "agua", x: 0, y: 0, cuadros: 3, ms: 200 });
  h.autoteselas.push({ id: "muro", nombre: "muro", x: 0, y: 3, tipo: "pared" });
  h.autoteselas.push({ id: "caida", nombre: "caida", x: 2, y: 3, tipo: "cascada", cuadros: 3, ms: 200 });
  const m = R.crearMapaJuego(p, "m", 4, 4, tw, tw); p.mapas.push(m);
  const agua = R.codigoDe(m, h.id, 0, true), muro = R.codigoDe(m, h.id, 1, true), caida = R.codigoDe(m, h.id, 2, true);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) R.ponerCelda(m, m.capas[0], x, y, agua);
  R.ponerCelda(m, m.capas[1], 1, 1, muro);
  R.ponerCelda(m, m.capas[2], 2, 0, caida);
  const r = R.exportarJuegoRpgMaker(p), por = new Map(r.archivos.map(a => [a.ruta, a]));
  const mapa = JSON.parse(new TextDecoder().decode(por.get("data/Map001.json").bytes)), n = 16;
  const ids = new Set(mapa.data.slice(0, n * 3));
  ok([...ids].some(t => t >= R.ID_A1 && t < R.ID_A2), "el suelo animado va a A1");
  ok([...ids].some(t => t >= R.ID_A3 && t < R.ID_A3 + 32 * 48), "la pared va a A3");
  const ts = JSON.parse(new TextDecoder().decode(por.get("data/Tilesets.json").bytes))[1];
  ok(ts.tilesetNames[0] && ts.tilesetNames[2], "A1 y A3 tienen hoja");
  const a1 = R.decodificarPng(por.get(`img/tilesets/${ts.tilesetNames[0]}.png`).bytes);
  const a3 = R.decodificarPng(por.get(`img/tilesets/${ts.tilesetNames[2]}.png`).bytes);
  igual(`${a1.w}x${a1.h}`, "768x576"); igual(`${a3.w}x${a3.h}`, "768x384");
  igual(R.leer(a1, 0, 0) & 0xffffff, rojo & 0xffffff, "el agua cae en el primer hueco de A1");
  const o = R.origenA1(5, 0); igual(R.leer(a1, o.x * 48, o.y * 48) & 0xffffff, azul & 0xffffff, "la cascada cae en su hueco de A1");
  const p3 = R.origenA3(0); igual(R.leer(a3, p3.x * 48, p3.y * 48) & 0xffffff, verde & 0xffffff, "la pared cae en A3");
  const centro = mapa.data[5];
  igual(R.FORMAS_A2[(centro - R.ID_A1) % 48].join(), R.cuartosDeCelda(m, m.capas[0], 1, 1, p).join(), "la forma del agua rodeada es la de A2");
  const idMuro = mapa.data[n + 5];
  igual(R.FORMAS_PARED[(idMuro - R.ID_A3) % 48].join(), R.cuartosDeCelda(m, m.capas[1], 1, 1, p).join(), "la forma de la pared es la de A3");
});

console.log("Pasada final: edición, juego y exportaciones");
prueba("varita, lazo y máscaras: selección por color, por contorno y combinada", () => {
  const m = R.crearMapa(10, 10), rojo = R.rgba(200, 0, 0), casi = R.rgba(205, 3, 0), azul = R.rgba(0, 0, 200);
  R.rectangulo(m, 1, 1, 3, 3, rojo, true); R.rectangulo(m, 6, 6, 8, 8, rojo, true); R.poner(m, 4, 2, casi); R.poner(m, 0, 9, azul);
  let k = R.mascaraVarita(m, 2, 2, 0, true); igual(k.m.reduce((s, v) => s + v, 0), 9, "contigua y exacta"); igual(JSON.stringify(k.caja), JSON.stringify({ x: 1, y: 1, w: 3, h: 3 }));
  k = R.mascaraVarita(m, 2, 2, 8, true); igual(k.m.reduce((s, v) => s + v, 0), 10, "con tolerancia entra el color parecido");
  k = R.mascaraVarita(m, 2, 2, 0, false); igual(k.m.reduce((s, v) => s + v, 0), 18, "no contigua: todo el color");
  igual(R.mascaraVarita(m, 5, 0, 0, true).m[0], 1, "lo transparente también se elige");
  const l = R.mascaraLazo(10, 10, [[1, 1], [8, 1], [8, 8]]); ok(l.m[1 * 10 + 7] && l.m[7 * 10 + 7.5 | 0] && !l.m[7 * 10 + 1], "triángulo del lazo"); igual(l.caja.x, 1); igual(l.caja.h, 8);
  const u = R.combinarMascaras(R.mascaraRect(10, 10, { x: 0, y: 0, w: 2, h: 2 }), R.mascaraRect(10, 10, { x: 1, y: 1, w: 2, h: 2 }), "unir"); igual(u.m.reduce((s, v) => s + v, 0), 7);
  const r = R.combinarMascaras(R.mascaraRect(10, 10, { x: 0, y: 0, w: 2, h: 2 }), R.mascaraRect(10, 10, { x: 1, y: 1, w: 2, h: 2 }), "restar"); igual(r.m.reduce((s, v) => s + v, 0), 3);
  igual(R.combinarMascaras(R.mascaraRect(10, 10, { x: 0, y: 0, w: 1, h: 1 }), R.mascaraRect(10, 10, { x: 5, y: 5, w: 1, h: 1 }), "cruzar"), null, "sin cruce no queda selección");
  const kv = R.mascaraVarita(m, 2, 2, 0, false), trozo = R.recortarMascara(m, kv); igual(trozo.w, 8); igual(contar(trozo), 18); const c = R.clonarMapa(m); R.borrarMascara(c, kv); igual(contar(c), 2, "solo queda lo que no estaba seleccionado");
  igual(R.bordesDeMascara(R.mascaraRect(10, 10, { x: 2, y: 2, w: 2, h: 1 })).length, 6, "seis segmentos de borde");
});
prueba("transformación libre: escalar sin colores nuevos, voltear y girar sin dientes", () => {
  const m = R.crearMapa(6, 4), a = R.rgba(10, 20, 30), b = R.rgba(200, 100, 50); R.rectangulo(m, 0, 0, 5, 3, a, true); R.rectangulo(m, 0, 0, 2, 3, b, true);
  let t = R.transformarTrozo(m, 2, 2, 0); igual(t.mapa.w, 12); igual(t.mapa.h, 8); igual(t.dx, -3); igual(t.dy, -2); igual(contar(t.mapa), 96);
  ok([...R.contarColores(t.mapa).keys()].every(c => c === (a & 0xffffff) || c === (b & 0xffffff)), "sin colores nuevos al escalar");
  t = R.transformarTrozo(m, -1, 1, 0); igual(R.leer(t.mapa, 5, 0), b, "escala negativa = espejo"); igual(R.leer(t.mapa, 0, 0), a);
  t = R.transformarTrozo(m, 1, 1, 90); igual(contar(t.mapa), 24, "90° exacto"); ok(t.mapa.h >= 6 && t.mapa.w >= 4);
  t = R.transformarTrozo(m, 1, 1, 30); ok([...R.contarColores(t.mapa).keys()].every(c => c === (a & 0xffffff) || c === (b & 0xffffff)), "sin colores nuevos al girar"); cerca(contar(t.mapa), 24, 6, "el área se conserva");
  t = R.transformarTrozo(m, 0.5, 0.5, 0); igual(t.mapa.w, 3); igual(t.mapa.h, 2);
});

prueba("capas de objetos de TESELA: todos los elementos en su orden, editables y movibles", () => {
  const { p, h, m } = mundoDePrueba(), c = R.crearCapaMapa(m, "Objetos", "objetos"); m.capas.push(c);
  m.piezas.flor = { hoja: h.id, rect: [32, 16, 48, 32], escala: 1 };
  c.elementos.push(R.crearElemento("degradado", 0, 0), R.crearElemento("rect", 10, 10), R.crearElemento("pieza", 4, 4, "flor"), R.crearElemento("texto", 2, 60), R.crearElemento("halo", 64, 40), R.crearElemento("banda", 0, 80, "flor"), R.crearElemento("esparcir", 0, 0, "flor"));
  igual(c.elementos.map(R.claveDeElemento).join(), "degradado,rect,pieza,texto,halo,banda,esparcir");
  const img = R.componerCapaDeObjetos(p, m, c); igual(img.w, m.lienzo.w);
  igual(R.leer(img, 20, 15), R.hexAColor("#26394d"), "el rectángulo tapa al degradado (va después)");
  c.elementos.splice(1, 1); c.elementos.push(R.crearElemento("rect", 10, 10)); c.elementos[c.elementos.length - 1].color = "#ff0000";
  igual(R.leer(R.componerCapaDeObjetos(p, m, c), 12, 12), R.hexAColor("#ff0000"), "el último elemento queda encima de la pieza");
  ok(contar(R.recortar(R.componerCapaDeObjetos(p, m, c), 2, 60, 60, 12)) > 20, "el texto se dibuja con la fuente de píxel");
  const halo = R.componerCapaDeObjetos(p, m, { ...c, elementos: [R.crearElemento("halo", 64, 40)] }); ok(R.canalA(R.leer(halo, 64, 40)) > R.canalA(R.leer(halo, 64 + 30, 40)), "el halo se desvanece hacia fuera");
  const e = R.crearElemento("rect", 10, 10); R.moverElemento(e, 5, -2); igual(e.rect.join(), "15,8,47,24"); const b = R.cajaDeElemento(p, m, e); igual([b.x, b.y, b.w, b.h].join(), "15,8,32,16");
  const t = R.crearElemento("texto", 3, 4); R.moverElemento(t, 1, 1); igual([t.x, t.y].join(), "4,5"); const z = R.crearElemento("esparcir", 0, 0, "flor"); R.moverElemento(z, 2, 3); igual(z.zona.slice(0, 2).join(), "2,3");
  const conFondo = { ...c, fondo: "#123456", elementos: [] }; igual(R.leer(R.componerCapaDeObjetos(p, m, conFondo), 1, 1), R.hexAColor("#123456")); igual(R.leer(R.componerCapaDeObjetos(p, m, conFondo, false), 1, 1), 0);
});
prueba("autoteselas de suelo, pared y cascada, animadas; teselas animadas y volteadas", () => {
  const { p, h, m } = mundoDePrueba(), c = m.capas[0];
  igual(h.autoteselas.map(a => R.tipoDeAuto(a)).join(), "suelo,suelo,suelo,suelo,pared,cascada,suelo"); igual(R.filasDeHoja(h), 12);
  const pared = R.cuartosDeAuto(() => false, "pared"), cascada = R.cuartosDeAuto(() => true, "cascada"); igual(JSON.stringify(pared), "[[0,0],[3,0],[0,3],[3,3]]", "pared suelta: los cuatro bordes"); igual(JSON.stringify(cascada), "[[2,0],[1,0],[2,1],[1,1]]", "cascada rodeada: el interior");
  const cas = h.autoteselas[5], o0 = R.origenDeAuto(h, cas, 0), o1 = R.origenDeAuto(h, cas, 150); igual(o1.y - o0.y, 16, "la cascada anima hacia abajo"); igual(o1.x, o0.x);
  const viva = h.autoteselas[6], v1 = R.origenDeAuto(h, viva, 500); igual(v1.x - R.origenDeAuto(h, viva, 0).x, 32, "el agua anima hacia la derecha");
  igual(R.teselaAnimada(h, 65, 0), 65); igual(R.teselaAnimada(h, 65, 330), 66); igual(R.teselaAnimada(h, 65, 700), 67); igual(R.teselaAnimada(h, 65, 1000), 65); igual(R.teselaAnimada(h, 2, 999), 2, "una tesela sin animar no cambia");
  R.ponerCelda(m, c, 0, 0, R.codigoDe(m, h.id, 69 + 1)); const a0 = R.componerCapaDeTeselas(p, m, c);
  const quieta = R.crearMapa(16, 16), luego = R.crearMapa(16, 16); R.dibujarCelda(quieta, p, m, R.codigoDe(m, h.id, 65), 0, 0, undefined, 0); R.dibujarCelda(luego, p, m, R.codigoDe(m, h.id, 65), 0, 0, undefined, 330); ok(!R.mapasIguales(quieta, luego), "el dibujo cambia con el tiempo"); ok(a0);
  // Volteo y giro: la tesela del cofre abierto volteada es su espejo.
  const cod = R.codigoDe(m, h.id, 64), volteada = R.conVolteo(cod, R.VOLTEO_H), d = R.descifrar(m, volteada); igual(d.volteo, R.VOLTEO_H); igual(d.t, 64);
  const normal = R.crearMapa(16, 16), espejo = R.crearMapa(16, 16); R.dibujarCelda(normal, p, m, cod, 0, 0); R.dibujarCelda(espejo, p, m, volteada, 0, 0); ok(R.mapasIguales(R.espejoH(normal), espejo));
  const b = R.voltearBrocha({ w: 2, h: 1, celdas: [cod, R.codigoDe(m, h.id, 65)] }, "giro"); igual(b.w, 1); igual(b.h, 2); igual(R.descifrar(m, b.celdas[0]).volteo, R.GIRO_90);
  igual(R.conVolteo(R.codigoDe(m, h.id, 0, true), R.VOLTEO_H), R.codigoDe(m, h.id, 0, true), "las autoteselas no se voltean");
});
prueba("gráfica de clases comparable, identificador de proyecto y autoguardado por identificador", () => {
  const p = R.crearProyecto("g"), a = R.crearFicha(p, "clases", "A"), b = R.crearFicha(p, "clases", "B");
  a.curvas = { pv: { inicio: 100, fin: 1000, forma: "lineal" }, atq: { inicio: 5, fin: 50, forma: "lineal" } }; b.curvas = { pv: { inicio: 50, fin: 500, forma: "lineal" } };
  const propia = R.seriesDeGrafica(p, a, "propia"), comun = R.seriesDeGrafica(p, a, "comun"), clases = R.seriesDeGrafica(p, a, "clases", "pv");
  ok(propia.series.find(x => x.nombre === "Ataque").max < 100, "cada curva a su máximo"); ok(comun.series.every(x => x.max === comun.max) && comun.max >= 1000, "escala común");
  igual(clases.series.map(x => x.nombre).join(), "A,B"); igual(clases.series[0].max, clases.series[1].max); igual(clases.series[1].valores[R.NIVEL_MAXIMO - 1], 500);
  ok(/^p[a-z0-9]+$/.test(p.id) && p.id !== R.crearProyecto("g").id, "cada proyecto nuevo tiene su identificador");
  const t = R.escribirProyecto(p); igual(R.leerProyecto(t).id, p.id, "el identificador se guarda");
  const viejo = JSON.parse(t); delete viejo.id; viejo.nombre = "Mi juego"; igual(R.leerProyecto(JSON.stringify(viejo)).id, "n_mi_juego", "los proyectos de antes reciben uno estable");
  const fuente = fs.readFileSync(path.join(RAIZ, "src", "14_autoguardado.ts"), "utf8"); ok(fuente.includes("id = app.proyecto.id") && !/aId\(app\.proyecto\.nombre/.test(fuente), "el autoguardado usa el identificador, no el nombre");
});
prueba("maniquí medio y alto: medidas por proporción, cuello, ojos a escala de la cabeza y peinados", () => {
  for (const [proporcion, cabeza] of [["chibi", [0.33, 0.5]], ["media", [0.17, 0.27]], ["alta", [0.11, 0.2]]]) {
    const pj = R.crearManiqui({ id: "q", nombre: "Q", w: 112, h: 104, alto: 80, proporcion, peinado: "corto", mangas: "largas", pantalon: "largo", arma: "punos" });
    const alto = R.altoDeEsqueleto(pj), c = R.calcularCaja(pj.piezas.cabeza.capas.cuerpo), pelo = R.calcularCaja(pj.piezas.cabeza.capas.pelo), cara = R.calcularCaja(pj.piezas.cabeza.capas.cara);
    const frac = (Math.min(c.y, pelo.y) - (c.y + c.h)) / -alto; ok(frac >= cabeza[0] && frac <= cabeza[1], `${proporcion}: la cabeza (con el cuello) mide ${frac.toFixed(3)} de la altura`);
    ok(cara.h <= c.h * 0.6, `${proporcion}: los ojos van a escala de la cabeza (${cara.h} de ${c.h})`); igual(pj.generador.peinado, "corto");
    if (proporcion !== "chibi") { const pos = R.resolverPose(pj.esqueleto, {}), cuello = R.leer(pj.piezas.cabeza.capas.cuerpo, Math.round(pos.cabeza.x), Math.round(pos.cabeza.y) - 1); ok(cuello >>> 24, `${proporcion}: tiene cuello`); }
    for (const peinado of ["melena", "coleta", "cresta", "calvo"]) { const q = R.crearManiqui({ id: "q", nombre: "Q", w: 112, h: 104, alto: 80, proporcion, peinado, mangas: "cortas", pantalon: "corto", arma: "espada" }); R.aplicarTodasLasPlantillas(q, "espada"); R.generarVistasVerticales(q); ok(q.animaciones.length === 13, `${proporcion}/${peinado}`); }
  }
});
prueba("fuente de píxel: alfabeto completo, tildes compuestas y códigos de los mensajes", () => {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789¡¿ñÑáéíóúÁÉÍÓÚüÜ.,;:!?\"'()-") ok(R.anchoDeLetra(c) >= 1, c);
  const base = R.mapaDeTexto("a", R.rgba(255, 255, 255)), tilde = R.mapaDeTexto("á", R.rgba(255, 255, 255)); ok(contar(tilde) > contar(base), "la tilde añade píxeles"); igual(tilde.h, R.ALTO_FUENTE);
  ok(!R.mapasIguales(R.mapaDeTexto("ñ", R.rgba(255, 255, 255)), R.mapaDeTexto("n", R.rgba(255, 255, 255))), "la ñ no es una n");
  igual(R.anchoTextoPixel("ab", 2), (R.anchoDeLetra("a") + 1 + R.anchoDeLetra("b")) * 2); igual(R.anchoDeLetra("\u4e2d"), R.anchoDeLetra("?"), "lo desconocido sale como «?»");
  const t = R.leerCodigos("Hola \\C[2]verde\\C[0]\\.\\I[3] y \\|fin"); ok(t.some(x => x.c === "v" && x.color === R.COLORES_TEXTO[2])); ok(t.some(x => x.icono === 3)); igual(t.filter(x => x.pausa).map(x => x.pausa).join(), "15,60"); igual(R.textoSinCodigos("a\\C[1]b\\.c"), "abc");
  const lineas = R.maquetarTexto(R.leerCodigos("una frase bastante larga que no cabe en tan poco sitio"), 60, 1); ok(lineas.length >= 3 && lineas.every(l => l.reduce((s, x) => s + (x.c ? R.anchoDeLetra(x.c) + 1 : 0), 0) <= 64), "se parte por palabras");
});

prueba("mensajes con colores, iconos y pausas, en páginas de cuatro líneas", () => {
  const w = juegoDePrueba(), { C } = w, j = new R.Juego(w.p);
  j.ejecutar(R.normalizarPagina({ comandos: [C("texto", { texto: "Uno \\C[2]verde\\C[0] y \\I[1].\\|Dos\nTres\nCuatro\nCinco\nSeis" })] }).comandos); j.avanzar(2);
  const pags = j.paginas(j.ui.mensaje); igual(pags.length, 2, "seis líneas son dos páginas"); igual(pags[0].length, 4);
  for (let i = 0; i < 300 && j.ui.mensaje.espera === 0 && j.ui.mensaje.visibles < R.letrasDe(pags[0]); i++) j.tick();
  const parada = j.ui.mensaje.visibles; ok(j.ui.mensaje.espera > 0 && parada < R.letrasDe(pags[0]), "la pausa \\| para el texto"); j.avanzar(30); igual(j.ui.mensaje.visibles, parada, "durante la pausa no avanza"); j.avanzar(40); ok(j.ui.mensaje.visibles > parada, "y luego sigue");
  tecla(j, "ok", 1); igual(j.ui.mensaje.visibles, R.letrasDe(pags[0]), "la primera pulsación completa la página"); tecla(j, "ok", 1); igual(j.ui.mensaje.pagina, 1, "la segunda pasa de página"); igual(j.ui.mensaje.visibles <= 2, true);
  tecla(j, "ok", 1); tecla(j, "ok", 1); igual(j.ui.mensaje, null, "en la última página se cierra");
});
prueba("condiciones de página con temporizador y con tecla pulsada; temblor, clima, imágenes y rutas que cambian gráfico y velocidad", () => {
  const w = juegoDePrueba(), { C } = w;
  const e = w.evento(5, 1, { comandos: [] }, { condiciones: { temporizador: 3 }, grafico: { tipo: "personaje", personaje: w.pj.id } }, { condiciones: { tecla: "ok" }, comandos: [] });
  const j = new R.Juego(w.p), mv = () => j.eventos.find(v => v.id === e.id); j.avanzar(2); igual(mv().indice, 0);
  j.ejecutar([C("temporizador", { segundos: 5 })]); j.avanzar(10); ok(j.temporizador.activo); igual(mv().indice, 0, "con 5 s todavía no"); j.avanzar(150); igual(mv().indice, 1, "con 3 s o menos, la página del temporizador"); j.avanzar(200); ok(j.temporizador.ticks === 0);
  j.ejecutar([C("temporizador", { accion: "parar" })]); j.avanzar(2); igual(mv().indice, 0); j.teclas.add("ok"); j.avanzar(2); igual(mv().indice, 2, "con la tecla pulsada, su página"); j.teclas.delete("ok"); j.avanzar(2); igual(mv().indice, 0);
  ok(j.condicion({ tipo: "tecla", tecla: "ok" }, j.principal ?? {}) === false); j.mantener = "arriba"; ok(j.condicion({ tipo: "tecla", tecla: "arriba" }, {})); j.mantener = "";
  j.ejecutar([C("temblor", { fuerza: 7, velocidad: 4, fotogramas: 20 }), C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 1 } })]); j.avanzar(3); ok(j.temblor.quedan > 0 && j.variable(1) === 0, "el temblor espera"); j.avanzar(30); igual(j.variable(1), 1);
  j.ejecutar([C("clima", { tipo: "nieve", fuerza: 3 }), C("mostrar_imagen", { n: 2, imagen: "x", x: 4, y: 5, origen: "centro" }), C("mostrar_imagen", { n: 1, imagen: "y" })]); j.avanzar(3);
  igual([j.clima.tipo, j.clima.fuerza].join(), "nieve,3"); igual(Object.keys(j.imagenes).join(), "1,2"); ok(j.imagenes[2].centro && j.imagenes[2].x === 4); j.ejecutar([C("borrar_imagen", { n: 1 })]); j.avanzar(2); igual(Object.keys(j.imagenes).join(), "2");
  const g = JSON.parse(JSON.stringify(j.guardar())), k = new R.Juego(w.p); k.cargar(g); igual(k.clima.tipo, "nieve", "el clima se guarda con la partida");
  j.ejecutar([C("ruta", { objetivo: "jugador", pasos: ["velocidad:6", "grafico:" + w.pj.id, "derecha"] })]); j.avanzar(60); igual(j.jugador.vel, 6, "la ruta cambia la velocidad"); igual(j.jugador.grafico.personaje, w.pj.id); igual(R.nombreDePaso(w.p, "grafico:" + w.pj.id).includes(w.pj.nombre), true);
});
prueba("combate: revivir, táctica por condiciones, estados que persisten, música y sonidos, formaciones grandes y fin del juego", () => {
  const w = juegoDePrueba(), { C, p } = w, F = (l, n, d, t) => Object.assign(R.crearFicha(p, l, n, t), d);
  const pluma = F("objetos", "Pluma", { tipo: "revivir", objetivo: "aliado", formula: "25", precio: 10 }), antidoto = F("objetos", "Antídoto", { tipo: "apoyo", objetivo: "aliado", quitaEstado: 0, formula: "0" });
  const veneno = F("estados", "Veneno", { duracion: 99, danoPorTurno: 10, persiste: true }); antidoto.quitaEstado = veneno.id;
  const mordisco = F("habilidades", "Mordisco", { formula: "a.atq * 2", estado: veneno.id, probabilidad: 100 }), cura = F("habilidades", "Lamer", { tipo: "curacion", objetivo: "aliado", formula: "50" });
  const serpiente = F("enemigos", "Serpiente", { atributos: { pv: 40, pm: 50, atq: 3, def: 0, mag: 0, vel: 50 }, exp: 1, habilidades: [mordisco.id, cura.id], acciones: [{ habilidad: mordisco.id, condicion: "siempre", prioridad: 5 }, { habilidad: cura.id, condicion: "aliado_herido", valor: 60, prioridad: 9 }] });
  const nido = F("grupos", "Nido", { miembros: [{ enemigo: serpiente.id }, { enemigo: serpiente.id }] });
  p.audio.batalla = { nombre: "batalla", datos: "data:audio/wav;base64,UklGRg==" }; p.audio.golpe = { nombre: "golpe", datos: "data:audio/wav;base64,UklGRg==" }; p.sistema.combate = { musica: "batalla", golpe: "golpe" };
  // Táctica: con un aliado herido, la serpiente cura en vez de morder.
  let j = new R.Juego(p, 3), audio = []; j.alAudio = (t, a) => audio.push(`${t}:${a}`); j.ejecutar([C("musica", { archivo: "golpe" }), C("combate", { grupo: nido.id })]); j.avanzar(3); const c = j.ui.combate;
  ok(audio.includes("musica:batalla"), "suena la música de combate"); igual(c.eleccionTactica(c.enemigos[0]).id, mordisco.id); c.enemigos[1].pv = 10; igual(c.eleccionTactica(c.enemigos[0]).id, cura.id, "con un aliado herido, cura");
  c.enemigos[1].pv = 40; librar(j, ["ok", "ok"]); ok(audio.includes("sonido:golpe"), "suena el golpe"); igual(audio[audio.length - 1], "musica:golpe", "al acabar vuelve la música de antes");
  const g0 = j.grupo[0]; ok((g0.estados ?? []).some(e => e.id === veneno.id), "el veneno sigue fuera del combate");
  // Por el mapa, cada 20 pasos el veneno resta vida, sin dejar a nadie caído.
  g0.pv = 3; for (let i = 0; i < 40; i++) { j.mover ? 0 : 0; j.pasosDados++; if (j.pasosDados % 20 === 0) j["estadosAlAndar"](); } igual(g0.pv, 1, "el veneno no deja caído a nadie fuera del combate");
  j.cambiar(j.objetos, antidoto.id, 1); igual(R.usarFuera(j, antidoto, null, g0).length > 0, true); ok(!(g0.estados ?? []).length, "el antídoto quita el veneno");
  // Revivir: un caído no se cura, pero la pluma lo levanta (dentro y fuera del combate).
  g0.pv = 0; igual(R.usarFuera(j, w.pocion, null, g0), "", "una poción no levanta a un caído"); ok(R.usarFuera(j, pluma, null, g0).includes("+25")); igual(g0.pv, 25);
  j.entrar(w.beto.id); j.grupo[1].pv = 0; j.cambiar(j.objetos, pluma.id, 1); j.ejecutar([C("combate", { grupo: nido.id })]); j.avanzar(3); const c2 = j.ui.combate;
  igual(c2.aliados[1].pv, 0, "entra caído"); c2.tecla("abajo"); c2.tecla("abajo"); c2.tecla("ok"); const fila = c2.renglones.findIndex(r => r.ficha.id === pluma.id); for (let i = 0; i < fila; i++) c2.tecla("abajo"); c2.tecla("ok"); igual(c2.fase, "objetivo"); igual(c2.candidatos.map(l => l.nombre).join(), "Beto", "solo se elige entre los caídos");
  // Formaciones grandes: ocho aliados y diez enemigos caben en la ventana.
  const grande = F("grupos", "Horda", { miembros: Array.from({ length: 10 }, () => ({ enemigo: serpiente.id, x: 40, y: 40 })) }); j = new R.Juego(p); for (let i = 0; i < 7; i++) { const a = F("actores", "A" + i, {}); j.entrar(a.id); }
  j.ejecutar([C("combate", { grupo: grande.id })]); j.avanzar(3); const c3 = j.ui.combate, W = 480, H = 270;
  igual(c3.aliados.length, 8); igual(c3.enemigos.length, 10); ok([...c3.aliados, ...c3.enemigos].every(l => l.x >= 8 && l.x <= W - 8 && l.y >= 30 && l.y <= H - 60), "todos dentro de la ventana y por encima de la ventana del grupo");
  ok(new Set(c3.enemigos.map(l => `${l.x},${l.y}`)).size === 10, "sin dos en el mismo sitio");
  // Fin del juego: perder con «fin de la partida al perder» lleva a esa pantalla, y desde ella se carga o se vuelve al título.
  j = new R.Juego(p); let titulo = 0; j.alTitulo = () => { titulo++; }; j.ejecutar([C("combate", { grupo: w.dura.id, finAlPerder: true, perder: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 9 } })] })]); j.avanzar(3); librar(j, ["ok", "ok"]);
  ok(j.ui.finDeJuego, "pantalla de fin del juego"); igual(j.variable(1), 0, "no sigue por la rama de perder"); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(titulo, 1, "vuelve al título");
});
prueba("ranuras de guardado, opciones y avisos de uso al borrar", () => {
  const w = juegoDePrueba(), { C, p } = w, j = new R.Juego(p), almacen = {};
  j.alGuardar = (e, r) => { almacen[r] = { ...e, fecha: r * 1000 }; }; j.alCargar = r => almacen[r] ?? null; j.alListar = () => [1, 2, 3, 4].map(r => almacen[r] ? { ranura: r, mapa: almacen[r].mapa, nivel: 1, oro: almacen[r].oro, fecha: almacen[r].fecha } : null);
  let opciones = null, pantalla = 0; j.alOpciones = o => { opciones = o; }; j.alPantallaCompleta = () => { pantalla++; };
  tecla(j, "cancelar", 1); for (let i = 0; i < 4; i++) tecla(j, "abajo", 1); tecla(j, "ok", 1); tecla(j, "abajo", 1); tecla(j, "abajo", 1); j.oro = 33; tecla(j, "ok", 1); igual(almacen[3].oro, 33, "guarda en la ranura 3"); tecla(j, "cancelar", 1);
  tecla(j, "abajo", 1); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(j.ui.menu.pantalla, "opciones"); tecla(j, "izquierda", 1); igual(opciones.musica, 70); tecla(j, "abajo", 1); tecla(j, "derecha", 1); igual(opciones.efectos, 90); tecla(j, "abajo", 1); tecla(j, "ok", 1); igual(pantalla, 1, "pantalla completa");
  // Avisos al borrar: los eventos que citan una ficha, un mapa, un sonido o un personaje.
  w.evento(2, 2, { comandos: [C("objeto", { id: w.pocion.id, cantidad: 1 }), C("teletransporte", { mapa: w.m2.id }), C("sonido", { archivo: "pum" }), C("tienda", { articulos: [{ lista: "equipo", id: w.espada.id }] })], grafico: { tipo: "personaje", personaje: w.pj.id } });
  ok(R.usosDeFicha(p, "objetos", w.pocion.id).some(t => t.includes("Uno")), "ficha usada por un comando"); ok(R.usosDeFicha(p, "equipo", w.espada.id).some(t => t.includes("Uno")), "y por una tienda");
  igual(R.usosEnEventos(p, { tipo: "mapa", id: w.m2.id }).length, 1); igual(R.usosEnEventos(p, { tipo: "audio", id: "pum" }).length, 1); ok(R.usosDePersonaje(p, w.pj.id).some(t => t.includes("gráfico")));
  igual(R.usosEnEventos(p, { tipo: "mapa", id: w.m.id }).length, 0);
});

prueba("avisos de exportación traducidos al inglés, sin traducir los nombres propios", () => {
  const motor = (() => { const c = {}; vm.runInNewContext(fs.readFileSync(path.join(RAIZ, "js", "motor_autonomo.js"), "utf8"), c); return c.Retablo.MOTOR_AUTONOMO; })();
  const p = R.leerProyecto(fs.readFileSync(path.join(RAIZ, "ejemplos", "vela.json"), "utf8")), sinAnim = JSON.parse(JSON.stringify(p.personajes[0]));
  sinAnim.id = "quieto"; sinAnim.nombre = "Estatua Fría"; sinAnim.animaciones = []; p.personajes.push(sinAnim);
  p.audio.timbre = { nombre: "Timbre Viejo.wav", datos: "data:audio/wav;base64,UklGRg==" };
  p.mapas[0].eventos[1].paginas[0].comandos.push({ c: "cosa_rara" }, { c: "animacion", objetivo: "jugador", movimiento: "ataque" }, { c: "si", cond: { tipo: "oro", op: "==", valor: 5 }, entonces: [] }, { c: "sonido", archivo: "timbre", volumen: 60 });
  p.eventosComunes = [...(p.eventosComunes ?? []), { id: 90, nombre: "Rutina Nocturna", disparador: "automatico", interruptor: 0, comandos: [] }];
  const vacio = R.crearProyecto("Vacío"), avisos = new Set();
  for (const r of [R.exportarJuegoRpgMaker(p), R.exportarJuegoGodot(p), R.exportarJuegoPhaser(p), R.exportarJuegoHtml5(p, motor), R.exportarJuegoRpgMaker(vacio), R.exportarJuegoGodot(vacio), R.exportarJuegoHtml5(vacio, motor)]) for (const a of r.avisos) avisos.add(a);
  ok(avisos.size >= 10, `avisos variados: ${avisos.size}`); for (const n of ["Estatua Fría", "Rutina Nocturna", "cosa_rara", "Timbre Viejo.wav"]) ok([...avisos].some(a => a.includes(n)), `hay un aviso con «${n}»`);
  const antes = R.idioma; R.idioma = "en";
  try {
    for (const a of avisos) {
      const t = R.tr(a); const propias = new Set(a.split(/[\s:;,.«»]+/)), nuevas = t.replace(/[«“][^»”]*[»”]/g, "").split(/[\s:;,.]+/).filter(w => !propias.has(w));
      ok(t !== a && !nuevas.some(w => /[áéíóúñ¿¡]/i.test(w)), `aviso sin traducir: ${a} → ${t}`);
      for (const m of a.matchAll(/«([^»]+)»/g)) ok(t.includes(m[1]) || (R.tr(m[1]) !== m[1] && t.includes(R.tr(m[1]))), `el nombre «${m[1]}» se conserva (o es un texto de la interfaz traducido): ${t}`);
    }
  } finally { R.idioma = antes; }
});

console.log("Versión 1.0.1");
prueba("maniquíes: retrato e icono propios dibujados con su peinado, su cara, su ropa y sus colores clave", () => {
  const conColor = (m, hex) => { const c = R.hexAColor(hex); for (let i = 0; i < m.u.length; i++) if ((m.u[i] | 0) === (c | 0)) return true; return false; };
  for (const proporcion of ["chibi", "media", "alta"]) for (const peinado of ["corto", "melena", "coleta", "cresta", "calvo"]) {
    const pj = R.crearManiqui({ id: "q", nombre: "Q", w: 128, h: 104, alto: proporcion === "chibi" ? 48 : 80, proporcion, peinado, mangas: "largas", pantalon: "largo", arma: "rifle" }), nombre = `${proporcion}/${peinado}`;
    for (const capa of ["cuerpo", "ropa", "cara"].concat(peinado === "calvo" ? [] : ["pelo"])) ok(pj.retrato.capas[capa] && !R.estaVacio(pj.retrato.capas[capa]), `${nombre}: el retrato tiene la capa ${capa}`);
    const r = R.componerEstampa(pj, pj.retrato), c = R.calcularCaja(r), ic = R.componerEstampa(pj, pj.icono), ci = R.calcularCaja(ic);
    ok(c && c.w > 30 && c.h > 40, `${nombre}: el busto llena el retrato (${c && c.w} × ${c && c.h})`); ok(contar(r) > 48 * 48 * 0.33, `${nombre}: retrato lleno`);
    ok(ci && ci.w >= 11 && ci.h >= 14 && contar(ic) > 16 * 16 * 0.4, `${nombre}: el icono es la cabeza entera (${ci && ci.w} × ${ci && ci.h})`);
    const rp = (id, i) => pj.paleta.rampas.find(x => x.id === id).colores[i];
    ok(conColor(pj.retrato.capas.cara, rp("ojos", 0)) && conColor(pj.retrato.capas.cara, rp("ojos", 1)) && conColor(pj.retrato.capas.cara, "#ffffff"), `${nombre}: ojos con sus dos tonos y brillo`);
    ok(conColor(pj.retrato.capas.cara, rp("piel", 2)), `${nombre}: boca`); ok(conColor(pj.retrato.capas.ropa, rp("ropa", 1)) && conColor(pj.retrato.capas.ropa, rp("ropa", 2)), `${nombre}: ropa con su rampa`);
    if (peinado !== "calvo") ok(conColor(pj.retrato.capas.pelo, rp("pelo", 1)) && conColor(pj.retrato.capas.pelo, rp("pelo", 2)), `${nombre}: pelo con su rampa`);
    if (peinado === "corto" || peinado === "melena") ok(conColor(pj.retrato.capas.pelo, rp("pelo", 0)), `${nombre}: brillo en el pelo`);
    // Contorno selectivo: el color de contorno por el lado de la sombra y tonos oscuros de los materiales por el de la luz.
    ok(conColor(pj.retrato.capas.cuerpo, pj.contorno) && conColor(pj.retrato.capas.cuerpo, peinado === "calvo" || peinado === "cresta" ? rp("piel", 2) : rp("pelo", 2)), `${nombre}: contorno selectivo`);
    // Las variantes cambian sus colores (sustitución exacta de los colores clave).
    const v = { id: "x", nombre: "x", capasOcultas: [], rampas: { ropa: ["#112233", "#223344", "#334455"], ojos: ["#00ff00", "#008800"] } }, rv = R.componerEstampa(pj, pj.retrato, v);
    ok(conColor(rv, "#223344") && conColor(rv, "#00ff00") && !conColor(rv, rp("ropa", 1)), `${nombre}: la variante repinta la ropa y los ojos del retrato`);
  }
  // A cualquier tamaño, mirando a la izquierda se voltea, y la melena llega más abajo que el pelo corto.
  const pj = R.crearManiqui({ id: "q", nombre: "Q", w: 128, h: 104, alto: 80, proporcion: "alta", peinado: "melena", mangas: "sin", pantalon: "largo", arma: "punos" });
  const grande = { w: 96, h: 96, capas: {} }; R.generarRetratoDeManiqui(pj, grande, "retrato"); const cg = R.calcularCaja(R.componerEstampa(pj, grande)); ok(cg.w > 70 && cg.h > 84, "retrato de 96 × 96 lleno");
  const derecha = R.componerEstampa(pj, pj.retrato); pj.mira = "izquierda"; R.generarRetratoDeManiqui(pj, pj.retrato); ok(R.mapasIguales(R.componerEstampa(pj, pj.retrato), R.espejoH(derecha)), "mirando a la izquierda, el retrato se voltea");
  const corto = R.crearManiqui({ id: "c", nombre: "C", w: 128, h: 104, alto: 80, proporcion: "alta", peinado: "corto", mangas: "sin", pantalon: "largo", arma: "punos" }), bajo = m => { const c = R.calcularCaja(m); return c.y + c.h; };
  ok(bajo(pj.retrato.capas.pelo) > bajo(corto.retrato.capas.pelo) + 8, "la melena cae por la espalda");
  ok(!R.estaVacio(corto.retrato.capas.cuerpo) && R.contarColores(corto.retrato.capas.ropa).size >= 3, "sin mangas: hombros de piel y camiseta con tres tonos");
  // Con gafas en la pieza de la cabeza, el retrato las lleva en la capa «accesorio».
  const g = R.crearManiqui({ id: "g", nombre: "G", w: 112, h: 80, alto: 48, proporcion: "chibi", peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "punos" }), cc = R.calcularCaja(g.piezas.cabeza.capas.cuerpo), acc = (g.piezas.cabeza.capas.accesorio = R.crearMapa(112, 80));
  R.rectangulo(acc, cc.x + 4, cc.y + Math.round(cc.h * 0.35), cc.x + cc.w - 2, cc.y + Math.round(cc.h * 0.35) + 2, R.hexAColor("#62c4ec"), true); R.generarRetratoDeManiqui(g, g.retrato);
  ok(g.retrato.capas.accesorio && contar(g.retrato.capas.accesorio) > 20, "las gafas de la cabeza pasan al retrato");
});

prueba("vistas de frente y de espaldas: tronco con hombros y cintura, brazos que se doblan y se balancean, cara con rasgos y contorno por partes", () => {
  for (const [proporcion, alto, w, h] of [["chibi", 48, 112, 80], ["media", 64, 128, 104], ["alta", 80, 128, 104]]) {
    const pj = R.crearManiqui({ id: "q", nombre: "Q", w, h, alto, proporcion, peinado: "corto", mangas: "sin", pantalon: "largo", arma: "punos" }); R.aplicarTodasLasPlantillas(pj, "punos"); R.generarVistasVerticales(pj);
    const rp = (id, i) => R.hexAColor(pj.paleta.rampas.find(x => x.id === id).colores[i]), ropa = new Set([0, 1, 2].map(i => rp("ropa", i))), piel = new Set([0, 1, 2].map(i => rp("piel", i)));
    const abajo = pj.animaciones.find(a => a.id === "andar_abajo"), arriba = pj.animaciones.find(a => a.id === "andar_arriba"), f = i => R.componerFotograma(pj, abajo, i), n = proporcion;
    const filas = (m, set) => { const r = []; for (let y = 0; y < m.h; y++) { let a = Infinity, b = -1; for (let x = 0; x < m.w; x++) if (set.has(m.u[y * m.w + x])) { a = Math.min(a, x); b = Math.max(b, x); } r.push(b >= 0 ? b - a + 1 : 0); } return r; };
    // Tronco: la camiseta es más ancha en los hombros que en la cintura (en media y alta, bastante más).
    const todo = new Set(); { const m = f(0); for (let i = 0; i < m.u.length; i++) if (m.u[i] >>> 24) todo.add(m.u[i]); }
    const anchos = filas(f(0), ropa).map((v, y) => [y, v]).filter(([, v]) => v > 0), silueta = filas(f(0), todo), hombros = anchos.slice(1, 4).map(x => silueta[x[0]]), cintura = anchos.slice(-6, -3).map(x => x[1]);
    ok(Math.min(...hombros) >= Math.max(...cintura) + 3, `${n}: hombros (${hombros}) más anchos que la cintura (${cintura})`);
    // Brazos: al andar cambian de forma (balanceo) y no son una línea recta (el codo sale hacia fuera).
    const izquierda = (m, set) => { const r = []; for (let y = 0; y < m.h; y++) { let a = -1; for (let x = 0; x < m.w; x++) if (set.has(m.u[y * m.w + x])) { a = x; break; } r.push(a); } return r; };
    const b0 = izquierda(f(0), piel).filter(v => v >= 0), b1 = izquierda(f(1), piel).filter(v => v >= 0), b3 = izquierda(f(3), piel).filter(v => v >= 0);
    ok(b1.join() !== b3.join() && b0.join() !== b1.join(), `${n}: los brazos se balancean al andar`);
    const brazo = izquierda(f(0), piel).map((v, y) => [y, v]).filter(([y, v]) => v >= 0 && y > R.calcularCaja(f(0)).y + R.calcularCaja(f(0)).h * 0.3 && y < R.calcularCaja(f(0)).y + R.calcularCaja(f(0)).h * 0.62).map(x => x[1]);
    ok(new Set(brazo).size >= 2, `${n}: el brazo no es recto (${brazo})`);
    // Cara: ojos con pestaña, sus dos tonos y brillo, al tamaño de los de la vista lateral; boca; de espaldas no hay cara.
    const cuenta = (m, c) => { let k = 0; for (let i = 0; i < m.u.length; i++) if (m.u[i] === c) k++; return k; };
    const m0 = f(0), lateral = pj.piezas.cabeza.capas.cara, filasOjo = m => new Set(Array.from({ length: m.h }, (_, y) => y).filter(y => { for (let x = 0; x < m.w; x++) { const c = m.u[y * m.w + x]; if (c === rp("ojos", 0) || c === rp("ojos", 1)) return true; } return false; })).size;
    ok(cuenta(m0, R.hexAColor("#ffffff")) >= 2 && cuenta(m0, rp("ojos", 1)) >= 2, `${n}: ojos con brillo`); ok(Math.abs(filasOjo(m0) - filasOjo(lateral)) <= 1, `${n}: los ojos miden lo mismo que de perfil (${filasOjo(m0)} y ${filasOjo(lateral)})`);
    ok(cuenta(m0, rp("piel", 2)) >= 2, `${n}: boca`); ok(cuenta(R.componerFotograma(pj, arriba, 0), rp("ojos", 1)) === 0, `${n}: de espaldas no hay ojos`);
    // Contorno por partes, como los grupos de la vista lateral: hay líneas de contorno dentro de la silueta (brazo contra tronco, pierna contra pierna).
    const co = R.hexAColor(pj.contorno); let dentro = 0; for (let y = 1; y < m0.h - 1; y++) for (let x = 1; x < m0.w - 1; x++) { const i = y * m0.w + x; if (m0.u[i] === co && [1, -1, m0.w, -m0.w].every(d => m0.u[i + d] >>> 24)) dentro++; }
    ok(dentro >= 6, `${n}: líneas de contorno entre las partes (${dentro})`);
    // La cabeza de frente mide como la de perfil (sin contar el cuello).
    const cl = R.calcularCaja(pj.piezas.cabeza.capas.cuerpo), pielFrente = filas(m0, piel), altoCab = pielFrente.findIndex(v => v > 0);
    ok(altoCab >= 0, `${n}: hay cabeza`); igual(R.calcularCaja(m0).y + R.calcularCaja(m0).h, R.calcularCaja(R.componerFotograma(pj, R.animacionDeRol(pj, "reposo"), 0)).y + R.calcularCaja(R.componerFotograma(pj, R.animacionDeRol(pj, "reposo"), 0)).h, `${n}: los pies, a la misma altura que de perfil`);
    void cl;
  }
});

prueba("retoque reubicado: cada píxel va con la pieza que tiene debajo y los giros grandes no dejan huecos de un píxel", () => {
  const pj = R.crearManiqui({ id: "p", nombre: "P", w: 96, h: 64, alto: 48, proporcion: "chibi", peinado: "coleta", mangas: "cortas", pantalon: "largo", arma: "espada" }), W = 96, H = 64;
  const a = R.resolverPose(pj.esqueleto, {}), { duenos, ids } = R.duenosDePose(pj, a, W, H);
  ok(ids.includes("mano_d") && duenos.some(d => d >= 0), "hay dueños por pieza");
  // Un píxel pintado sobre la mano, que en reposo tapa el muslo: el hueso más cercano es el muslo, pero va con la mano.
  const tramos = pj.esqueleto.huesos.map(h => { const hijo = pj.esqueleto.huesos.find(x => x.padre === h.id), o = a[h.id], f = hijo ? a[hijo.id] : o; return { id: h.id, x0: o.x, y0: o.y, x1: f.x, y1: f.y }; });
  const cercano = (x, y) => { let mejor = null, dist = Infinity; for (const t of tramos) { const dx = t.x1 - t.x0, dy = t.y1 - t.y0, l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((x - t.x0) * dx + (y - t.y0) * dy) / l)) : 0, px = t.x0 + dx * u - x, py = t.y0 + dy * u - y, d = px * px + py * py; if (d < dist) { dist = d; mejor = t.id; } } return mejor; };
  let px = -1, py = -1; for (let y = 0; y < H && px < 0; y++) for (let x = 0; x < W; x++) { const d = duenos[y * W + x]; if (d >= 0 && ids[d] === "mano_d" && !["mano_d", "antebrazo_d", "arma"].includes(cercano(x, y))) { px = x; py = y; break; } }
  ok(px >= 0, "hay un píxel de la mano más cerca de otro hueso");
  const m = R.crearMapa(W, H), rojo = R.rgba(255, 0, 0); R.poner(m, px, py, rojo);
  const despues = { brazo_d: { a: -50 } }, b = R.resolverPose(pj.esqueleto, despues), o = a.mano_d, n = b.mano_d, g = (n.a - o.a) * Math.PI / 180;
  const ex = Math.floor(n.x + (px + 0.5 - o.x) * Math.cos(g) - (py + 0.5 - o.y) * Math.sin(g)), ey = Math.floor(n.y + (px + 0.5 - o.x) * Math.sin(g) + (py + 0.5 - o.y) * Math.cos(g));
  const r = R.reubicarRetoque(pj, {}, despues, m); igual(R.leer(r, ex, ey), rojo, "el píxel sigue a la mano"); igual(R.leer(r, px, py), 0, "no se queda con el muslo");
  // Un parche macizo sobre el brazo, girado 40 grados: ni un hueco de un píxel, y no pierde píxeles.
  const parche = R.crearMapa(W, H), azul = R.rgba(0, 80, 255); let n0 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = duenos[y * W + x]; if (d >= 0 && (ids[d] === "antebrazo_d" || ids[d] === "brazo_d")) { R.poner(parche, x, y, azul); n0++; } }
  // Hueco: un píxel vacío rodeado por sus cuatro vecinos (el agujero típico de girar píxel a píxel).
  const huecos = mm => { let k = 0; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (R.leer(mm, x, y) >>> 24) continue; if (R.leer(mm, x - 1, y) >>> 24 && R.leer(mm, x + 1, y) >>> 24 && R.leer(mm, x, y - 1) >>> 24 && R.leer(mm, x, y + 1) >>> 24) k++; } return k; };
  // Así quedaría girando cada píxel sin rellenar: tiene huecos (la prueba tiene sentido).
  const sinRellenar = (ang) => { const o = a.brazo_d, nb = R.resolverPose(pj.esqueleto, { brazo_d: { a: ang } }), r2 = R.crearMapa(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!(R.leer(parche, x, y) >>> 24)) continue; const id = ids[duenos[y * W + x]], oo = a[id], n2 = nb[id], gg = (n2.a - oo.a) * Math.PI / 180, rx = x + 0.5 - oo.x, ry = y + 0.5 - oo.y; R.poner(r2, Math.floor(n2.x + rx * Math.cos(gg) - ry * Math.sin(gg)), Math.floor(n2.y + rx * Math.sin(gg) + ry * Math.cos(gg)), azul); } void o; return r2; };
  ok([25, 40, -35, 60].some(ang => huecos(sinRellenar(ang)) > 0), "girar píxel a píxel deja huecos");
  for (const ang of [25, 40, -35, 60]) {
    const rr = R.reubicarRetoque(pj, {}, { brazo_d: { a: ang } }, parche);
    igual(huecos(rr), 0, `girado ${ang}°: huecos de un píxel (sin rellenar habría ${huecos(sinRellenar(ang))})`); ok(contar(rr) >= n0 * 0.96, `girado ${ang}°: conserva los píxeles (${contar(rr)} de ${n0})`); ok(contar(rr) <= n0 * 1.25, `girado ${ang}°: sin engordar (${contar(rr)} de ${n0})`);
  }
  // Un hueco que ya estaba en el dibujo (una raya de un píxel) se respeta.
  const raya = R.crearMapa(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = duenos[y * W + x]; if (d >= 0 && ids[d] === "antebrazo_d" && x % 2 === 0) R.poner(raya, x, y, azul); }
  const rayada = R.reubicarRetoque(pj, {}, { brazo_d: { a: 30 } }, raya); ok(contar(rayada) < contar(raya) * 1.3, `un dibujo a rayas no se rellena (${contar(rayada)} de ${contar(raya)})`);
  igual(R.reubicarRetoque(pj, {}, {}, parche), parche, "sin cambio de pose no hay nada que mover");
});

prueba("destello: varias formas por tipo de arma, elegibles por animación, y la de siempre por defecto", () => {
  const firmas = new Set();
  for (const [tipo, formas] of Object.entries(R.FORMAS_DESTELLO)) {
    ok(formas.length >= 4, `${tipo}: al menos cuatro formas`); const vistas = new Set();
    for (const forma of formas) for (const fase of [0, 0.6]) {
      const m = R.crearMapa(40, 40); R.pintarDestello(m, tipo, 20, 20, -20, fase, 6, forma); const c = R.calcularCaja(m);
      ok(c && contar(m) >= 6, `${tipo}/${forma}/${fase}: dibuja algo`); ok(c.x >= 4 && c.y >= 4 && c.x + c.w <= 36 && c.y + c.h <= 36, `${tipo}/${forma}: cerca del punto`);
      if (fase === 0) { const firma = Array.from(m.u).join(); vistas.add(firma); firmas.add(firma); }
    }
    igual(vistas.size, formas.length, `${tipo}: cada forma es distinta`);
    const defecto = R.crearMapa(40, 40), sin = R.crearMapa(40, 40), rara = R.crearMapa(40, 40); R.pintarDestello(defecto, tipo, 20, 20, 0, 0, 6, formas[0]); R.pintarDestello(sin, tipo, 20, 20, 0, 0, 6); R.pintarDestello(rara, tipo, 20, 20, 0, 0, 6, "no_existe");
    ok(R.mapasIguales(defecto, sin) && R.mapasIguales(defecto, rara), `${tipo}: sin forma (o con una desconocida) sale la de siempre`);
  }
  ok(firmas.size >= 12, `formas variadas en total (${firmas.size})`);
  // En el Taller: la forma elegida cambia el fotograma del golpe y se guarda con el proyecto.
  const pj = maniqui("rifle"); R.aplicarTodasLasPlantillas(pj, "rifle"); const a = pj.animaciones.find(x => x.id === "ataque"), golpe = Math.round(R.MOMENTO_DEL_GOLPE * (a.fotogramas.length - 1)); a.efectos = true;
  const f0 = R.componerFotograma(pj, a, golpe); a.formaDestello = "anillo"; const f1 = R.componerFotograma(pj, a, golpe); ok(!R.mapasIguales(f0, f1), "otra forma, otro destello");
  const p = R.crearProyecto("d"); p.personajes.push(pj); const leido = R.leerProyecto(R.escribirProyecto(p)); igual(leido.personajes[0].animaciones.find(x => x.id === "ataque").formaDestello, "anillo", "la forma se guarda");
  const fuente = fs.readFileSync(path.join(RAIZ, "src", "27_pantalla.ts"), "utf8"); ok(/Onda/.test(fuente) && /Chispas/.test(fuente) && /Estela/.test(fuente) && /azarFijo/.test(fuente), "el combate dibuja onda, chispas y estela con partículas fijas");
  igual(R.azarFijo(3), R.azarFijo(3)); ok(R.azarFijo(1) !== R.azarFijo(2) && R.azarFijo(5) >= 0 && R.azarFijo(5) < 1);
});

prueba("combate: páginas de evento de tropa por turno, por vida de un enemigo y al final del turno, con el intérprete de siempre", () => {
  const w = juegoDePrueba(), { C, p } = w;
  const oso = Object.assign(R.crearFicha(p, "enemigos", "Oso"), { atributos: { pv: 100, pm: 0, atq: 2, def: 1, mag: 0, vel: 1 }, exp: 5, oro: 3 }), lobo = p.datos.enemigos.find(e => e.nombre === "Lobo");
  const rabia = Object.assign(R.crearFicha(p, "estados", "Rabia"), { duracion: 9 });
  const tropa = Object.assign(R.crearFicha(p, "grupos", "Emboscada"), { miembros: [{ enemigo: oso.id, x: 90, y: 140 }], paginas: [
    { turno: true, turnoA: 0, alcance: "combate", comandos: [C("texto", { texto: "¡Emboscada!" }), C("interruptor", { id: 5, valor: true }), C("teletransporte", { mapa: w.m2.id, x: 1, y: 1 })] },
    { turno: false, enemigo: 1, vidaEnemigo: 60, alcance: "combate", comandos: [C("invocar", { enemigo: lobo.id }), C("estado", { objetivo: "actor", actor: 0, accion: "poner", id: rabia.id }), C("variable", { id: 2, op: "=", operando: { tipo: "numero", valor: 7 } })] },
    { turno: true, turnoA: 1, turnoB: 1, alcance: "turno", comandos: [C("variable", { id: 3, op: "+", operando: { tipo: "numero", valor: 1 } })] },
    { turno: true, turnoA: 2, alFinal: true, alcance: "combate", comandos: [C("texto", { texto: "Se acaba." }), C("fin_combate", { resultado: "ganar" }), C("variable", { id: 4, op: "=", operando: { tipo: "numero", valor: 9 } })] },
    { alcance: "momento", comandos: [C("variable", { id: 6, op: "=", operando: { tipo: "numero", valor: 1 } })] }
  ] });
  R.normalizarEventos(p); igual(tropa.paginas.length, 5); igual(tropa.paginas[4].turno, false, "sin condiciones");
  const j = new R.Juego(p); j.ejecutar(R.normalizarPagina({ comandos: [C("combate", { grupo: tropa.id, huir: true, ganar: [C("variable", { id: 1, op: "=", operando: { tipo: "numero", valor: 1 } })], perder: [], escapar: [] })] }).comandos);
  j.avanzar(4); const c = j.ui.combate; ok(c, "empieza el combate"); igual(c.turno, 0);
  // Turno 0: al empezar, el mensaje de la página sale encima del combate y el combate no atiende teclas hasta cerrarlo.
  ok(j.eventoDeCombate && j.ui.mensaje && j.ui.mensaje.texto === "¡Emboscada!", "la página del turno 0 muestra su mensaje");
  const fase = c.fase; tecla(j, "abajo", 2); igual(c.indice, 0, "el combate no atiende teclas con el mensaje abierto"); igual(c.fase, fase);
  tecla(j, "ok", 2); tecla(j, "ok", 4); igual(j.ui.mensaje, null); igual(j.interruptor(5), true, "sigue con sus comandos"); igual(j.eventoDeCombate, null); igual(j.mapa.id, w.m.id, "en combate no se teletransporta");
  // Ana ataca: el oso baja del 60 % y salta la página 2 (invocar, estado y variable) tras la acción.
  let vueltas = 0; while (j.ui.combate && j.variable(2) !== 7 && vueltas++ < 300) { const k = j.ui.combate; if (j.ui.mensaje) tecla(j, "ok", 2); else if (k.fase === "orden" || k.fase === "objetivo") tecla(j, "ok", 1); else j.avanzar(3); }
  igual(j.variable(2), 7, "la página por vida del enemigo se ejecuta"); igual(c.enemigos.length, 2, "invoca un enemigo"); igual(c.enemigos[1].nombre, "Lobo"); ok(c.aliados[0].estados.some(e => e.id === rabia.id), "cambia el estado del actor");
  ok(c.enemigos[1].x !== c.enemigos[0].x || c.enemigos[1].y !== c.enemigos[0].y, "en otro sitio de la formación");
  // Al final del turno 2: mensaje y fin del combate con victoria; lo que va detrás de «terminar» no se ejecuta; el evento sigue por «ganar».
  vueltas = 0; while (j.ui.combate && vueltas++ < 600) { const k = j.ui.combate; if (j.ui.mensaje) { if (k.turno >= 2) ok(j.ui.mensaje.texto === "Se acaba.", "mensaje del final del turno 2"); tecla(j, "ok", 2); } else if (k.fase === "fin") tecla(j, "ok", 2); else if (k.fase === "orden" || k.fase === "objetivo") tecla(j, "ok", 1); else j.avanzar(3); }
  ok(!j.ui.combate, "el combate termina"); igual(j.variable(1), 1, "la página termina el combate con victoria"); igual(j.variable(4), 0, "tras terminar el combate, la página se corta");
  igual(j.variable(3), 2, "la página de alcance «turno» se ejecuta una vez en cada turno (1 y 2)"); igual(j.variable(6), 0, "una página sin condiciones nunca se ejecuta");
  // Fuera del combate: «invocar» y «terminar» se saltan; «cambiar estado» y «cambiar vida» valen para el grupo.
  const k = correrLista(w, [C("invocar", { enemigo: lobo.id }), C("fin_combate", {}), C("estado", { objetivo: "actor", actor: 0, accion: "poner", id: rabia.id }), C("vida", { objetivo: "actor", actor: 0, cantidad: -9999 }), C("variable", { id: 8, op: "=", operando: { tipo: "numero", valor: 3 } })], 20);
  igual(k.variable(8), 3); ok(k.grupo[0].estados.some(e => e.id === rabia.id)); igual(k.grupo[0].pv, 1, "sin «puede caer», nadie baja de 1");
  // Avisos al borrar: el enemigo invocado y el estado se citan desde la página del grupo.
  ok(R.usosDeFicha(p, "enemigos", lobo.id).some(t => t.includes("Emboscada") && t.includes("página 2")), "el enemigo invocado se cita");
  ok(R.describirPaginaDeTropa(p, tropa, tropa.paginas[1]).includes("Oso ≤ 60 %"), R.describirPaginaDeTropa(p, tropa, tropa.paginas[1]));
  igual(R.leerProyecto(R.escribirProyecto(p)).datos.grupos.find(g => g.id === tropa.id).paginas[3].alFinal, true, "las páginas se guardan");
});

prueba("RPG Maker: páginas de evento de tropa con condiciones, alcance, comandos de combate e invocaciones como miembros ocultos", () => {
  const w = juegoDePrueba(), { C, p } = w, lobo = p.datos.enemigos.find(e => e.nombre === "Lobo"), jefe = p.datos.enemigos.find(e => e.nombre === "Jefe"), rabia = Object.assign(R.crearFicha(p, "estados", "Rabia"), { duracion: 3 });
  const tropa = Object.assign(R.crearFicha(p, "grupos", "Asedio"), { miembros: [{ enemigo: 999, x: 10, y: 10 }, { enemigo: lobo.id, x: 90, y: 140 }, { enemigo: lobo.id, x: 150, y: 170 }], paginas: [
    { turno: true, turnoA: 2, turnoB: 3, alcance: "turno", comandos: [C("texto", { texto: "¡Refuerzos!" }), C("invocar", { enemigo: jefe.id }), C("invocar", { enemigo: jefe.id })] },
    { enemigo: 3, vidaEnemigo: 25, actor: w.ana.id, vidaActor: 40, interruptor: 4, alFinal: true, alcance: "momento", comandos: [C("estado", { objetivo: "enemigo", enemigo: 2, accion: "poner", id: rabia.id }), C("estado", { objetivo: "actor", actor: 0, accion: "quitar", id: rabia.id }), C("vida", { objetivo: "enemigo", enemigo: 0, cantidad: -30, morir: true }), C("fin_combate", { resultado: "huir" }), C("teletransporte", { mapa: w.m2.id })] },
    { enemigo: 1, turno: true, turnoA: 0, comandos: [C("fin_combate", { resultado: "ganar" }), C("fin_combate", { resultado: "perder" })] }
  ] });
  R.normalizarEventos(p);
  const r = R.exportarJuegoRpgMaker(p), por = new Map(r.archivos.map(a => [a.ruta, a])), T = JSON.parse(R.bytesATexto(por.get("data/Troops.json").bytes))[tropa.id];
  igual(T.members.length, 3, "dos lobos y el jefe invocado (una sola vez)"); igual(T.members[2].hidden, true); igual(T.members[2].enemyId, jefe.id); ok(T.members.slice(0, 2).every(m => m.hidden === false && m.enemyId === lobo.id));
  igual(T.pages.length, 3); const [a, b, c] = T.pages;
  igual(JSON.stringify([a.conditions.turnValid, a.conditions.turnA, a.conditions.turnB, a.conditions.enemyValid, a.conditions.actorValid, a.conditions.switchValid, a.span]), "[true,2,3,false,false,false,1]");
  ok(a.list.some(x => x.code === 101) && a.list.some(x => x.code === 401 && x.parameters[0] === "¡Refuerzos!"), "mensaje"); igual(a.list.filter(x => x.code === 335).map(x => x.parameters[0]).join(), "2,2", "aparece el miembro oculto");
  // La vida del enemigo 3 del grupo es la del segundo lobo (el primero de la lista no existe y no se exporta).
  igual(JSON.stringify([b.conditions.enemyValid, b.conditions.enemyIndex, b.conditions.enemyHp, b.conditions.actorValid, b.conditions.actorId, b.conditions.actorHp, b.conditions.switchValid, b.conditions.switchId, b.conditions.turnEnding, b.conditions.turnValid, b.span]), `[true,1,25,true,${w.ana.id},40,true,4,true,false,2]`);
  const cod = code => b.list.filter(x => x.code === code).map(x => JSON.stringify(x.parameters));
  igual(cod(333).join(), `[0,0,${rabia.id + 2}]`, "estado del enemigo 2 (el primer lobo)"); igual(cod(313).join(), `[0,0,1,${rabia.id + 2}]`, "quitar el estado a todo el grupo"); igual(cod(331).join(), "[-1,1,0,30,true]", "vida de todos los enemigos"); igual(cod(340).length, 1, "huir es abortar el combate");
  ok(b.list.some(x => x.code === 108 && /no se usa en combate/.test(x.parameters[0])) && !b.list.some(x => x.code === 201), "el teletransporte no va en una página de tropa");
  igual(c.conditions.enemyValid, false, "el enemigo que no se exporta no es condición"); ok(r.avisos.some(t => t.includes("«Asedio»") && t.includes("no se exporta")));
  ok(c.list.some(x => x.code === 331 && x.parameters[0] === -1 && x.parameters[4] === true), "ganar: los enemigos sin vida"); ok(c.list.some(x => x.code === 311 && x.parameters[1] === 0 && x.parameters[4] === 999999), "perder: el grupo sin vida");
  // Un grupo sin páginas sigue llevando la página vacía de siempre; fuera de una tropa, invocar y terminar quedan como comentario.
  const manada = JSON.parse(R.bytesATexto(por.get("data/Troops.json").bytes))[w.manada.id]; igual(manada.pages.length, 1); igual(manada.pages[0].list.length, 1);
  w.evento(4, 4, { comandos: [C("invocar", { enemigo: lobo.id }), C("fin_combate", {}), C("estado", { objetivo: "actor", actor: w.ana.id, accion: "poner", id: rabia.id })] });
  const mapa = JSON.parse(R.bytesATexto(R.exportarJuegoRpgMaker(p).archivos.find(x => x.ruta === "data/Map001.json").bytes)), lista = Object.values(mapa.events).filter(Boolean).flatMap(e => e.pages[0].list);
  igual(lista.filter(x => x.code === 108).length, 2); ok(lista.some(x => x.code === 313 && x.parameters[1] === w.ana.id));
});

prueba("personajes importados sin esqueleto: el retoque va aparte y se conserva al volver a importar, al cambiar de paleta y al exportar por capas", () => {
  const hoja = (color, n = 4) => { const im = R.crearMapa(16 * n, 16); for (let i = 0; i < n; i++) R.rectangulo(im, i * 16 + 4, 4, i * 16 + 10, 14, R.hexAColor(color), true); return im; };
  const im = hoja("#3366cc"), h = R.cortarRejilla(im.w, im.h, 16, 16, 0, 0, im, 100), pj = R.importarPersonaje(im, h, "imp", "Imp"), a = pj.animaciones[0];
  ok(pj.retoqueAparte === true && R.retocaAparte(pj, a), "un personaje importado se retoca aparte");
  pj.paleta.rampas.push({ id: "marca", nombre: "Marca", colores: ["#ff0000"] }); pj.variantes.push({ id: "verde", nombre: "Verde", rampas: { marca: ["#00ff00"] }, capasOcultas: [] });
  const f1 = a.fotogramas[1]; f1.retoque = R.crearMapa(16, 16); R.poner(f1.retoque, 1, 1, R.hexAColor("#ff0000")); f1.borrado = R.crearMapa(16, 16); R.poner(f1.borrado, 5, 5, R.rgba(0, 0, 0));
  const c = R.componerFotograma(pj, a, 1); igual(R.leer(c, 1, 1), R.hexAColor("#ff0000"), "el retoque va encima"); igual(R.leer(c, 5, 5), 0, "lo borrado oculta lo importado"); igual(R.leer(c, 6, 6), R.hexAColor("#3366cc"));
  igual(R.leer(R.componerFotograma(pj, a, 1, { variante: pj.variantes[1] }), 1, 1), R.hexAColor("#00ff00"), "al cambiar de paleta, el retoque se tiñe con la variante");
  igual(R.leer(R.componerFotograma(pj, a, 1, { sinRetoque: true }), 1, 1), 0, "sin retoque, lo importado tal cual");
  // Volver a importar la hoja (cambiada fuera): los fotogramas cambian y el retoque sigue; con menos fotogramas, el retocado se conserva.
  const im2 = hoja("#cc6633", 2), h2 = R.cortarRejilla(im2.w, im2.h, 16, 16, 0, 0, im2, 80); h2.etiquetas[0].nombre = a.nombre;
  const r = R.reemplazarHoja(pj, im2, h2, "base"); igual(`${r.sustituidas},${r.nuevas}`, "1,0");
  const c2 = R.componerFotograma(pj, a, 1); igual(R.leer(c2, 6, 6), R.hexAColor("#cc6633"), "los fotogramas son los nuevos"); igual(R.leer(c2, 1, 1), R.hexAColor("#ff0000"), "y el retoque sigue encima"); igual(R.leer(c2, 5, 5), 0, "y lo borrado también");
  igual(a.fotogramas.length, 2, "los fotogramas de más sin retoque se quitan"); igual(a.fotogramas[0].ms, 80);
  const otra = R.cortarRejilla(im2.w, im2.h, 16, 16, 0, 0, im2, 80); otra.etiquetas[0].nombre = "Salto"; igual(R.reemplazarHoja(pj, im2, otra, "base").nuevas, 1, "una animación nueva se añade");
  // Cambiar de arma no toca nada: el retoque sigue en su sitio.
  pj.arma = "rifle"; igual(R.leer(R.componerFotograma(pj, a, 1), 1, 1), R.hexAColor("#ff0000"));
  // Pasar el retoque a la capa: queda igual a la vista y ya no hay retoque.
  const antes = R.componerFotograma(pj, a, 1); igual(R.fijarRetoque(pj, a, "base"), 1); ok(!a.fotogramas[1].retoque && !a.fotogramas[1].borrado); ok(R.mapasIguales(R.componerFotograma(pj, a, 1), antes), "fundido, se ve igual");
  // Por capas: el retoque sale en una capa «retoque» del manifiesto y vuelve a entrar como una capa más.
  const tira = n => { const t = R.crearMapa(16 * 3, 16); for (let i = 0; i < 3; i++) R.rectangulo(t, i * 16 + 3, 3 + n, i * 16 + 12, 12, R.hexAColor(n ? "#aa3355" : "#335577"), true); return t; };
  const man = { id: "muneco", plantilla: { fotograma: { w: 16, h: 16 }, fotogramas: 3, ancla: { x: 8, y: 15 } }, orden_capas: ["cuerpo", "ropa"], frameTags: [{ name: "andar", from: 0, to: 2 }], cuerpo: [{ id: "base", archivos: { capas: { cuerpo: "c.png" } } }], ropa: [{ id: "camisa", archivos: { capas: { ropa: "r.png" } } }] };
  const imgs = { "c.png": tira(0), "r.png": tira(2) }, pc = R.importarPorCapas(man, ruta => imgs[ruta]).personajes[0]; ok(pc.retoqueAparte, "por capas también se retoca aparte");
  const fr = pc.animaciones[0].fotogramas[2]; fr.retoque = R.crearMapa(16, 16); R.poner(fr.retoque, 0, 0, R.hexAColor("#ffffff"));
  const ex = R.exportarPorCapas([pc]), manOut = JSON.parse(R.bytesATexto(ex.archivos.find(x => x.ruta.endsWith("_capas.json")).bytes)), ret = ex.archivos.find(x => x.ruta.endsWith("retoque.png"));
  ok(ret && manOut.orden_capas.includes("retoque") && Array.isArray(manOut.retoque), "capa «retoque» en el manifiesto"); igual(R.leer(R.decodificarPng(ret.bytes), 32, 0), R.hexAColor("#ffffff"), "en su fotograma");
  const imgs2 = Object.fromEntries(ex.archivos.filter(x => x.ruta.endsWith(".png")).map(x => [x.ruta, R.decodificarPng(x.bytes)])), vuelta = R.importarPorCapas(manOut, ruta => imgs2[ruta]).personajes[0];
  igual(R.leer(R.componerFotograma(vuelta, vuelta.animaciones[0], 2), 0, 0), R.hexAColor("#ffffff"), "y vuelve a entrar");
});

prueba("mapas: varita y lazo seleccionan casillas con forma para moverlas, copiarlas y borrarlas", () => {
  const p = R.crearProyecto("v"), h = R.crearHojaDeMuestra(p), m = R.crearMapaJuego(p, "M", 10, 8); p.mapas.push(m); const c = m.capas[0], T = n => R.codigoDe(m, h.id, n);
  // Una «L» de la tesela 3 sobre un fondo de la tesela 1, y otra mancha de la 3 suelta.
  R.rectDeCeldas(m, c, 0, 0, 9, 7, { w: 1, h: 1, celdas: [T(1)] }); for (const [x, y] of [[2, 2], [2, 3], [2, 4], [3, 4], [4, 4], [8, 1]]) R.ponerCelda(m, c, x, y, T(3));
  const k = R.mascaraVaritaCeldas(m, c, 2, 2, true), n = mk => mk.m.reduce((s, v) => s + v, 0);
  igual(n(k), 5, "la varita elige la L contigua"); igual(JSON.stringify(k.caja), JSON.stringify({ x: 2, y: 2, w: 3, h: 3 })); igual(n(R.mascaraVaritaCeldas(m, c, 2, 2, false)), 6, "sin «contigua», todas las iguales");
  igual(n(R.mascaraVaritaCeldas(m, c, 0, 0, true)), 80 - 6, "el fondo también se puede elegir");
  // Lazo: un triángulo; entra cada casilla con el centro dentro.
  const l = R.mascaraLazoCeldas(10, 8, [[0, 0], [6, 0], [0, 6]]); ok(l.m[0] && l.m[5 * 10 + 0] && !l.m[5 * 10 + 5] && l.m[2 * 10 + 2], "casillas dentro del triángulo"); igual(n(l), 21);
  // Juntar: Mayús suma y Alt resta.
  igual(n(R.combinarMascarasCeldas(k, R.mascaraRectCeldas(10, 8, { x: 0, y: 0, w: 1, h: 1 }), "sumar")), 6); igual(n(R.combinarMascarasCeldas(k, R.mascaraRectCeldas(10, 8, { x: 2, y: 2, w: 1, h: 2 }), "restar")), 3);
  // Copiar: el sello lleva huecos (-1) donde no hay selección, y pintar con él no toca esas casillas.
  const b = R.copiarCeldasConMascara(m, c, k); igual(b.w * b.h, 9); igual(b.celdas.filter(v => v === -1).length, 4); igual(b.celdas.filter(v => v === T(3)).length, 5);
  const m2 = R.crearMapaJuego(p, "M2", 10, 8), c2 = m2.capas[0]; m2.hojas = m.hojas.slice(); R.rectDeCeldas(m2, c2, 0, 0, 9, 7, { w: 1, h: 1, celdas: [T(2)] }); R.pintarBrocha(m2, c2, 5, 3, b);
  igual(R.celdaDe(m2, c2, 5, 3), T(3)); igual(R.celdaDe(m2, c2, 6, 3), T(2), "el hueco del sello no se pinta"); R.rellenarCeldas(m2, c2, 0, 0, b); ok(c2.celdas.every(v => v >= 0), "ni el relleno");
  // Mover: la L baja dos casillas y deja vacío donde estaba; la selección se mueve con ella.
  const movida = R.moverCeldasConMascara(m, c, k, 1, 2); igual(R.celdaDe(m, c, 2, 2), 0, "deja vacío"); igual(R.celdaDe(m, c, 3, 4), T(3)); igual(R.celdaDe(m, c, 5, 6), T(3)); igual(R.celdaDe(m, c, 3, 5), T(3), "lo movido queda encima del fondo"); igual(R.celdaDe(m, c, 4, 4), 0, "y donde estaba y no llega nada, vacío");
  igual(JSON.stringify(movida.caja), JSON.stringify({ x: 3, y: 4, w: 3, h: 3 })); igual(n(movida), 5);
  // Borrar lo seleccionado.
  igual(R.borrarCeldasConMascara(m, c, movida), 5); igual(R.celdaDe(m, c, 5, 6), 0); igual(R.celdaDe(m, c, 8, 1), T(3), "lo no seleccionado se queda");
  const fuente = fs.readFileSync(path.join(RAIZ, "src", "30_ui_mapas.ts"), "utf8"); ok(/id: "varita", nombre: "Varita", tecla: "W"/.test(fuente) && /id: "lazo", nombre: "Lazo", tecla: "Q"/.test(fuente), "herramientas W y Q en Mapas");
});

console.log(`\n${hechas} pruebas correctas, ${fallos} con fallos.`);
process.exit(fallos ? 1 : 0);
