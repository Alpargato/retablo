// Núcleo de RETABLO: mapas de píxeles, colores y utilidades comunes.
// Nada de este archivo toca el DOM: se puede ejecutar también con node.
namespace Retablo {
  export type Obj = Record<string, unknown>;

  /** Mapa de píxeles RGBA de 8 bits por canal, sin premultiplicar. */
  export class Mapa {
    readonly w: number;
    readonly h: number;
    readonly d: Uint8ClampedArray;
    readonly u: Uint32Array;
    constructor(w: number, h: number, d?: Uint8ClampedArray) {
      this.w = Math.max(1, Math.floor(w));
      this.h = Math.max(1, Math.floor(h));
      this.d = d && d.length === this.w * this.h * 4 ? d : new Uint8ClampedArray(this.w * this.h * 4);
      this.u = new Uint32Array(this.d.buffer, this.d.byteOffset, this.w * this.h);
    }
  }

  // ---- Colores: enteros de 32 bits en orden de memoria R, G, B, A (little endian) ----
  export const rgba = (r: number, g: number, b: number, a = 255): number => (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
  export const canalR = (c: number): number => c & 255;
  export const canalG = (c: number): number => (c >>> 8) & 255;
  export const canalB = (c: number): number => (c >>> 16) & 255;
  export const canalA = (c: number): number => (c >>> 24) & 255;
  const hex2 = (n: number): string => (n < 16 ? "0" : "") + n.toString(16);
  /** Convierte «#rgb», «#rrggbb» o «#rrggbbaa» en color entero. Devuelve `defecto` si no es válido. */
  export const hexAColor = (hex: unknown, defecto = 0): number => {
    if (typeof hex !== "string") return defecto;
    let h = hex.trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map(c => c + c).join("");
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) return defecto;
    const n = (i: number): number => parseInt(h.slice(i, i + 2), 16);
    return rgba(n(0), n(2), n(4), h.length === 8 ? n(6) : 255);
  };
  /** Color entero a «#rrggbb» (o «#rrggbbaa» si no es opaco y se pide alfa). */
  export const colorAHex = (c: number, conAlfa = false): string => "#" + hex2(canalR(c)) + hex2(canalG(c)) + hex2(canalB(c)) + (conAlfa && canalA(c) !== 255 ? hex2(canalA(c)) : "");
  export const TRANSPARENTE = 0;
  /** Mezcla lineal de dos colores opacos. */
  export const mezclar = (a: number, b: number, t: number): number => rgba(
    Math.round(canalR(a) + (canalR(b) - canalR(a)) * t), Math.round(canalG(a) + (canalG(b) - canalG(a)) * t),
    Math.round(canalB(a) + (canalB(b) - canalB(a)) * t), Math.round(canalA(a) + (canalA(b) - canalA(a)) * t));

  // ---- Utilidades de datos ----
  export const esObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Mapa);
  export const comoObj = (v: unknown): Obj => esObj(v) ? v : {};
  export const cad = (v: unknown, defecto = ""): string => typeof v === "string" ? v : defecto;
  export const num = (v: unknown, defecto = 0): number => typeof v === "number" && Number.isFinite(v) ? v : defecto;
  export const bool = (v: unknown, defecto = false): boolean => typeof v === "boolean" ? v : defecto;
  export const limitar = (v: number, min: number, max: number): number => v < min ? min : v > max ? max : v;
  /** Copia profunda que comparte los mapas de píxeles: los mapas se tratan como inmutables. */
  export const clonar = <T>(v: T): T => {
    if (v === null || typeof v !== "object" || v instanceof Mapa) return v;
    if (Array.isArray(v)) return (v.length >= 32 && typeof v[0] === "number" && v.every(x => typeof x === "number") ? v.slice() : v.map(clonar)) as unknown as T;
    const o: Obj = {};
    for (const k of Object.keys(v as Obj)) o[k] = clonar((v as Obj)[k]);
    return o as T;
  };
  /** Identificador de archivo: minúsculas, sin acentos ni espacios. */
  export const aId = (texto: string, defecto = "sin_nombre"): string => {
    const s = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    return s || defecto;
  };
  /** Devuelve un identificador que no esté en `usados`, añadiendo un número si hace falta. */
  export const idLibre = (base: string, usados: Iterable<string>): string => {
    const set = new Set(usados);
    if (!set.has(base)) return base;
    for (let i = 2; ; i++) if (!set.has(`${base}_${i}`)) return `${base}_${i}`;
  };

  // ---- Operaciones con mapas ----
  export const crearMapa = (w: number, h: number): Mapa => new Mapa(w, h);
  export const clonarMapa = (m: Mapa): Mapa => new Mapa(m.w, m.h, new Uint8ClampedArray(m.d));
  export const dentro = (m: Mapa, x: number, y: number): boolean => x >= 0 && y >= 0 && x < m.w && y < m.h;
  export const leer = (m: Mapa, x: number, y: number): number => dentro(m, x, y) ? m.u[y * m.w + x] : 0;
  export const poner = (m: Mapa, x: number, y: number, c: number): void => { if (dentro(m, x, y)) m.u[y * m.w + x] = c; };
  export const estaVacio = (m: Mapa): boolean => { const d = m.d; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; };
  export const mapasIguales = (a: Mapa | null | undefined, b: Mapa | null | undefined): boolean => {
    if (!a || !b) return (!a || estaVacio(a)) && (!b || estaVacio(b));
    if (a.w !== b.w || a.h !== b.h) return false;
    for (let i = 0; i < a.u.length; i++) {
      if (a.u[i] !== b.u[i] && (canalA(a.u[i]) || canalA(b.u[i]))) return false;
    }
    return true;
  };

  export interface Caja { x: number; y: number; w: number; h: number }
  const cajas = new WeakMap<Mapa, Caja | null>();
  /** Caja mínima que contiene los píxeles no transparentes, o null si no hay ninguno. */
  export const calcularCaja = (m: Mapa): Caja | null => {
    let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.d[(y * m.w + x) * 4 + 3]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  /** Igual que calcularCaja pero con memoria: solo vale para mapas que ya no se van a modificar. */
  export const cajaDe = (m: Mapa): Caja | null => {
    if (!cajas.has(m)) cajas.set(m, calcularCaja(m));
    return cajas.get(m) ?? null;
  };
  /** Olvida la caja recordada de un mapa que se acaba de modificar. */
  export const olvidarCaja = (m: Mapa): void => { cajas.delete(m); };
  export const unirCajas = (a: Caja | null, b: Caja | null): Caja | null => {
    if (!a) return b; if (!b) return a;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  };

  /** Tabla de sustitución de colores (color origen → color destino), comparando R, G y B. */
  export type Remapa = Map<number, number> | null;
  const aplicarRemapa = (c: number, remapa: Remapa): number => {
    if (!remapa) return c;
    const destino = remapa.get(c & 0xffffff);
    return destino === undefined ? c : ((destino & 0xffffff) | (c & 0xff000000)) >>> 0;
  };
  /** Mezcla «encima de» de un píxel sobre el destino. */
  export const mezclarPixel = (m: Mapa, i: number, c: number, opacidad = 1): void => {
    let a = canalA(c);
    if (opacidad < 1) a = Math.round(a * opacidad);
    if (a === 0) return;
    if (a === 255) { m.u[i] = c; return; }
    const o = i * 4, d = m.d, ad = d[o + 3];
    if (ad === 0) { m.u[i] = ((c & 0xffffff) | (a << 24)) >>> 0; return; }
    const fa = a / 255, fd = ad / 255 * (1 - fa), fo = fa + fd;
    d[o] = Math.round((canalR(c) * fa + d[o] * fd) / fo);
    d[o + 1] = Math.round((canalG(c) * fa + d[o + 1] * fd) / fo);
    d[o + 2] = Math.round((canalB(c) * fa + d[o + 2] * fd) / fo);
    d[o + 3] = Math.round(fo * 255);
  };
  /** Pega `src` sobre `dst` con mezcla alfa en (dx, dy). */
  export const pegar = (dst: Mapa, src: Mapa, dx = 0, dy = 0, opacidad = 1, remapa: Remapa = null): void => {
    for (let y = 0; y < src.h; y++) {
      const ty = y + dy; if (ty < 0 || ty >= dst.h) continue;
      for (let x = 0; x < src.w; x++) {
        const tx = x + dx; if (tx < 0 || tx >= dst.w) continue;
        const c = src.u[y * src.w + x];
        if (c >>> 24) mezclarPixel(dst, ty * dst.w + tx, aplicarRemapa(c, remapa), opacidad);
      }
    }
  };
  /** Copia un rectángulo de `src` a un mapa nuevo (lo que cae fuera queda transparente). */
  export const recortar = (src: Mapa, x: number, y: number, w: number, h: number): Mapa => {
    const m = crearMapa(w, h);
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) m.u[j * m.w + i] = leer(src, x + i, y + j);
    return m;
  };
  export const borrarRect = (m: Mapa, x: number, y: number, w: number, h: number): void => {
    for (let j = Math.max(0, y); j < Math.min(m.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(m.w, x + w); i++) m.u[j * m.w + i] = 0;
  };
  export const espejoH = (m: Mapa): Mapa => { const r = crearMapa(m.w, m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) r.u[y * m.w + (m.w - 1 - x)] = m.u[y * m.w + x]; return r; };
  export const espejoV = (m: Mapa): Mapa => { const r = crearMapa(m.w, m.h); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) r.u[(m.h - 1 - y) * m.w + x] = m.u[y * m.w + x]; return r; };
  /** Desplaza el contenido; lo que sale del mapa se pierde. */
  export const desplazar = (m: Mapa, dx: number, dy: number): Mapa => { const r = crearMapa(m.w, m.h); pegarCopia(r, m, dx, dy); return r; };
  /** Copia sin mezcla (sustituye) los píxeles no transparentes. */
  export const pegarCopia = (dst: Mapa, src: Mapa, dx = 0, dy = 0): void => {
    for (let y = 0; y < src.h; y++) {
      const ty = y + dy; if (ty < 0 || ty >= dst.h) continue;
      for (let x = 0; x < src.w; x++) {
        const tx = x + dx; if (tx < 0 || tx >= dst.w) continue;
        const c = src.u[y * src.w + x]; if (c >>> 24) dst.u[ty * dst.w + tx] = c;
      }
    }
  };
  /** Cambia el tamaño del lienzo conservando el contenido, desplazado (dx, dy). */
  export const redimensionarLienzo = (m: Mapa, w: number, h: number, dx = 0, dy = 0): Mapa => { const r = crearMapa(w, h); pegarCopia(r, m, dx, dy); return r; };
  /** Escala por vecino más cercano. */
  export const escalar = (m: Mapa, w: number, h: number): Mapa => {
    const r = crearMapa(w, h);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) r.u[y * r.w + x] = m.u[Math.min(m.h - 1, Math.floor((y + 0.5) * m.h / r.h)) * m.w + Math.min(m.w - 1, Math.floor((x + 0.5) * m.w / r.w))];
    return r;
  };

  /** Recorre los puntos de una línea de Bresenham. */
  export const recorrerLinea = (x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => void): void => {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
      f(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  };
  export const linea = (m: Mapa, x0: number, y0: number, x1: number, y1: number, c: number): void => recorrerLinea(x0, y0, x1, y1, (x, y) => poner(m, x, y, c));
  export const rectangulo = (m: Mapa, x0: number, y0: number, x1: number, y1: number, c: number, relleno = false): void => {
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (relleno || x === xa || x === xb || y === ya || y === yb) poner(m, x, y, c);
  };
  /** Relleno por inundación de la zona contigua del mismo color. Devuelve los índices cambiados. */
  export const rellenar = (m: Mapa, x: number, y: number, c: number, limite?: Caja | null): number[] => {
    const cambiados: number[] = [];
    const ok = (px: number, py: number): boolean => dentro(m, px, py) && (!limite || (px >= limite.x && py >= limite.y && px < limite.x + limite.w && py < limite.y + limite.h));
    if (!ok(x, y)) return cambiados;
    const origen = m.u[y * m.w + x];
    const igual = (v: number): boolean => v === origen || ((origen >>> 24) === 0 && (v >>> 24) === 0);
    if (igual(c)) return cambiados;
    const pila = [x, y];
    while (pila.length) {
      const py = pila.pop() as number, px = pila.pop() as number;
      if (!ok(px, py)) continue;
      const i = py * m.w + px;
      if (!igual(m.u[i])) continue;
      m.u[i] = c; cambiados.push(i);
      pila.push(px + 1, py, px - 1, py, px, py + 1, px, py - 1);
    }
    return cambiados;
  };
  /** Sustituye un color por otro en todo el mapa (compara R, G y B; conserva el alfa). Devuelve si cambió algo. */
  export const sustituirColor = (m: Mapa, de: number, a: number): boolean => {
    let cambio = false; const clave = de & 0xffffff, nuevo = a & 0xffffff;
    for (let i = 0; i < m.u.length; i++) { const c = m.u[i]; if ((c >>> 24) && (c & 0xffffff) === clave) { m.u[i] = (nuevo | (c & 0xff000000)) >>> 0; cambio = true; } }
    return cambio;
  };
  /** Colores distintos (sin alfa) que aparecen en el mapa, con su número de píxeles. */
  export const contarColores = (m: Mapa, cuenta = new Map<number, number>()): Map<number, number> => {
    for (let i = 0; i < m.u.length; i++) { const c = m.u[i]; if ((c >>> 24) > 0) cuenta.set(c & 0xffffff, (cuenta.get(c & 0xffffff) ?? 0) + 1); }
    return cuenta;
  };

  /** Amplía al doble sin crear colores nuevos, redondeando los escalones (Scale2x). */
  export const ampliarDoble = (m: Mapa): Mapa => {
    const w = m.w, h = m.h, r = crearMapa(w * 2, h * 2), u = m.u, o = r.u;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = u[y * w + x], a = y > 0 ? u[(y - 1) * w + x] : p, b = x < w - 1 ? u[y * w + x + 1] : p, c = x > 0 ? u[y * w + x - 1] : p, d = y < h - 1 ? u[(y + 1) * w + x] : p, i = (y * 2) * (w * 2) + x * 2;
      o[i] = c === a && c !== d && a !== b ? a : p; o[i + 1] = a === b && a !== c && b !== d ? b : p;
      o[i + w * 2] = d === c && d !== b && c !== a ? c : p; o[i + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
    }
    return r;
  };
  /** Recorte de una pieza ampliado cuatro veces, para girarla sin dientes. Los mapas no cambian, así que se guarda. */
  const ampliadas = new WeakMap<Mapa, { m: Mapa; x: number; y: number }>();
  const ampliadaDe = (src: Mapa, caja: Caja): { m: Mapa; x: number; y: number } => {
    let a = ampliadas.get(src);
    if (!a) { const x = Math.max(0, caja.x - 1), y = Math.max(0, caja.y - 1); a = { m: ampliarDoble(ampliarDoble(ampliarDoble(recortar(src, x, y, Math.min(src.w - x, caja.w + 2), Math.min(src.h - y, caja.h + 2))))), x, y }; ampliadas.set(src, a); }
    return a;
  };
  /**
   * Estampa `src` girado sobre `dst`. El punto (px, py) de `src` cae en (dx, dy) de `dst`
   * y la imagen gira `grados` alrededor de él. En ángulos intermedios se hace como RotSprite: se muestrea una copia
   * ampliada ×8 (tres pasadas de Scale2x, que redondean los escalones) para que los bordes no salgan dentados.
   */
  export const estamparGirado = (dst: Mapa, src: Mapa, px: number, py: number, dx: number, dy: number, grados: number, opacidad = 1, remapa: Remapa = null): void => {
    const caja = cajaDe(src);
    if (!caja) return;
    const g = ((grados % 360) + 360) % 360;
    if (g < 0.01 || g > 359.99) {
      const ox = Math.round(dx - px), oy = Math.round(dy - py);
      for (let y = caja.y; y < caja.y + caja.h; y++) {
        const ty = y + oy; if (ty < 0 || ty >= dst.h) continue;
        for (let x = caja.x; x < caja.x + caja.w; x++) {
          const tx = x + ox; if (tx < 0 || tx >= dst.w) continue;
          const c = src.u[y * src.w + x]; if (c >>> 24) mezclarPixel(dst, ty * dst.w + tx, aplicarRemapa(c, remapa), opacidad);
        }
      }
      return;
    }
    const rad = g * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    // En los giros de 90, 180 y 270 grados no hay dientes que quitar: se copia tal cual.
    const fino = Math.abs(g % 90) < 0.01 || Math.abs(g % 90 - 90) < 0.01 ? null : ampliadaDe(src, caja);
    // Caja de destino: las cuatro esquinas de la caja de origen, giradas.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [cx, cy] of [[caja.x, caja.y], [caja.x + caja.w, caja.y], [caja.x, caja.y + caja.h], [caja.x + caja.w, caja.y + caja.h]]) {
      const rx = cx - px, ry = cy - py, tx = dx + rx * cos - ry * sin, ty = dy + rx * sin + ry * cos;
      if (tx < x0) x0 = tx; if (tx > x1) x1 = tx; if (ty < y0) y0 = ty; if (ty > y1) y1 = ty;
    }
    const ax = Math.max(0, Math.floor(x0) - 1), bx = Math.min(dst.w - 1, Math.ceil(x1) + 1), ay = Math.max(0, Math.floor(y0) - 1), by = Math.min(dst.h - 1, Math.ceil(y1) + 1);
    for (let ty = ay; ty <= by; ty++) for (let tx = ax; tx <= bx; tx++) {
      const rx = tx + 0.5 - dx, ry = ty + 0.5 - dy, fx = px + rx * cos + ry * sin, fy = py - rx * sin + ry * cos;
      let c = 0;
      if (fino) { const ux = Math.floor((fx - fino.x) * 8), uy = Math.floor((fy - fino.y) * 8); if (ux >= 0 && uy >= 0 && ux < fino.m.w && uy < fino.m.h) c = fino.m.u[uy * fino.m.w + ux]; }
      else { const sx = Math.floor(fx), sy = Math.floor(fy); if (sx >= caja.x && sy >= caja.y && sx < caja.x + caja.w && sy < caja.y + caja.h) c = src.u[sy * src.w + sx]; }
      if (c >>> 24) mezclarPixel(dst, ty * dst.w + tx, aplicarRemapa(c, remapa), opacidad);
    }
  };

  /** Devuelve un mapa con el contorno exterior (4 vecinos) de la silueta de `m`, del color dado. */
  export const contornoDe = (m: Mapa, color: number): Mapa => {
    const r = crearMapa(m.w, m.h), w = m.w, h = m.h, d = m.d;
    const lleno = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 127;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!lleno(x, y) && (lleno(x - 1, y) || lleno(x + 1, y) || lleno(x, y - 1) || lleno(x, y + 1))) r.u[y * w + x] = color;
    }
    return r;
  };
}
