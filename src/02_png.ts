// Códec propio de PNG (deflate e inflate incluidos), base64 y escritor de ZIP.
// Así los píxeles se guardan exactos y los exportadores funcionan igual en el navegador y en node.
namespace Retablo {
  // ---- Sumas de comprobación ----
  const TABLA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  export const crc32 = (datos: Uint8Array, inicio = 0, fin = datos.length): number => {
    let c = 0xffffffff;
    for (let i = inicio; i < fin; i++) c = TABLA_CRC[(c ^ datos[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const adler32 = (datos: Uint8Array): number => {
    let a = 1, b = 0;
    for (let i = 0; i < datos.length; i++) { a = (a + datos[i]) % 65521; b = (b + a) % 65521; }
    return ((b << 16) | a) >>> 0;
  };

  // ---- Deflate (LZ77 con códigos Huffman fijos) ----
  const BASE_LARGO = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const EXTRA_LARGO = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const BASE_DIST = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const EXTRA_DIST = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

  class Bits {
    private bytes: number[] = [];
    private acum = 0;
    private n = 0;
    /** Escribe `cuantos` bits, el menos significativo primero. */
    poner(valor: number, cuantos: number): void {
      this.acum |= valor << this.n; this.n += cuantos;
      while (this.n >= 8) { this.bytes.push(this.acum & 255); this.acum >>>= 8; this.n -= 8; }
    }
    /** Escribe un código Huffman (el bit más significativo primero). */
    codigo(valor: number, cuantos: number): void {
      let inv = 0;
      for (let i = 0; i < cuantos; i++) inv |= ((valor >>> i) & 1) << (cuantos - 1 - i);
      this.poner(inv, cuantos);
    }
    terminar(): Uint8Array { if (this.n > 0) { this.bytes.push(this.acum & 255); this.acum = 0; this.n = 0; } return Uint8Array.from(this.bytes); }
  }
  const literalFijo = (b: Bits, simbolo: number): void => {
    if (simbolo < 144) b.codigo(0x30 + simbolo, 8);
    else if (simbolo < 256) b.codigo(0x190 + simbolo - 144, 9);
    else if (simbolo < 280) b.codigo(simbolo - 256, 7);
    else b.codigo(0xc0 + simbolo - 280, 8);
  };
  /** Comprime con deflate «en crudo» (sin cabecera zlib). */
  export const deflate = (datos: Uint8Array): Uint8Array => {
    const b = new Bits();
    b.poner(1, 1); b.poner(1, 2); // Bloque final, Huffman fijo.
    const n = datos.length, TAM = 1 << 15, MASCARA = TAM - 1;
    const cabeza = new Int32Array(1 << 16).fill(-1), previo = new Int32Array(TAM).fill(-1);
    const clave = (i: number): number => ((datos[i] << 8) ^ (datos[i + 1] << 4) ^ datos[i + 2]) & 0xffff;
    const insertar = (i: number): void => { if (i + 2 < n) { const k = clave(i); previo[i & MASCARA] = cabeza[k]; cabeza[k] = i; } };
    let i = 0;
    while (i < n) {
      let mejorLargo = 0, mejorDist = 0;
      if (i + 2 < n) {
        let candidato = cabeza[clave(i)], intentos = 48;
        const maximo = Math.min(258, n - i);
        while (candidato >= 0 && i - candidato <= TAM - 1 && intentos-- > 0) {
          if (datos[candidato + mejorLargo] === datos[i + mejorLargo]) {
            let l = 0;
            while (l < maximo && datos[candidato + l] === datos[i + l]) l++;
            if (l > mejorLargo) { mejorLargo = l; mejorDist = i - candidato; if (l === maximo) break; }
          }
          const siguiente = previo[candidato & MASCARA];
          if (siguiente >= candidato) break;
          candidato = siguiente;
        }
      }
      if (mejorLargo >= 3) {
        let cl = 28; while (BASE_LARGO[cl] > mejorLargo) cl--;
        literalFijo(b, 257 + cl); if (EXTRA_LARGO[cl]) b.poner(mejorLargo - BASE_LARGO[cl], EXTRA_LARGO[cl]);
        let cd = 29; while (BASE_DIST[cd] > mejorDist) cd--;
        b.codigo(cd, 5); if (EXTRA_DIST[cd]) b.poner(mejorDist - BASE_DIST[cd], EXTRA_DIST[cd]);
        for (let k = 0; k < mejorLargo; k++) insertar(i + k);
        i += mejorLargo;
      } else { literalFijo(b, datos[i]); insertar(i); i++; }
    }
    literalFijo(b, 256);
    return b.terminar();
  };

  // ---- Inflate completo (bloques sin comprimir, fijos y dinámicos) ----
  interface Arbol { cuenta: Uint16Array; simbolo: Uint16Array }
  const crearArbol = (largos: ArrayLike<number>, n: number): Arbol => {
    const cuenta = new Uint16Array(16), simbolo = new Uint16Array(n), inicio = new Uint16Array(16);
    for (let i = 0; i < n; i++) cuenta[largos[i]]++;
    cuenta[0] = 0;
    for (let i = 1; i < 16; i++) inicio[i] = inicio[i - 1] + cuenta[i - 1];
    for (let i = 0; i < n; i++) if (largos[i]) simbolo[inicio[largos[i]]++] = i;
    return { cuenta, simbolo };
  };
  let arbolesFijos: { lit: Arbol; dist: Arbol } | null = null;
  /** Descomprime deflate «en crudo». */
  export const inflate = (datos: Uint8Array, inicio = 0): Uint8Array => {
    let pos = inicio, acum = 0, nbits = 0;
    let salida = new Uint8Array(Math.max(1024, datos.length * 4)), fin = 0;
    const asegurar = (extra: number): void => { if (fin + extra > salida.length) { const s = new Uint8Array(Math.max(salida.length * 2, fin + extra)); s.set(salida); salida = s; } };
    const bits = (cuantos: number): number => {
      while (nbits < cuantos) { if (pos >= datos.length) throw new Error("Datos comprimidos incompletos."); acum |= datos[pos++] << nbits; nbits += 8; }
      const v = acum & ((1 << cuantos) - 1); acum >>>= cuantos; nbits -= cuantos; return v;
    };
    const decodificar = (a: Arbol): number => {
      let codigo = 0, primero = 0, indice = 0;
      for (let largo = 1; largo < 16; largo++) {
        codigo |= bits(1);
        const c = a.cuenta[largo];
        if (codigo - c < primero) return a.simbolo[indice + (codigo - primero)];
        indice += c; primero += c; primero <<= 1; codigo <<= 1;
      }
      throw new Error("Código Huffman no válido.");
    };
    for (;;) {
      const ultimo = bits(1), tipo = bits(2);
      if (tipo === 0) {
        acum = 0; nbits = 0;
        const largo = datos[pos] | (datos[pos + 1] << 8); pos += 4;
        if (pos + largo > datos.length) throw new Error("Bloque sin comprimir incompleto.");
        asegurar(largo); salida.set(datos.subarray(pos, pos + largo), fin); fin += largo; pos += largo;
      } else if (tipo === 1 || tipo === 2) {
        let lit: Arbol, dist: Arbol;
        if (tipo === 1) {
          if (!arbolesFijos) {
            const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288);
            arbolesFijos = { lit: crearArbol(l, 288), dist: crearArbol(new Uint8Array(30).fill(5), 30) };
          }
          lit = arbolesFijos.lit; dist = arbolesFijos.dist;
        } else {
          const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4;
          const orden = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
          const lc = new Uint8Array(19);
          for (let i = 0; i < nc; i++) lc[orden[i]] = bits(3);
          const arbolLargos = crearArbol(lc, 19), largos = new Uint8Array(nl + nd);
          for (let i = 0; i < nl + nd;) {
            const s = decodificar(arbolLargos);
            if (s < 16) largos[i++] = s;
            else {
              let rep = 0, valor = 0;
              if (s === 16) { if (i === 0) throw new Error("Repetición sin valor previo."); valor = largos[i - 1]; rep = 3 + bits(2); }
              else if (s === 17) rep = 3 + bits(3);
              else rep = 11 + bits(7);
              if (i + rep > nl + nd) throw new Error("Demasiadas longitudes de código.");
              while (rep--) largos[i++] = valor;
            }
          }
          lit = crearArbol(largos.subarray(0, nl), nl); dist = crearArbol(largos.subarray(nl), nd);
        }
        for (;;) {
          const s = decodificar(lit);
          if (s < 256) { asegurar(1); salida[fin++] = s; }
          else if (s === 256) break;
          else {
            const cl = s - 257; if (cl > 28) throw new Error("Longitud no válida.");
            const largo = BASE_LARGO[cl] + bits(EXTRA_LARGO[cl]);
            const cd = decodificar(dist); if (cd > 29) throw new Error("Distancia no válida.");
            const d = BASE_DIST[cd] + bits(EXTRA_DIST[cd]);
            if (d > fin) throw new Error("Distancia fuera de los datos.");
            asegurar(largo);
            for (let k = 0; k < largo; k++) { salida[fin] = salida[fin - d]; fin++; }
          }
        }
      } else throw new Error("Tipo de bloque no válido.");
      if (ultimo) break;
    }
    return salida.slice(0, fin);
  };

  // ---- PNG ----
  const FIRMA_PNG = [137, 80, 78, 71, 13, 10, 26, 10];
  const u32 = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const trozo = (tipo: string, datos: Uint8Array): Uint8Array => {
    const r = new Uint8Array(12 + datos.length);
    r.set(u32(datos.length), 0);
    for (let i = 0; i < 4; i++) r[4 + i] = tipo.charCodeAt(i);
    r.set(datos, 8);
    r.set(u32(crc32(r, 4, 8 + datos.length)), 8 + datos.length);
    return r;
  };
  export const unirBytes = (partes: Uint8Array[]): Uint8Array => {
    const r = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
    let o = 0; for (const p of partes) { r.set(p, o); o += p.length; }
    return r;
  };
  /** Codifica un mapa como PNG RGBA de 8 bits. */
  export const codificarPng = (m: Mapa): Uint8Array => {
    const fila = m.w * 4 + 1, crudo = new Uint8Array(fila * m.h);
    for (let y = 0; y < m.h; y++) crudo.set(m.d.subarray(y * m.w * 4, (y + 1) * m.w * 4), y * fila + 1);
    const comprimido = deflate(crudo), z = new Uint8Array(comprimido.length + 6);
    z[0] = 0x78; z[1] = 0x01; z.set(comprimido, 2); z.set(u32(adler32(crudo)), comprimido.length + 2);
    const cabecera = Uint8Array.from([...u32(m.w), ...u32(m.h), 8, 6, 0, 0, 0]);
    return unirBytes([Uint8Array.from(FIRMA_PNG), trozo("IHDR", cabecera), trozo("IDAT", z), trozo("IEND", new Uint8Array(0))]);
  };
  /** Decodifica un PNG no entrelazado de cualquier tipo de color. Lanza un error si no puede. */
  export const decodificarPng = (png: Uint8Array): Mapa => {
    for (let i = 0; i < 8; i++) if (png[i] !== FIRMA_PNG[i]) throw new Error("El archivo no es un PNG.");
    const l32 = (o: number): number => ((png[o] << 24) | (png[o + 1] << 16) | (png[o + 2] << 8) | png[o + 3]) >>> 0;
    let w = 0, h = 0, profundidad = 8, tipo = 6, entrelazado = 0;
    let paleta: Uint8Array | null = null, trns: Uint8Array | null = null;
    const idat: Uint8Array[] = [];
    for (let o = 8; o + 8 <= png.length;) {
      const largo = l32(o), nombre = String.fromCharCode(png[o + 4], png[o + 5], png[o + 6], png[o + 7]), datos = png.subarray(o + 8, o + 8 + largo);
      if (nombre === "IHDR") { w = l32(o + 8); h = l32(o + 12); profundidad = png[o + 16]; tipo = png[o + 17]; entrelazado = png[o + 20]; }
      else if (nombre === "PLTE") paleta = datos;
      else if (nombre === "tRNS") trns = datos;
      else if (nombre === "IDAT") idat.push(datos);
      else if (nombre === "IEND") break;
      o += 12 + largo;
    }
    if (!w || !h || !idat.length) throw new Error("PNG sin datos de imagen.");
    if (entrelazado) throw new Error("PNG entrelazado.");
    const canales = [1, 0, 3, 1, 2, 0, 4][tipo];
    if (!canales) throw new Error("Tipo de color PNG desconocido.");
    const z = unirBytes(idat), crudo = inflate(z, 2);
    const bitsPixel = canales * profundidad, bpp = Math.max(1, bitsPixel >> 3), ancho = Math.ceil(w * bitsPixel / 8);
    if (crudo.length < (ancho + 1) * h) throw new Error("PNG incompleto.");
    const img = new Uint8Array(ancho * h);
    for (let y = 0; y < h; y++) {
      const filtro = crudo[y * (ancho + 1)], e = y * (ancho + 1) + 1, s = y * ancho;
      for (let x = 0; x < ancho; x++) {
        const a = x >= bpp ? img[s + x - bpp] : 0, b = y > 0 ? img[s + x - ancho] : 0, c = x >= bpp && y > 0 ? img[s + x - ancho - bpp] : 0;
        let v = crudo[e + x];
        if (filtro === 1) v += a;
        else if (filtro === 2) v += b;
        else if (filtro === 3) v += (a + b) >> 1;
        else if (filtro === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        else if (filtro !== 0) throw new Error("Filtro PNG desconocido.");
        img[s + x] = v & 255;
      }
    }
    const m = crearMapa(w, h), d = m.d;
    const muestra = (y: number, indice: number): number => {
      // Valor de la muestra n.º `indice` de la fila, reducido a 8 bits.
      if (profundidad === 8) return img[y * ancho + indice];
      if (profundidad === 16) return img[y * ancho + indice * 2];
      const bit = indice * profundidad, v = (img[y * ancho + (bit >> 3)] >> (8 - profundidad - (bit & 7))) & ((1 << profundidad) - 1);
      return tipo === 3 ? v : Math.round(v * 255 / ((1 << profundidad) - 1));
    };
    const crudo16 = (y: number, indice: number): number => profundidad === 16 ? (img[y * ancho + indice * 2] << 8) | img[y * ancho + indice * 2 + 1] : -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (tipo === 6) { d[o] = muestra(y, x * 4); d[o + 1] = muestra(y, x * 4 + 1); d[o + 2] = muestra(y, x * 4 + 2); d[o + 3] = muestra(y, x * 4 + 3); }
      else if (tipo === 2) {
        d[o] = muestra(y, x * 3); d[o + 1] = muestra(y, x * 3 + 1); d[o + 2] = muestra(y, x * 3 + 2); d[o + 3] = 255;
        if (trns && trns.length >= 6) {
          const igual = profundidad === 16
            ? crudo16(y, x * 3) === ((trns[0] << 8) | trns[1]) && crudo16(y, x * 3 + 1) === ((trns[2] << 8) | trns[3]) && crudo16(y, x * 3 + 2) === ((trns[4] << 8) | trns[5])
            : d[o] === trns[1] && d[o + 1] === trns[3] && d[o + 2] === trns[5];
          if (igual) d[o + 3] = 0;
        }
      } else if (tipo === 0) {
        const v = muestra(y, x); d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
        if (trns && trns.length >= 2) {
          const clave = (trns[0] << 8) | trns[1];
          const bruto = profundidad === 16 ? crudo16(y, x) : profundidad === 8 ? v : (img[y * ancho + ((x * profundidad) >> 3)] >> (8 - profundidad - ((x * profundidad) & 7))) & ((1 << profundidad) - 1);
          if (bruto === clave) d[o + 3] = 0;
        }
      } else if (tipo === 4) { const v = muestra(y, x * 2); d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = muestra(y, x * 2 + 1); }
      else {
        const i = muestra(y, x);
        if (!paleta || i * 3 + 2 >= paleta.length) throw new Error("Índice de paleta PNG fuera de rango.");
        d[o] = paleta[i * 3]; d[o + 1] = paleta[i * 3 + 1]; d[o + 2] = paleta[i * 3 + 2]; d[o + 3] = trns && i < trns.length ? trns[i] : 255;
      }
    }
    return m;
  };

  // ---- Base64 y URL de datos ----
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  export const aBase64 = (bytes: Uint8Array): string => {
    const partes: string[] = [];
    let s = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < bytes.length ? B64[c & 63] : "=");
      if (s.length > 8192) { partes.push(s); s = ""; }
    }
    partes.push(s);
    return partes.join("");
  };
  const INV_B64 = (() => { const t = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) t[B64.charCodeAt(i)] = i; return t; })();
  export const deBase64 = (texto: string): Uint8Array => {
    const limpio = texto.replace(/[^A-Za-z0-9+/]/g, ""), n = Math.floor(limpio.length * 3 / 4), r = new Uint8Array(n);
    let o = 0;
    for (let i = 0; i < limpio.length; i += 4) {
      const a = INV_B64[limpio.charCodeAt(i)], b = INV_B64[limpio.charCodeAt(i + 1)] ?? 0, c = INV_B64[limpio.charCodeAt(i + 2)], d = INV_B64[limpio.charCodeAt(i + 3)];
      if (o < n) r[o++] = (a << 2) | (b >> 4);
      if (o < n && c !== undefined && c >= 0) r[o++] = ((b & 15) << 4) | (c >> 2);
      if (o < n && d !== undefined && d >= 0) r[o++] = ((c & 3) << 6) | d;
    }
    return r.subarray(0, o);
  };
  export const PREFIJO_PNG = "data:image/png;base64,";
  export const mapaAUrl = (m: Mapa): string => PREFIJO_PNG + aBase64(codificarPng(m));
  /** Decodifica una URL de datos PNG. Devuelve null si no lo es o está dañada. */
  export const urlAMapa = (url: unknown): Mapa | null => {
    if (typeof url !== "string" || !url.startsWith(PREFIJO_PNG)) return null;
    try { return decodificarPng(deBase64(url.slice(PREFIJO_PNG.length))); } catch { return null; }
  };

  // ---- Texto y ZIP ----
  export const textoABytes = (texto: string): Uint8Array => new TextEncoder().encode(texto);
  export const bytesATexto = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
  export interface Archivo { ruta: string; bytes: Uint8Array }
  /** Empaqueta archivos en un ZIP (deflate). Las rutas usan «/» y UTF-8. */
  export const crearZip = (archivos: Archivo[]): Uint8Array => {
    const partes: Uint8Array[] = [], central: Uint8Array[] = [];
    let desplazamiento = 0;
    const le16 = (v: number): number[] => [v & 255, (v >>> 8) & 255], le32 = (v: number): number[] => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const a of archivos) {
      const nombre = textoABytes(a.ruta), comprimido = deflate(a.bytes), usar = comprimido.length < a.bytes.length;
      const cuerpo = usar ? comprimido : a.bytes, crc = crc32(a.bytes);
      const comun = [...le16(20), ...le16(0x0800), ...le16(usar ? 8 : 0), ...le16(0), ...le16(0x21), ...le32(crc), ...le32(cuerpo.length), ...le32(a.bytes.length), ...le16(nombre.length), ...le16(0)];
      const local = Uint8Array.from([0x50, 0x4b, 3, 4, ...comun]);
      partes.push(local, nombre, cuerpo);
      central.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...le16(20), ...comun, ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(desplazamiento)]), nombre);
      desplazamiento += local.length + nombre.length + cuerpo.length;
    }
    const tamCentral = central.reduce((s, p) => s + p.length, 0);
    const fin = Uint8Array.from([0x50, 0x4b, 5, 6, ...le16(0), ...le16(0), ...le16(archivos.length), ...le16(archivos.length), ...le32(tamCentral), ...le32(desplazamiento), ...le16(0)]);
    return unirBytes([...partes, ...central, fin]);
  };
}
