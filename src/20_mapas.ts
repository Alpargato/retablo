// Mapas: hojas de teselas, capas, autoteselas, colisión, regiones, eventos y lectura de «tesela-map».
// Un mapa de RETABLO es un «tesela-map» ampliado: conserva `formato`, `lienzo`, `piezas`, `capas` y `props`,
// y añade la rejilla de teselas, la colisión, las regiones y los eventos.
namespace Retablo {
  /** Tipos de autotesela: «suelo» (bloque de 2 × 3), «pared» (2 × 2, solo mira a los lados y arriba/abajo) y «cascada» (2 × 1, solo a los lados). */
  export type TipoDeAuto = "suelo" | "pared" | "cascada";
  export const TIPOS_DE_AUTO: { id: TipoDeAuto; nombre: string; w: number; h: number }[] = [{ id: "suelo", nombre: "Suelo (2 × 3)", w: 2, h: 3 }, { id: "pared", nombre: "Pared (2 × 2)", w: 2, h: 2 }, { id: "cascada", nombre: "Cascada (2 × 1)", w: 2, h: 1 }];
  /** Una autotesela puede estar animada: sus `cuadros` van uno tras otro hacia la derecha (hacia abajo en las cascadas). */
  export interface Autotesela extends Obj { id: string; nombre: string; x: number; y: number; tipo?: TipoDeAuto; cuadros?: number; ms?: number }
  /** Tesela animada: la tesela `t` y las `cuadros - 1` que la siguen en su fila se van turnando cada `ms`. */
  export interface TeselaAnimada extends Obj { t: number; cuadros: number; ms: number }
  export interface CeldaDescifrada { hoja: string; t: number; auto: boolean; volteo: number }
  /** Bits de volteo de una celda: espejo horizontal, espejo vertical y giro de 90° a la derecha (el giro se aplica antes). */
  export const VOLTEO_H = 1, VOLTEO_V = 2, GIRO_90 = 4;
  export interface Hoja extends Obj { id: string; nombre: string; imagen: Mapa; tesela: { w: number; h: number }; margen: number; separacion: number; autoteselas: Autotesela[] }
  export interface CapaMapa extends Obj { id: string; nombre: string; tipo: "teselas" | "objetos"; visible: boolean; parallax: number; celdas?: number[]; elementos?: Obj[] }
  export interface EventoMapa extends Obj { id: number; nombre: string; x: number; y: number; paginas: Obj[] }
  export interface MapaJuego extends Obj {
    id: string; nombre: string; padre: string | null;
    formato: string; version: number; perfil: string;
    tesela: { w: number; h: number }; ancho: number; alto: number; lienzo: { w: number; h: number };
    hojas: string[]; piezas: Record<string, Obj>; capas: CapaMapa[]; props: Obj[];
    colision: number[]; regiones: number[]; eventos: EventoMapa[];
  }
  /** Sello de pintura: un bloque de códigos de celda. */
  export interface Brocha { w: number; h: number; celdas: number[] }
  const BIT_AUTO = 0x8000;

  // ---- Hojas ----
  export const hojasDe = (p: Proyecto): Record<string, Hoja> => p.hojas as Record<string, Hoja>;
  export const columnasDeHoja = (h: Hoja): number => Math.max(1, Math.floor((h.imagen.w - h.margen * 2 + h.separacion) / (h.tesela.w + h.separacion)));
  export const filasDeHoja = (h: Hoja): number => Math.max(1, Math.floor((h.imagen.h - h.margen * 2 + h.separacion) / (h.tesela.h + h.separacion)));
  export const rectDeTesela = (h: Hoja, t: number): Caja => { const cols = columnasDeHoja(h); return { x: h.margen + (t % cols) * (h.tesela.w + h.separacion), y: h.margen + Math.floor(t / cols) * (h.tesela.h + h.separacion), w: h.tesela.w, h: h.tesela.h }; };
  export const crearHoja = (p: Proyecto, nombre: string, imagen: Mapa, tw = 16, th = tw, margen = 0, separacion = 0): Hoja => {
    const id = idLibre(aId(nombre, "hoja"), Object.keys(p.hojas));
    const h: Hoja = { id, nombre, imagen, tesela: { w: Math.max(1, Math.round(tw)), h: Math.max(1, Math.round(th)) }, margen: Math.max(0, Math.round(margen)), separacion: Math.max(0, Math.round(separacion)), autoteselas: [] };
    p.hojas[id] = h;
    return h;
  };
  /** Deja solo las hojas bien formadas (con imagen) y completa sus campos. */
  export const normalizarHojas = (p: Proyecto): void => {
    for (const [id, v] of Object.entries(p.hojas)) {
      const h = comoObj(v) as Hoja;
      if (!(h.imagen instanceof Mapa)) { continue; }
      h.id = id; h.nombre = cad(h.nombre, id);
      const t = comoObj(h.tesela); h.tesela = { w: Math.max(1, Math.round(num(t.w, 16))), h: Math.max(1, Math.round(num(t.h, 16))) };
      h.margen = Math.max(0, Math.round(num(h.margen))); h.separacion = Math.max(0, Math.round(num(h.separacion)));
      h.autoteselas = (Array.isArray(h.autoteselas) ? h.autoteselas : []).filter(esObj).map((a, i) => { a.id = cad(a.id, `auto_${i + 1}`); a.nombre = cad(a.nombre, a.id); a.x = Math.max(0, Math.round(num(a.x))); a.y = Math.max(0, Math.round(num(a.y))); if (a.tipo !== "pared" && a.tipo !== "cascada") delete a.tipo; if (num(a.cuadros) > 1) { a.cuadros = limitar(Math.round(num(a.cuadros)), 2, 16); a.ms = limitar(Math.round(num(a.ms, 250)), 30, 10000); } else { delete a.cuadros; delete a.ms; } return a; });
      if (h.animadas !== undefined) { h.animadas = (Array.isArray(h.animadas) ? h.animadas : []).filter(esObj).map(a => ({ ...a, t: Math.max(0, Math.round(num(a.t))), cuadros: limitar(Math.round(num(a.cuadros, 2)), 2, 16), ms: limitar(Math.round(num(a.ms, 250)), 30, 10000) })); if (!(h.animadas as unknown[]).length) delete h.animadas; }
    }
  };
  export const esHoja = (v: unknown): v is Hoja => esObj(v) && v.imagen instanceof Mapa && esObj(v.tesela);
  export const animadasDeHoja = (h: Hoja): TeselaAnimada[] => Array.isArray(h.animadas) ? h.animadas as TeselaAnimada[] : [];
  /** Tesela que toca dibujar en el instante `ms` (la misma si no está animada). */
  export const teselaAnimada = (h: Hoja, t: number, ms: number): number => {
    const as = h.animadas as TeselaAnimada[] | undefined; if (!as) return t;
    for (const a of as) if (a.t === t) return t + Math.floor(ms / a.ms) % a.cuadros;
    return t;
  };
  export const tipoDeAuto = (a: Autotesela | undefined): TipoDeAuto => a?.tipo === "pared" || a?.tipo === "cascada" ? a.tipo : "suelo";
  export const medidaDeAuto = (a: Autotesela | undefined): { w: number; h: number } => { const t = tipoDeAuto(a); return t === "suelo" ? { w: 2, h: 3 } : t === "pared" ? { w: 2, h: 2 } : { w: 2, h: 1 }; };
  /** Esquina en píxeles del bloque de una autotesela en el instante `ms` (los cuadros de la animación van seguidos). */
  export const origenDeAuto = (h: Hoja, a: Autotesela, ms = 0): { x: number; y: number } => {
    const n = num(a.cuadros) > 1 ? Math.floor(ms / num(a.ms, 250)) % num(a.cuadros) : 0, cascada = a.tipo === "cascada";
    return { x: h.margen + (a.x + (cascada ? 0 : n * 2)) * (h.tesela.w + h.separacion), y: h.margen + (a.y + (cascada ? n : 0)) * (h.tesela.h + h.separacion) };
  };

  // ---- Mapas ----
  export const mapasDe = (p: Proyecto): MapaJuego[] => p.mapas as MapaJuego[];
  export const crearCapaMapa = (m: MapaJuego, nombre: string, tipo: "teselas" | "objetos" = "teselas"): CapaMapa => {
    const c: CapaMapa = { id: idLibre(aId(nombre, "capa"), m.capas.map(x => x.id)), nombre, tipo, visible: true, parallax: 1 };
    if (tipo === "teselas") c.celdas = new Array(m.ancho * m.alto).fill(0); else c.elementos = [];
    return c;
  };
  export const crearMapaJuego = (p: Proyecto, nombre: string, ancho: number, alto: number, tw = 16, th = tw, padre: string | null = null): MapaJuego => {
    ancho = limitar(Math.round(ancho), 1, 500); alto = limitar(Math.round(alto), 1, 500);
    const m: MapaJuego = {
      id: idLibre(aId(nombre, "mapa"), mapasDe(p).map(x => x.id)), nombre, padre,
      formato: "tesela-map", version: 1, perfil: "retablo",
      tesela: { w: tw, h: th }, ancho, alto, lienzo: { w: ancho * tw, h: alto * th },
      hojas: [], piezas: {}, capas: [], props: [],
      colision: new Array(ancho * alto).fill(0), regiones: new Array(ancho * alto).fill(0), eventos: []
    };
    for (const n of ["Suelo", "Medio", "Encima"]) m.capas.push(crearCapaMapa(m, n));
    return m;
  };
  const numeros = (v: unknown, n: number): number[] => { const a = Array.isArray(v) ? v : []; return Array.from({ length: n }, (_x, i) => { const c = a[i]; return typeof c === "number" && Number.isFinite(c) ? Math.round(c) : 0; }); };
  /** Completa un mapa leído de un proyecto. Devuelve null si no tiene forma de mapa. */
  export const normalizarMapa = (v: unknown, i: number, usados: string[]): MapaJuego | null => {
    if (!esObj(v)) return null;
    const m = v as MapaJuego;
    m.id = idLibre(aId(cad(m.id, cad(m.nombre, `mapa_${i + 1}`)), `mapa_${i + 1}`), usados); m.nombre = cad(m.nombre, m.id);
    m.padre = typeof m.padre === "string" && m.padre ? m.padre : null;
    m.formato = "tesela-map"; m.version = num(m.version, 1); m.perfil = cad(m.perfil, "retablo");
    const t = comoObj(m.tesela); m.tesela = { w: Math.max(1, Math.round(num(t.w, 16))), h: Math.max(1, Math.round(num(t.h, 16))) };
    const lz = comoObj(m.lienzo);
    m.ancho = limitar(Math.round(num(m.ancho, Math.ceil(num(lz.w, 320) / m.tesela.w))), 1, 500); m.alto = limitar(Math.round(num(m.alto, Math.ceil(num(lz.h, 240) / m.tesela.h))), 1, 500);
    m.lienzo = { ...lz, w: m.ancho * m.tesela.w, h: m.alto * m.tesela.h };
    m.hojas = (Array.isArray(m.hojas) ? m.hojas : []).filter(x => typeof x === "string");
    m.piezas = comoObj(m.piezas) as Record<string, Obj>; m.props = Array.isArray(m.props) ? m.props : [];
    const n = m.ancho * m.alto, ids: string[] = [];
    m.capas = (Array.isArray(m.capas) ? m.capas : []).filter(esObj).map((c, k) => {
      c.id = idLibre(cad(c.id, `capa_${k + 1}`), ids); ids.push(c.id); c.nombre = cad(c.nombre, c.id);
      c.tipo = c.tipo === "teselas" || (c.tipo !== "objetos" && Array.isArray(c.celdas)) ? "teselas" : "objetos";
      c.visible = bool(c.visible, true); c.parallax = num(c.parallax, 1);
      if (c.tipo === "teselas") { c.celdas = numeros(c.celdas, n); delete c.elementos; } else { c.elementos = (Array.isArray(c.elementos) ? c.elementos : []).filter(esObj); delete c.celdas; }
      return c;
    });
    if (!m.capas.length) m.capas.push(crearCapaMapa(m, "Suelo"));
    m.colision = numeros(m.colision, n).map(x => x ? 1 : 0); m.regiones = numeros(m.regiones, n).map(x => limitar(x, 0, 255));
    m.eventos = (Array.isArray(m.eventos) ? m.eventos : []).filter(esObj).map((e, k) => { e.id = Math.round(num(e.id, k + 1)); e.nombre = cad(e.nombre, `EV${String(e.id).padStart(3, "0")}`); e.x = limitar(Math.round(num(e.x)), 0, m.ancho - 1); e.y = limitar(Math.round(num(e.y)), 0, m.alto - 1); e.paginas = Array.isArray(e.paginas) ? e.paginas : []; return e; });
    return m;
  };
  export const normalizarMapas = (p: Proyecto): void => {
    normalizarHojas(p);
    const usados: string[] = [];
    p.mapas = (p.mapas as unknown[]).map((v, i) => { const m = normalizarMapa(v, i, usados); if (m) usados.push(m.id); return m; }).filter(m => m !== null) as MapaJuego[];
    for (const m of mapasDe(p)) if (m.padre && (m.padre === m.id || !usados.includes(m.padre))) m.padre = null;
  };

  // ---- Árbol de mapas ----
  /** Mapas en orden de árbol, con su nivel de sangría. */
  export const arbolDeMapas = (p: Proyecto): { mapa: MapaJuego; nivel: number }[] => {
    const r: { mapa: MapaJuego; nivel: number }[] = [], vistos = new Set<string>();
    const bajar = (padre: string | null, nivel: number): void => { for (const m of mapasDe(p)) if (m.padre === padre && !vistos.has(m.id)) { vistos.add(m.id); r.push({ mapa: m, nivel }); bajar(m.id, nivel + 1); } };
    bajar(null, 0);
    for (const m of mapasDe(p)) if (!vistos.has(m.id)) r.push({ mapa: m, nivel: 0 });
    return r;
  };
  /** Borra un mapa: sus hijos suben al padre y, si era el de inicio, el inicio queda sin fijar. */
  export const borrarMapa = (p: Proyecto, id: string): void => {
    const m = mapasDe(p).find(x => x.id === id); if (!m) return;
    for (const h of mapasDe(p)) if (h.padre === id) h.padre = m.padre;
    p.mapas = mapasDe(p).filter(x => x !== m);
    const inicio = comoObj(p.sistema.inicio); if (inicio.mapa === id) p.sistema.inicio = { ...inicio, mapa: "", x: 0, y: 0 };
  };
  /** Mueve un mapa bajo otro padre, evitando ciclos. */
  export const cambiarPadreDeMapa = (p: Proyecto, id: string, padre: string | null): boolean => {
    let q = padre; for (let i = 0; q && i < 1000; i++) { if (q === id) return false; q = mapasDe(p).find(x => x.id === q)?.padre ?? null; }
    const m = mapasDe(p).find(x => x.id === id); if (!m) return false;
    m.padre = padre; return true;
  };

  // ---- Celdas ----
  /** Código de celda de una tesela (o autotesela) de una hoja. La hoja se apunta en el mapa si no estaba. */
  export const codigoDe = (m: MapaJuego, hoja: string, t: number, auto = false, volteo = 0): number => {
    let i = m.hojas.indexOf(hoja); if (i < 0) { m.hojas.push(hoja); i = m.hojas.length - 1; }
    return (auto ? 0 : (volteo & 7) * 0x10000000) + (((i & 0xfff) << 16) | (auto ? BIT_AUTO | t : t)) + 1;
  };
  /** Un código de celda guarda la tesela (15 bits), si es autotesela, la hoja (12 bits) y el volteo (3 bits). */
  export const descifrar = (m: MapaJuego, codigo: number): CeldaDescifrada | null => {
    if (codigo <= 0) return null;
    const c = codigo - 1, hoja = m.hojas[(c >>> 16) & 0xfff]; if (hoja === undefined) return null;
    return { hoja, t: c & 0x7fff, auto: (c & BIT_AUTO) !== 0, volteo: (c >>> 28) & 7 };
  };
  /** Índice de hoja de un código de celda (−1 si está vacía). */
  export const hojaDeCodigo = (codigo: number): number => codigo > 0 ? ((codigo - 1) >>> 16) & 0xfff : -1;
  /** El mismo código con otro volteo (las autoteselas no se voltean). */
  export const conVolteo = (codigo: number, volteo: number): number => { if (codigo <= 0) return codigo; const c = codigo - 1; return c & BIT_AUTO ? codigo : (c & 0xfffffff) + (volteo & 7) * 0x10000000 + 1; };
  /** Voltea o gira un bloque de celdas entero: cambia las celdas de sitio y el volteo de cada una. */
  export const voltearBrocha = (b: Brocha, como: "h" | "v" | "giro"): Brocha => {
    const combinar = (v: number): number => {
      // El volteo de la celda es «giro, luego espejos». Se añade la operación nueva después de la que ya tenía.
      let g = (v & GIRO_90) !== 0, eh = (v & VOLTEO_H) !== 0, ev = (v & VOLTEO_V) !== 0;
      if (como === "h") eh = !eh; else if (como === "v") ev = !ev;
      else if (g) { g = false;[eh, ev] = [!ev, !eh]; } else { g = true;[eh, ev] = [ev, eh]; }
      return (g ? GIRO_90 : 0) | (eh ? VOLTEO_H : 0) | (ev ? VOLTEO_V : 0);
    };
    const r: Brocha = como === "giro" ? { w: b.h, h: b.w, celdas: [] } : { w: b.w, h: b.h, celdas: [] };
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const sx = como === "h" ? b.w - 1 - x : como === "giro" ? y : x, sy = como === "v" ? b.h - 1 - y : como === "giro" ? b.h - 1 - x : y, c = b.celdas[sy * b.w + sx];
      r.celdas.push(c > 0 ? conVolteo(c, combinar(((c - 1) >>> 28) & 7)) : c);
    }
    return r;
  };
  export const enMapa = (m: MapaJuego, x: number, y: number): boolean => x >= 0 && y >= 0 && x < m.ancho && y < m.alto;
  export const celdaDe = (m: MapaJuego, c: CapaMapa, x: number, y: number): number => enMapa(m, x, y) && c.celdas ? c.celdas[y * m.ancho + x] : 0;
  export const ponerCelda = (m: MapaJuego, c: CapaMapa, x: number, y: number, codigo: number): void => { if (enMapa(m, x, y) && c.celdas) c.celdas[y * m.ancho + x] = codigo; };
  /** Pinta el sello con su esquina superior izquierda en (x, y). Las casillas del sello con -1 (fuera de una selección con forma) no se pintan. */
  export const pintarBrocha = (m: MapaJuego, c: CapaMapa, x: number, y: number, b: Brocha): void => { for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) { const v = b.celdas[j * b.w + i]; if (v >= 0) ponerCelda(m, c, x + i, y + j, v); } };
  /** Rellena un rectángulo de celdas repitiendo el sello. */
  export const rectDeCeldas = (m: MapaJuego, c: CapaMapa, x0: number, y0: number, x1: number, y1: number, b: Brocha): void => {
    const xa = Math.min(x0, x1), ya = Math.min(y0, y1);
    for (let y = ya; y <= Math.max(y0, y1); y++) for (let x = xa; x <= Math.max(x0, x1); x++) { const v = b.celdas[((y - ya) % b.h) * b.w + ((x - xa) % b.w)]; if (v >= 0) ponerCelda(m, c, x, y, v); }
  };
  /** Relleno por inundación de las celdas contiguas iguales, repitiendo el sello. Devuelve cuántas cambió. */
  export const rellenarCeldas = (m: MapaJuego, c: CapaMapa, x: number, y: number, b: Brocha): number => {
    if (!enMapa(m, x, y) || !c.celdas) return 0;
    const origen = c.celdas[y * m.ancho + x], hecho = new Uint8Array(m.ancho * m.alto), pila = [x, y];
    let n = 0;
    while (pila.length) {
      const py = pila.pop() as number, px = pila.pop() as number;
      if (!enMapa(m, px, py)) continue;
      const i = py * m.ancho + px; if (hecho[i] || c.celdas[i] !== origen) continue;
      hecho[i] = 1; n++;
      const v = b.celdas[((((py - y) % b.h) + b.h) % b.h) * b.w + ((((px - x) % b.w) + b.w) % b.w)]; if (v >= 0) c.celdas[i] = v;
      pila.push(px + 1, py, px - 1, py, px, py + 1, px, py - 1);
    }
    return n;
  };
  export const copiarCeldas = (m: MapaJuego, c: CapaMapa, x: number, y: number, w: number, h: number): Brocha => {
    const b: Brocha = { w, h, celdas: [] };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) b.celdas.push(celdaDe(m, c, x + i, y + j));
    return b;
  };
  // ---- Selección de casillas con forma (varita y lazo del editor de mapas) ----
  /** Selección de casillas: una marca por casilla del mapa y la caja que las contiene (null si no hay ninguna). */
  export interface MascaraCeldas { w: number; h: number; m: Uint8Array; caja: Caja | null }
  /** Recalcula la caja de una selección de casillas. */
  export const cajaDeMascaraCeldas = (k: MascaraCeldas): MascaraCeldas => {
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (k.m[y * k.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    k.caja = x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; return k;
  };
  export const mascaraRectCeldas = (w: number, h: number, r: Caja): MascaraCeldas => {
    const k: MascaraCeldas = { w, h, m: new Uint8Array(w * h), caja: null };
    for (let y = Math.max(0, r.y); y < Math.min(h, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(w, r.x + r.w); x++) k.m[y * w + x] = 1;
    return cajaDeMascaraCeldas(k);
  };
  /** Varita: las casillas con el mismo código que la pulsada (la misma tesela o autotesela, con su volteo), contiguas o en toda la capa. */
  export const mascaraVaritaCeldas = (m: MapaJuego, c: CapaMapa, x: number, y: number, contigua = true): MascaraCeldas => {
    const w = m.ancho, h = m.alto, k: MascaraCeldas = { w, h, m: new Uint8Array(w * h), caja: null };
    if (!enMapa(m, x, y) || !c.celdas) return k;
    const celdas = c.celdas, origen = celdas[y * w + x];
    if (!contigua) { for (let i = 0; i < w * h; i++) if (celdas[i] === origen) k.m[i] = 1; return cajaDeMascaraCeldas(k); }
    const pila = [y * w + x]; k.m[y * w + x] = 1;
    while (pila.length) {
      const i = pila.pop() as number, px = i % w, py = (i - px) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = px + dx, ny = py + dy, j = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && !k.m[j] && celdas[j] === origen) { k.m[j] = 1; pila.push(j); } }
    }
    return cajaDeMascaraCeldas(k);
  };
  /** Lazo: las casillas cuyo centro queda dentro del polígono (puntos en casillas, con decimales; regla par-impar). */
  export const mascaraLazoCeldas = (w: number, h: number, puntos: [number, number][]): MascaraCeldas => {
    const k: MascaraCeldas = { w, h, m: new Uint8Array(w * h), caja: null }; if (puntos.length < 3) return k;
    const ys = puntos.map(p => p[1]), ya = Math.max(0, Math.floor(Math.min(...ys))), yb = Math.min(h - 1, Math.ceil(Math.max(...ys)));
    for (let y = ya; y <= yb; y++) {
      const cy = y + 0.5, cortes: number[] = [];
      for (let i = 0, j = puntos.length - 1; i < puntos.length; j = i++) { const [xi, yi] = puntos[i], [xj, yj] = puntos[j]; if ((yi > cy) !== (yj > cy)) cortes.push(xi + (cy - yi) * (xj - xi) / (yj - yi)); }
      cortes.sort((a, b) => a - b);
      for (let n = 0; n + 1 < cortes.length; n += 2) for (let x = Math.max(0, Math.ceil(cortes[n] - 0.5)); x <= Math.min(w - 1, Math.floor(cortes[n + 1] - 0.5)); x++) k.m[y * w + x] = 1;
    }
    return cajaDeMascaraCeldas(k);
  };
  /** Junta una selección nueva con la que había: sustituirla, sumarla (Mayús) o restarla (Alt). */
  export const combinarMascarasCeldas = (a: MascaraCeldas | null, b: MascaraCeldas, modo: "nueva" | "sumar" | "restar"): MascaraCeldas => {
    if (modo === "nueva" || !a || a.w !== b.w || a.h !== b.h) return modo === "restar" ? cajaDeMascaraCeldas({ ...b, m: new Uint8Array(b.w * b.h) }) : b;
    const m = new Uint8Array(b.w * b.h); for (let i = 0; i < m.length; i++) m[i] = modo === "sumar" ? (a.m[i] | b.m[i]) : (a.m[i] && !b.m[i] ? 1 : 0);
    return cajaDeMascaraCeldas({ w: b.w, h: b.h, m, caja: null });
  };
  /** Sello con lo seleccionado de una capa: lo que queda fuera de la selección (dentro de su caja) va como -1 y no se pinta. */
  export const copiarCeldasConMascara = (m: MapaJuego, c: CapaMapa, k: MascaraCeldas): Brocha | null => {
    const r = k.caja; if (!r) return null;
    const b: Brocha = { w: r.w, h: r.h, celdas: [] };
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) b.celdas.push(k.m[y * k.w + x] ? celdaDe(m, c, x, y) : -1);
    return b;
  };
  /** Vacía las casillas seleccionadas de una capa. Devuelve cuántas cambian. */
  export const borrarCeldasConMascara = (m: MapaJuego, c: CapaMapa, k: MascaraCeldas): number => {
    if (!c.celdas) return 0; let n = 0;
    for (let i = 0; i < k.m.length && i < c.celdas.length; i++) if (k.m[i] && c.celdas[i]) { c.celdas[i] = 0; n++; }
    return n;
  };
  /** Mueve lo seleccionado (dx, dy) casillas: deja vacío donde estaba y lo pone encima de lo que haya donde llega. Devuelve la selección ya movida. */
  export const moverCeldasConMascara = (m: MapaJuego, c: CapaMapa, k: MascaraCeldas, dx: number, dy: number): MascaraCeldas => {
    const nueva: MascaraCeldas = { w: k.w, h: k.h, m: new Uint8Array(k.w * k.h), caja: null }; if (!c.celdas || (!dx && !dy)) return dx || dy ? nueva : k;
    const b = copiarCeldasConMascara(m, c, k), r = k.caja; if (!b || !r) return nueva;
    borrarCeldasConMascara(m, c, k); pintarBrocha(m, c, r.x + dx, r.y + dy, b);
    for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (k.m[y * k.w + x]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < k.w && ny < k.h) nueva.m[ny * k.w + nx] = 1; }
    return cajaDeMascaraCeldas(nueva);
  };
  /** Cambia el tamaño del mapa en teselas, desplazando el contenido (dx, dy). */
  export const redimensionarMapa = (m: MapaJuego, ancho: number, alto: number, dx = 0, dy = 0): void => {
    ancho = limitar(Math.round(ancho), 1, 500); alto = limitar(Math.round(alto), 1, 500);
    const mover = (a: number[]): number[] => { const r = new Array(ancho * alto).fill(0); for (let y = 0; y < m.alto; y++) for (let x = 0; x < m.ancho; x++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < ancho && ny < alto) r[ny * ancho + nx] = a[y * m.ancho + x]; } return r; };
    for (const c of m.capas) {
      if (c.celdas) c.celdas = mover(c.celdas);
      for (const e of c.elementos ?? []) { if (typeof e.x === "number") e.x += dx * m.tesela.w; if (typeof e.y === "number") e.y += dy * m.tesela.h; }
    }
    m.colision = mover(m.colision); m.regiones = mover(m.regiones);
    m.eventos = m.eventos.map(e => ({ ...e, x: e.x + dx, y: e.y + dy })).filter(e => e.x >= 0 && e.y >= 0 && e.x < ancho && e.y < alto);
    m.ancho = ancho; m.alto = alto; m.lienzo = { ...m.lienzo, w: ancho * m.tesela.w, h: alto * m.tesela.h };
  };

  // ---- Autoteselas (bloque de 2 × 3 teselas, compuesto por cuartos) ----
  /**
   * Cuartos de origen de una autotesela según sus ocho vecinos. Devuelve, para las cuatro esquinas
   * (arriba-izquierda, arriba-derecha, abajo-izquierda, abajo-derecha), la posición del cuarto dentro del bloque,
   * en cuartos de tesela (el bloque mide 4 × 6 cuartos).
   * `v` dice si el vecino (dx, dy) es de la misma autotesela.
   */
  export const cuartosDeAuto = (v: (dx: number, dy: number) => boolean, tipo: TipoDeAuto = "suelo"): [number, number][] => {
    const esquina = (sx: number, sy: number): [number, number] => {
      const h = v(sx, 0), ve = v(0, sy), d = v(sx, sy), izq = sx < 0, arr = sy < 0;
      // Pared: bloque de 2 × 2 (4 × 4 cuartos); el borde va fuera y el relleno dentro. Cascada: 2 × 1, solo mira a los lados.
      if (tipo === "pared") return [izq ? (h ? 2 : 0) : (h ? 1 : 3), arr ? (ve ? 2 : 0) : (ve ? 1 : 3)];
      if (tipo === "cascada") return [izq ? (h ? 2 : 0) : (h ? 1 : 3), arr ? 0 : 1];
      // Columnas y filas del bloque: borde exterior, interior, y la tesela de esquinas interiores arriba a la derecha.
      if (!h && !ve) return [izq ? 0 : 3, arr ? 2 : 5];
      if (h && !ve) return [izq ? 2 : 1, arr ? 2 : 5];
      if (!h && ve) return [izq ? 0 : 3, arr ? 4 : 3];
      if (!d) return [izq ? 2 : 3, arr ? 0 : 1];
      return [izq ? 2 : 1, arr ? 4 : 3];
    };
    return [esquina(-1, -1), esquina(1, -1), esquina(-1, 1), esquina(1, 1)];
  };
  /** Cuartos de la autotesela de una celda. Fuera del mapa cuenta como «igual», para que los bordes no se cierren. */
  export const cuartosDeCelda = (m: MapaJuego, c: CapaMapa, x: number, y: number, p?: Proyecto): [number, number][] => {
    const codigo = celdaDe(m, c, x, y), d = descifrar(m, codigo), h = d && p ? hojasDe(p)[d.hoja] : undefined;
    return cuartosDeAuto((dx, dy) => !enMapa(m, x + dx, y + dy) || celdaDe(m, c, x + dx, y + dy) === codigo, d?.auto && esHoja(h) ? tipoDeAuto(h.autoteselas[d.t]) : "suelo");
  };
  /** Tesela girada o volteada según los bits de volteo (el giro solo en teselas cuadradas). */
  export const transformarTesela = (t: Mapa, volteo: number): Mapa => {
    let r = t;
    if (volteo & GIRO_90 && t.w === t.h) { r = crearMapa(t.h, t.w); for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) r.u[x * r.w + (t.h - 1 - y)] = t.u[y * t.w + x]; }
    if (volteo & VOLTEO_H) r = espejoH(r);
    if (volteo & VOLTEO_V) r = espejoV(r);
    return r;
  };
  /** Dibuja una celda (tesela normal, volteada o animada, o autotesela ya resuelta) en un mapa de píxeles. */
  export const dibujarCelda = (dst: Mapa, p: Proyecto, m: MapaJuego, codigo: number, dx: number, dy: number, cuartos?: [number, number][], ms = 0): void => {
    const d = descifrar(m, codigo); if (!d) return;
    const h = hojasDe(p)[d.hoja]; if (!esHoja(h)) return;
    const copiar = (sx: number, sy: number, w: number, hh: number, ox: number, oy: number): void => {
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const col = leer(h.imagen, sx + x, sy + y); if (col >>> 24) { const tx = dx + ox + x, ty = dy + oy + y; if (dentro(dst, tx, ty)) mezclarPixel(dst, ty * dst.w + tx, col); } }
    };
    if (!d.auto) { const r = rectDeTesela(h, teselaAnimada(h, d.t, ms)); if (d.volteo) pegar(dst, transformarTesela(recortar(h.imagen, r.x, r.y, r.w, r.h), d.volteo), dx, dy); else copiar(r.x, r.y, r.w, r.h, 0, 0); return; }
    const a = h.autoteselas[d.t]; if (!a || !cuartos) return;
    const base = origenDeAuto(h, a, ms), qw = h.tesela.w >> 1, qh = h.tesela.h >> 1;
    cuartos.forEach(([qx, qy], i) => {
      // Posición en píxeles del cuarto dentro del bloque, saltando la separación entre teselas.
      const sx = base.x + (qx >> 1) * (h.tesela.w + h.separacion) + (qx & 1) * qw, sy = base.y + (qy >> 1) * (h.tesela.h + h.separacion) + (qy & 1) * qh;
      copiar(sx, sy, qw, qh, (i & 1) * qw, (i >> 1) * qh);
    });
  };
  /** Compone una capa de teselas entera. */
  export const componerCapaDeTeselas = (p: Proyecto, m: MapaJuego, c: CapaMapa): Mapa => {
    const dst = crearMapa(m.ancho * m.tesela.w, m.alto * m.tesela.h);
    if (!c.celdas) return dst;
    for (let y = 0; y < m.alto; y++) for (let x = 0; x < m.ancho; x++) {
      const codigo = c.celdas[y * m.ancho + x]; if (!codigo) continue;
      const d = descifrar(m, codigo);
      dibujarCelda(dst, p, m, codigo, x * m.tesela.w, y * m.tesela.h, d?.auto ? cuartosDeCelda(m, c, x, y, p) : undefined);
    }
    return dst;
  };
  /** Lee una casilla de una capa para exportarla: su dibujo y una clave que es igual para dibujos iguales. Null si está vacía. */
  export type LectorDeCasillas = (x: number, y: number) => { k: string; bloque: Mapa } | null;
  const claveDeBloque = (b: Mapa): string => aBase64(new Uint8Array(b.d.buffer, b.d.byteOffset, b.d.byteLength));
  export const lectorDeImagen = (m: MapaJuego, imagen: Mapa): LectorDeCasillas => (x, y) => { const b = recortar(imagen, x * m.tesela.w, y * m.tesela.h, m.tesela.w, m.tesela.h); return estaVacio(b) ? null : { k: claveDeBloque(b), bloque: b }; };
  /**
   * Lector de una capa. En las capas de teselas no se compone la capa entera ni se corta casilla a casilla:
   * cada tesela distinta (o cada combinación de bordes de una autotesela) se dibuja una sola vez.
   */
  export const lectorDeCapa = (p: Proyecto, m: MapaJuego, c: CapaMapa): LectorDeCasillas => {
    const tw = m.tesela.w, th = m.tesela.h, celdas = c.celdas;
    if (!celdas || !m.hojas.every(id => { const h = hojasDe(p)[id]; return !esHoja(h) || (h.tesela.w === tw && h.tesela.h === th); })) return lectorDeImagen(m, celdas ? componerCapaDeTeselas(p, m, c) : componerCapaDeObjetos(p, m, c));
    const memoria = new Map<string, { k: string; bloque: Mapa } | null>();
    return (x, y) => {
      const codigo = celdas[y * m.ancho + x]; if (!codigo) return null;
      const d = descifrar(m, codigo); if (!d) return null;
      const cu = d.auto ? cuartosDeCelda(m, c, x, y, p) : undefined, clave = cu ? `${codigo}:${cu.join(";")}` : String(codigo);
      let r = memoria.get(clave);
      if (r === undefined) { const b = crearMapa(tw, th); dibujarCelda(b, p, m, codigo, 0, 0, cu); r = estaVacio(b) ? null : { k: claveDeBloque(b), bloque: b }; memoria.set(clave, r); }
      return r;
    };
  };
  /** Rectángulo de recorte de una pieza al estilo de TESELA: `rect` es [x0, y0, x1, y1]. */
  export const rectDePieza = (pieza: Obj): Caja | null => { const r = pieza.rect; if (!Array.isArray(r) || r.length < 4) return null; const [x0, y0, x1, y1] = r.map(v => num(v)); return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null; };
  // ---- Capas de objetos (los elementos de TESELA Studio) ----
  /** Tipos de elemento de una capa de objetos, en el orden en que TESELA los reconoce. */
  export const TIPOS_DE_ELEMENTO = ["pieza", "banda", "esparcir", "rect", "degradado", "texto", "halo"] as const;
  export const claveDeElemento = (e: Obj): string => TIPOS_DE_ELEMENTO.find(k => k in e) ?? "";
  const colorDeElemento = (v: unknown, defecto: string): number => hexAColor(typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : defecto);
  const azarDeSemilla = (semilla: number): (() => number) => { let s = semilla >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const nums = (v: unknown, defecto: number[]): number[] => Array.isArray(v) ? defecto.map((d, i) => num(v[i], d)) : defecto;
  /** Elemento nuevo de cada tipo, como los crea TESELA. */
  export const crearElemento = (tipo: string, x: number, y: number, pieza = ""): Obj => {
    switch (tipo) {
      case "banda": return { banda: pieza, y, x0: 0, x1: x + 160, orden: "seguido", semilla: 1 };
      case "esparcir": return { esparcir: pieza, zona: [x, y, 96, 64], n: 12, semilla: 1, voltear: true };
      case "rect": return { rect: [x, y, x + 32, y + 16], color: "#26394d" };
      case "degradado": return { degradado: [x, y, x + 96, y + 48], de: "#070a14", a: "#19223a", alfa: 1 };
      case "texto": return { texto: "TEXTO", x, y, color: "#e5edf5", escala: 2, sombra: true };
      case "halo": return { halo: [x, y], radio: 40, color: "#19c4df", alfa: 0.15 };
      default: return { pieza, x, y };
    }
  };
  /** Pieza del catálogo del mapa: su hoja, su recorte y su escala. */
  const piezaDe = (p: Proyecto, m: MapaJuego, id: string): { h: Hoja; r: Caja; s: number } | null => {
    const pz = comoObj(m.piezas[id]), h = hojasDe(p)[cad(pz.hoja)], r = rectDePieza(pz);
    return esHoja(h) && r ? { h, r, s: num(pz.escala, 1) } : null;
  };
  /** Caja que ocupa un elemento en el mapa (para elegirlo y moverlo con el ratón). */
  export const cajaDeElemento = (p: Proyecto, m: MapaJuego, e: Obj): Caja => {
    const k = claveDeElemento(e), caja = (x0: number, y0: number, x1: number, y1: number): Caja => ({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.max(1, Math.abs(x1 - x0)), h: Math.max(1, Math.abs(y1 - y0)) });
    if (k === "rect" || k === "degradado") { const a = nums(e[k], [0, 0, 16, 16]); return caja(a[0], a[1], a[2], a[3]); }
    if (k === "esparcir") { const z = nums(e.zona, [0, 0, 64, 64]); return caja(z[0], z[1], z[0] + z[2], z[1] + z[3]); }
    if (k === "halo") { const a = nums(e.halo, [0, 0]), r = num(e.radio, 32); return caja(a[0] - r, a[1] - r, a[0] + r, a[1] + r); }
    if (k === "texto") { const esc = escalaDeTextoTesela(e); return { x: num(e.x), y: num(e.y), w: Math.max(4, anchoTextoPixel(cad(e.texto), esc)), h: ALTO_FUENTE * esc }; }
    if (k === "banda") { const ids = Array.isArray(e.banda) ? e.banda.map(String) : [String(e.banda ?? "")], pz = piezaDe(p, m, ids[0] ?? ""); return caja(num(e.x0), num(e.y), num(e.x1, 640), num(e.y) + (pz ? pz.r.h * pz.s * num(e.escala, 1) : 16)); }
    const pz = piezaDe(p, m, cad(e.pieza)), s = (pz?.s ?? 1) * num(e.escala, 1);
    return { x: num(e.x), y: num(e.y), w: Math.max(1, Math.round((pz?.r.w ?? 16) * s)), h: Math.max(1, Math.round((pz?.r.h ?? 16) * s)) };
  };
  /** Mueve un elemento (cada tipo guarda su posición a su manera). */
  export const moverElemento = (e: Obj, dx: number, dy: number): void => {
    const k = claveDeElemento(e), sumar = (a: unknown, d: number[]): number[] => (Array.isArray(a) ? a : []).map((v, i) => num(v) + (d[i] ?? 0));
    if (typeof e.x === "number") e.x += dx; if (typeof e.y === "number") e.y += dy;
    if (k === "rect" || k === "degradado") e[k] = sumar(e[k], [dx, dy, dx, dy]);
    else if (k === "esparcir") e.zona = sumar(e.zona, [dx, dy, 0, 0]);
    else if (k === "halo") e.halo = sumar(e.halo, [dx, dy]);
    else if (k === "banda") { e.x0 = num(e.x0) + dx; e.x1 = num(e.x1, 640) + dx; if (typeof e.y !== "number") e.y = dy; }
  };
  /** Escala de la fuente de píxel para un texto de TESELA (allí el tamaño es 6 px por unidad de escala). */
  export const escalaDeTextoTesela = (e: Obj): number => Math.max(1, Math.round(num(e.escala, 1) * 6 / 7));
  /** Estampa una pieza (con escala y volteo) en el mapa de destino. */
  const estamparPieza = (dst: Mapa, p: Proyecto, m: MapaJuego, id: string, x: number, y: number, escala: number, voltear: boolean, alfa: number): void => {
    const pz = piezaDe(p, m, id); if (!pz) return;
    const s = pz.s * escala, w = Math.max(1, Math.round(pz.r.w * s)), hh = Math.max(1, Math.round(pz.r.h * s));
    let trozo = recortar(pz.h.imagen, pz.r.x, pz.r.y, pz.r.w, pz.r.h); if (w !== pz.r.w || hh !== pz.r.h) trozo = escalar(trozo, w, hh); if (voltear) trozo = espejoH(trozo);
    pegar(dst, trozo, Math.round(x), Math.round(y), alfa);
  };
  /** Dibuja un elemento de TESELA en un mapa de píxeles, como lo dibuja TESELA. */
  export const dibujarElemento = (dst: Mapa, p: Proyecto, m: MapaJuego, e: Obj): void => {
    const k = claveDeElemento(e), alfa = limitar(num(e.alfa, 1), 0, 1);
    if (k === "pieza") estamparPieza(dst, p, m, cad(e.pieza), num(e.x), num(e.y), num(e.escala, 1), e.voltear === true, alfa);
    else if (k === "banda") {
      const ids = Array.isArray(e.banda) ? e.banda.map(String) : [String(e.banda ?? "")], x1 = num(e.x1, 640), hueco = Math.max(0, num(e.hueco, 1));
      for (let x = num(e.x0), i = 0; x < x1 && i < 160; i++) {
        const id = ids[i % ids.length] ?? ""; estamparPieza(dst, p, m, id, x, num(e.y), num(e.escala, 1), e.voltear_azar === true && i % 2 === 1, alfa);
        const pz = comoObj(m.piezas[id]), r = rectDePieza(pz); x += Math.max(8, (r ? r.w : 0) * num(pz.escala, 0.5) * num(e.escala, 1) + hueco);
      }
    } else if (k === "esparcir") {
      const z = nums(e.zona, [0, 0, 640, 360]), ids = Array.isArray(e.esparcir) ? e.esparcir.map(String) : [String(e.esparcir ?? "")], azar = azarDeSemilla(num(e.semilla, 1));
      for (let n = 0; n < Math.min(300, num(e.n, 8)); n++) { const id = ids[Math.floor(azar() * ids.length)] ?? "", x = z[0] + azar() * Math.max(1, z[2]), y = z[1] + azar() * Math.max(1, z[3]); estamparPieza(dst, p, m, id, x, y, num(e.escala, 1), e.voltear === true && azar() > 0.5, alfa); }
    } else if (k === "rect") {
      const a = nums(e.rect, [0, 0, 1, 1]), c = colorDeElemento(e.color, "#26394d");
      for (let y = Math.max(0, Math.round(Math.min(a[1], a[3]))); y < Math.min(dst.h, Math.round(Math.max(a[1], a[3]))); y++) for (let x = Math.max(0, Math.round(Math.min(a[0], a[2]))); x < Math.min(dst.w, Math.round(Math.max(a[0], a[2]))); x++) mezclarPixel(dst, y * dst.w + x, c, alfa);
    } else if (k === "degradado") {
      // Como en TESELA: el degradado va de y0 a y1 y se rellena un rectángulo de [x, y, ancho, alto] con esos dos últimos valores.
      const a = nums(e.degradado, [0, 0, 320, 100]), de = colorDeElemento(e.de, "#26394d"), aa = colorDeElemento(e.a, "#26394d"), alto = a[3] - a[1] || 1;
      for (let y = Math.max(0, Math.round(a[1])); y < Math.min(dst.h, Math.round(a[1] + a[3])); y++) { const c = mezclar(de, aa, limitar((y + 0.5 - a[1]) / alto, 0, 1)); for (let x = Math.max(0, Math.round(a[0])); x < Math.min(dst.w, Math.round(a[0] + a[2])); x++) mezclarPixel(dst, y * dst.w + x, c, alfa); }
    } else if (k === "texto") {
      const esc = escalaDeTextoTesela(e), c = colorDeElemento(e.color, "#e5edf5"), t = crearMapa(Math.max(1, anchoTextoPixel(cad(e.texto), esc) + esc), ALTO_FUENTE * esc + esc);
      dibujarTextoPixel(t, cad(e.texto), 0, 0, c, esc, e.sombra === true ? rgba(7, 10, 20) : 0); pegar(dst, t, Math.round(num(e.x)), Math.round(num(e.y)), alfa);
    } else if (k === "halo") {
      // Degradado radial del color a transparente; TESELA multiplica el alfa dos veces.
      const a = nums(e.halo, [320, 100]), r = Math.max(1, num(e.radio, 32)), c = colorDeElemento(e.color, "#19c4df"), fuerza = alfa * limitar(num(e.alfa, 0.15), 0, 1);
      for (let y = Math.max(0, Math.floor(a[1] - r)); y < Math.min(dst.h, Math.ceil(a[1] + r)); y++) for (let x = Math.max(0, Math.floor(a[0] - r)); x < Math.min(dst.w, Math.ceil(a[0] + r)); x++) {
        const d = Math.hypot(x + 0.5 - a[0], y + 0.5 - a[1]), t = limitar((d - 1) / Math.max(1, r - 1), 0, 1); if (t >= 1) continue;
        mezclarPixel(dst, y * dst.w + x, c, fuerza * (1 - t));
      }
    }
  };
  /** Compone una capa de objetos entera: todos sus elementos en su orden, con su fondo. */
  export const componerCapaDeObjetos = (p: Proyecto, m: MapaJuego, c: CapaMapa, conFondo = true): Mapa => {
    const dst = crearMapa(m.lienzo.w, m.lienzo.h);
    const fondo = conFondo && typeof c.fondo === "string" && /^#[0-9a-f]{6}$/i.test(c.fondo) ? hexAColor(c.fondo) : 0; if (fondo) dst.u.fill(fondo);
    for (const e of c.elementos ?? []) dibujarElemento(dst, p, m, e);
    return dst;
  };

  /** Colisión fundida: rectángulos por tramos horizontales de casillas sólidas, unidos en vertical cuando coinciden (en casillas). */
  export const fundirColision = (m: MapaJuego): Caja[] => {
    const tramos: Caja[] = []; let abiertos = new Map<number, Caja>();
    for (let y = 0; y < m.alto; y++) {
      const fila = new Map<number, Caja>();
      for (let x = 0; x < m.ancho; x++) {
        if (!m.colision[y * m.ancho + x]) continue;
        let w = 1; while (x + w < m.ancho && m.colision[y * m.ancho + x + w]) w++;
        const clave = x * 65536 + w, arriba = abiertos.get(clave);
        if (arriba) { arriba.h++; fila.set(clave, arriba); } else { const t = { x, y, w, h: 1 }; tramos.push(t); fila.set(clave, t); }
        x += w - 1;
      }
      abiertos = fila;
    }
    return tramos;
  };
  // ---- Eventos e inicio ----
  /**
   * Animación y fotograma con que se dibuja un personaje mirando a `dir`, quieto o andando.
   * De frente y de espaldas usa `reposo_abajo`/`reposo_arriba` (o el primer fotograma de `andar_abajo`/`andar_arriba`).
   */
  export const fotogramaDePersonaje = (pj: Personaje, dir: string, andando: boolean, ms: number): { anim: Animacion; i: number; espejo: boolean; vertical: boolean } | null => {
    if (!pj.animaciones.length) return null;
    const vertical = dir === "abajo" || dir === "arriba", andarV = vertical ? animacionDeRol(pj, `andar_${dir}`) : undefined, reposoV = vertical ? animacionDeRol(pj, `reposo_${dir}`) : undefined;
    let a: Animacion | undefined, fijo = false;
    if (andando) a = andarV ?? animacionDeRol(pj, "andar");
    else if (reposoV) a = reposoV; else if (andarV) { a = andarV; fijo = true; } else a = animacionDeRol(pj, "reposo");
    a ??= pj.animaciones[0];
    const total = a.fotogramas.reduce((s2, f) => s2 + f.ms, 0) || 1; let t = ms % total, i = 0;
    while (i < a.fotogramas.length - 1 && t >= a.fotogramas[i].ms) { t -= a.fotogramas[i].ms; i++; }
    const deFrente = a === andarV || a === reposoV;
    return { anim: a, i: fijo ? 0 : i, espejo: !deFrente && (dir === "izquierda" || dir === "derecha" ? dir !== pj.mira : false), vertical: deFrente };
  };
  export const eventoEn = (m: MapaJuego, x: number, y: number): EventoMapa | undefined => m.eventos.find(e => e.x === x && e.y === y);
  export const crearEvento = (m: MapaJuego, x: number, y: number, nombre?: string): EventoMapa => {
    const id = m.eventos.reduce((s, e) => Math.max(s, e.id), 0) + 1;
    const e: EventoMapa = { id, nombre: nombre || `EV${String(id).padStart(3, "0")}`, x, y, paginas: [crearPagina() as unknown as Obj] };
    m.eventos.push(e); return e;
  };
  export const inicioDe = (p: Proyecto): { mapa: string; x: number; y: number } => { const i = comoObj(p.sistema.inicio); return { mapa: cad(i.mapa), x: Math.round(num(i.x)), y: Math.round(num(i.y)) }; };

  // ---- Uso de hojas ----
  /** Mapas que usan una hoja (en celdas o en piezas). */
  export const mapasQueUsanHoja = (p: Proyecto, hoja: string): string[] => mapasDe(p).filter(m => {
    const i = m.hojas.indexOf(hoja);
    if (i >= 0 && m.capas.some(c => c.celdas?.some(x => hojaDeCodigo(x) === i))) return true;
    return Object.values(m.piezas).some(pz => comoObj(pz).hoja === hoja);
  }).map(m => m.nombre);

  // ---- Abrir «tesela-map» ----
  export interface ResultadoTesela { mapa: MapaJuego; convertido: boolean; hojas: number; avisos: string[] }
  /**
   * Añade al proyecto un mapa de TESELA Studio. Sus hojas pasan a ser hojas del proyecto.
   * Si todas las capas están hechas de piezas iguales colocadas en rejilla, se convierten en capas de teselas;
   * si no, se conservan como capas de objetos, con todos sus elementos tal cual.
   */
  export const importarTeselaMap = (p: Proyecto, bruto: unknown, nombreArchivo = ""): ResultadoTesela => {
    const o = comoObj(bruto);
    if (o.formato !== "tesela-map" || !Array.isArray(o.capas) || !esObj(o.lienzo)) throw new Error("El archivo no es un mapa de TESELA.");
    const src = clonar(o), avisos: string[] = [], lienzo = comoObj(src.lienzo), piezas = comoObj(src.piezas) as Record<string, Obj>;
    // Hojas: cada imagen integrada pasa al proyecto con un identificador libre.
    const nuevoId: Record<string, string> = {};
    let nHojas = 0;
    for (const [id, hv] of Object.entries(comoObj(src.hojas))) {
      const img = comoObj(hv).imagen, mapa = img instanceof Mapa ? img : urlAMapa(img);
      if (!mapa) { avisos.push(`La hoja «${id}» no trae imagen.`); continue; }
      const tams = Object.values(piezas).filter(z => comoObj(z).hoja === id).map(z => rectDePieza(comoObj(z))).filter(r => r !== null) as Caja[];
      const cuadrada = tams.length && tams.every(r => r.w === tams[0].w && r.h === tams[0].h) ? tams[0] : null;
      const h = crearHoja(p, id, mapa, cuadrada ? cuadrada.w : 16, cuadrada ? cuadrada.h : 16);
      nuevoId[id] = h.id; nHojas++;
    }
    for (const pz of Object.values(piezas)) if (typeof pz.hoja === "string" && nuevoId[pz.hoja]) pz.hoja = nuevoId[pz.hoja];
    const capasSrc = (src.capas as unknown[]).filter(esObj);
    // ¿Se puede convertir a teselas? Todas las capas deben ser solo piezas del mismo tamaño y escala, en rejilla.
    let tw = 0, th = 0, escala = 0, convertible = capasSrc.some(c => Array.isArray(c.elementos) && c.elementos.length > 0);
    for (const c of capasSrc) for (const e of (Array.isArray(c.elementos) ? c.elementos : []) as Obj[]) {
      const pz = typeof e.pieza === "string" ? comoObj(piezas[e.pieza]) : null, r = pz ? rectDePieza(pz) : null, h = pz ? hojasDe(p)[cad(pz.hoja)] : undefined;
      if (!pz || !r || !esHoja(h) || e.voltear === true || num(e.alfa, 1) !== 1 || num(c.periodo) > 0) { convertible = false; continue; }
      const s = num(pz.escala, 1) * num(e.escala, 1);
      if (!tw) { tw = r.w; th = r.h; escala = s; }
      if (r.w !== tw || r.h !== th || s !== escala || r.x % tw || r.y % th || num(e.x) % (tw * s) || num(e.y) % (th * s) || h.tesela.w !== tw || h.tesela.h !== th) convertible = false;
    }
    const nombre = cad(src.nombre, nombreArchivo.replace(/\.[^.]+$/, "") || "mapa");
    const base = crearMapaJuego(p, nombre, 1, 1);
    // Se parte del mapa original para conservar sus propiedades propias.
    const m = { ...src, ...base, piezas, props: Array.isArray(src.props) ? src.props as Obj[] : [], perfil: cad(src.perfil, "libre") } as MapaJuego;
    delete (m as Obj).hojas; m.hojas = [];
    if (convertible && tw && escala > 0) {
      m.tesela = { w: tw, h: th }; m.ancho = Math.max(1, Math.ceil(num(lienzo.w, 320) / (tw * escala))); m.alto = Math.max(1, Math.ceil(num(lienzo.h, 240) / (th * escala)));
      m.piezas = {};
      m.capas = capasSrc.map((c, k) => {
        const { elementos, ...resto } = c; const capa = { ...resto, ...crearCapaMapa({ ...m, capas: [] } as MapaJuego, cad(c.id, `capa_${k + 1}`)), parallax: num(c.parallax, 1), visible: bool(c.visible, true) } as CapaMapa;
        capa.id = cad(c.id, `capa_${k + 1}`);
        for (const e of (Array.isArray(elementos) ? elementos : []) as Obj[]) {
          const pz = comoObj(piezas[cad(e.pieza)]), r = rectDePieza(pz) as Caja, h = hojasDe(p)[cad(pz.hoja)];
          ponerCelda(m, capa, Math.round(num(e.x) / (tw * escala)), Math.round(num(e.y) / (th * escala)), codigoDe(m, h.id, Math.floor(r.y / th) * columnasDeHoja(h) + Math.floor(r.x / tw)));
        }
        return capa;
      });
    } else {
      m.tesela = { w: tw || 16, h: th || 16 }; m.ancho = Math.max(1, Math.ceil(num(lienzo.w, 320) / m.tesela.w)); m.alto = Math.max(1, Math.ceil(num(lienzo.h, 240) / m.tesela.h));
      m.capas = capasSrc.map((c, k) => ({ ...c, id: cad(c.id, `capa_${k + 1}`), nombre: cad(c.nombre, cad(c.id, `capa_${k + 1}`)), tipo: "objetos", visible: bool(c.visible, true), parallax: num(c.parallax, 1), elementos: (Array.isArray(c.elementos) ? c.elementos : []).filter(esObj) }) as CapaMapa);
    }
    m.lienzo = { ...lienzo, w: m.ancho * m.tesela.w, h: m.alto * m.tesela.h };
    m.colision = new Array(m.ancho * m.alto).fill(0); m.regiones = new Array(m.ancho * m.alto).fill(0); m.eventos = [];
    const final = normalizarMapa(m, mapasDe(p).length, mapasDe(p).map(x => x.id)) as MapaJuego;
    mapasDe(p).push(final);
    return { mapa: final, convertido: convertible && tw > 0, hojas: nHojas, avisos };
  };
}
