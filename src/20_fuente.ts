// Fuente de píxel propia: un mapa de bits con el alfabeto español e inglés completo (tildes, ñ, ü, ¿ y ¡),
// igual en todos los equipos porque no depende de las fuentes del sistema. También maqueta los mensajes
// del juego con sus códigos (colores, pausas e iconos) y los parte en páginas. No toca el DOM.
namespace Retablo {
  /** Filas de cada letra: desde lo alto de las mayúsculas (fila 0) hasta el fondo de los rabos (fila 8); la línea base va tras la fila 6. */
  const GLIFOS: Record<string, string> = {"A": ".###.|#...#|#...#|#####|#...#|#...#|#...#", "B": "####.|#...#|#...#|####.|#...#|#...#|####.", "C": ".###.|#...#|#....|#....|#....|#...#|.###.", "D": "####.|#...#|#...#|#...#|#...#|#...#|####.", "E": "#####|#....|#....|####.|#....|#....|#####", "F": "#####|#....|#....|####.|#....|#....|#....", "G": ".###.|#...#|#....|#.###|#...#|#...#|.####", "H": "#...#|#...#|#...#|#####|#...#|#...#|#...#", "I": "###|.#.|.#.|.#.|.#.|.#.|###", "J": "..###|...#.|...#.|...#.|#..#.|#..#.|.##..", "K": "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#", "L": "#....|#....|#....|#....|#....|#....|#####", "M": "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#", "N": "#...#|##..#|#.#.#|#..##|#...#|#...#|#...#", "O": ".###.|#...#|#...#|#...#|#...#|#...#|.###.", "P": "####.|#...#|#...#|####.|#....|#....|#....", "Q": ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#", "R": "####.|#...#|#...#|####.|#.#..|#..#.|#...#", "S": ".####|#....|#....|.###.|....#|....#|####.", "T": "#####|..#..|..#..|..#..|..#..|..#..|..#..", "U": "#...#|#...#|#...#|#...#|#...#|#...#|.###.", "V": "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..", "W": "#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.", "X": "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#", "Y": "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..", "Z": "#####|....#|...#.|..#..|.#...|#....|#####", "a": "....|....|.##.|...#|.###|#..#|.###", "b": "#...|#...|###.|#..#|#..#|#..#|###.", "c": "...|...|.##|#..|#..|#..|.##", "d": "...#|...#|.###|#..#|#..#|#..#|.###", "e": "....|....|.##.|#..#|####|#...|.###", "f": ".##|#..|###|#..|#..|#..|#..", "g": "....|....|.###|#..#|#..#|#..#|.###|...#|.##.", "h": "#...|#...|###.|#..#|#..#|#..#|#..#", "i": "#|.|#|#|#|#|#", "ı": ".|.|#|#|#|#|#", "j": "..#|...|..#|..#|..#|..#|..#|#.#|.#.", "ȷ": "...|...|..#|..#|..#|..#|..#|#.#|.#.", "k": "#...|#...|#..#|#.#.|##..|#.#.|#..#", "l": "#.|#.|#.|#.|#.|#.|.#", "m": ".....|.....|####.|#.#.#|#.#.#|#.#.#|#.#.#", "n": "....|....|###.|#..#|#..#|#..#|#..#", "o": "....|....|.##.|#..#|#..#|#..#|.##.", "p": "....|....|###.|#..#|#..#|#..#|###.|#...|#...", "q": "....|....|.###|#..#|#..#|#..#|.###|...#|...#", "r": "...|...|#.#|##.|#..|#..|#..", "s": "....|....|.###|#...|.##.|...#|###.", "t": ".#.|.#.|###|.#.|.#.|.#.|..#", "u": "....|....|#..#|#..#|#..#|#..#|.###", "v": ".....|.....|#...#|#...#|.#.#.|.#.#.|..#..", "w": ".....|.....|#...#|#...#|#.#.#|#.#.#|.#.#.", "x": "....|....|#..#|#..#|.##.|#..#|#..#", "y": "....|....|#..#|#..#|#..#|#..#|.###|...#|.##.", "z": "....|....|####|...#|.##.|#...|####", "0": ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.", "1": ".#.|##.|.#.|.#.|.#.|.#.|###", "2": ".###.|#...#|....#|...#.|..#..|.#...|#####", "3": "####.|....#|....#|.###.|....#|....#|####.", "4": "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.", "5": "#####|#....|####.|....#|....#|#...#|.###.", "6": ".###.|#....|#....|####.|#...#|#...#|.###.", "7": "#####|....#|...#.|..#..|.#...|.#...|.#...", "8": ".###.|#...#|#...#|.###.|#...#|#...#|.###.", "9": ".###.|#...#|#...#|.####|....#|....#|.###.", "!": "#|#|#|#|#|.|#", "\"": "#.#|#.#", "#": ".....|.#.#.|#####|.#.#.|#####|.#.#.", "$": "..#..|.####|#.#..|.###.|..#.#|####.|..#..", "%": "##..#|##.#.|...#.|..#..|.#...|.#.##|#..##", "&": ".##..|#..#.|.##..|.#...|#.#.#|#..#.|.##.#", "'": "#|#", "(": ".#|#.|#.|#.|#.|#.|.#", ")": "#.|.#|.#|.#|.#|.#|#.", "*": "...|#.#|.#.|#.#", "+": "...|...|.#.|###|.#.", ",": "..|..|..|..|..|..|.#|#.", "-": "...|...|...|###", ".": ".|.|.|.|.|.|#", "/": "..#|..#|.#.|.#.|.#.|#..|#..", ":": ".|.|#|.|.|#", ";": "..|..|.#|..|..|.#|.#|#.", "<": "...|..#|.#.|#..|.#.|..#", "=": "...|...|###|...|###", ">": "...|#..|.#.|..#|.#.|#..", "?": ".###.|#...#|....#|...#.|..#..|.....|..#..", "@": ".###.|#...#|#.###|#.#.#|#.###|#....|.###.", "[": "##|#.|#.|#.|#.|#.|##", "\\": "#..|#..|.#.|.#.|.#.|..#|..#", "]": "##|.#|.#|.#|.#|.#|##", "^": ".#.|#.#", "_": "....|....|....|....|....|....|....|####", "`": "#.|.#", "{": ".##|.#.|.#.|#..|.#.|.#.|.##", "|": "#|#|#|#|#|#|#|#", "}": "##.|.#.|.#.|..#|.#.|.#.|##.", "~": ".....|.....|.#...|#.#.#|...#.", "¡": ".|.|#|.|#|#|#|#|#", "¿": ".....|.....|..#..|.....|..#..|.#...|#....|#...#|.###.", "«": "....|....|.#.#|#.#.|.#.#", "»": "....|....|#.#.|.#.#|#.#.", "—": ".....|.....|.....|#####", "–": "....|....|....|####", "…": ".....|.....|.....|.....|.....|.....|#.#.#", "°": ".#.|#.#|.#.", "·": ".|.|.|#", "×": "...|...|#.#|.#.|#.#", "▶": "#...|##..|###.|####|###.|##..|#...", "◀": "...#|..##|.###|####|.###|..##|...#", "▲": ".......|.......|...#...|..###..|.#####.|#######", "▼": ".......|.......|#######|.#####.|..###..|...#...", "●": ".....|.....|.###.|#####|#####|#####|.###.", "♥": ".....|.##.##.|#######|#######|.#####.|..###..|...#...", "★": "..#..|..#..|#####|.###.|.#.#.|#...#", "→": ".....|.....|...#.|#####|...#.", "←": ".....|.....|.#...|#####|.#..."};
  /** Marcas que se ponen encima (o debajo) de una letra: tilde, grave, circunflejo, virgulilla, diéresis y cedilla. */
  const MARCAS: Record<string, { filas: string[]; abajo?: boolean }> = {
    "\u0301": { filas: [".#", "#."] }, "\u0300": { filas: ["#.", ".#"] }, "\u0302": { filas: [".#.", "#.#"] }, "\u0303": { filas: [".#.#", "#.#."] },
    "\u0308": { filas: ["#.#"] }, "\u030a": { filas: [".#.", "#.#"] }, "\u0327": { filas: [".#.", "##."], abajo: true }
  };
  /** Alto de una línea de la fuente sin ampliar (2 filas para las tildes de las mayúsculas, 7 de letra y 2 de rabos) y separación entre líneas. */
  export const ALTO_FUENTE = 11, INTERLINEA = 12;
  interface Glifo { w: number; px: [number, number][] }
  const memoriaGlifos = new Map<string, Glifo>();
  const filasDe = (s: string): string[] => s.split("|");
  const crearGlifo = (base: string, marcas: string[]): Glifo => {
    const g = GLIFOS[base] ?? GLIFOS["?"], filas = filasDe(g), w = Math.max(1, ...filas.map(f => f.length)), px: [number, number][] = [];
    filas.forEach((f, y) => { for (let x = 0; x < f.length; x++) if (f[x] === "#") px.push([x, y + 2]); });
    const arriba = Math.max(0, filas.findIndex(f => f.includes("#")));
    for (const m of marcas) {
      const d = MARCAS[m]; if (!d) continue;
      const mw = Math.max(...d.filas.map(f => f.length)), ox = Math.floor((w - mw + 1) / 2), oy = d.abajo ? 7 + 2 : arriba + 2 - d.filas.length - (d.filas.length === 1 ? 1 : 0);
      d.filas.forEach((f, y) => { for (let x = 0; x < f.length; x++) if (f[x] === "#") px.push([ox + x, oy + y]); });
    }
    return { w: Math.max(w, ...px.map(p => p[0] + 1)), px };
  };
  /** Letra ya preparada. Las letras con tilde se componen de la letra base y su marca (la i y la j pierden el punto). */
  const glifoDe = (c: string): Glifo => {
    let g = memoriaGlifos.get(c);
    if (!g) {
      if (c === " " || c === "\t") g = { w: 3, px: [] };
      else if (GLIFOS[c]) g = crearGlifo(c, []);
      else {
        const d = c.normalize("NFD"), base = d[0], marcas = [...d.slice(1)];
        const comillas: Record<string, string> = { "\u201c": "\"", "\u201d": "\"", "\u2018": "'", "\u2019": "'", "\u00a0": " ", "\u2022": "\u00b7", "\u23ce": "\u2190", "\u2713": "\u00d7" };
        if (comillas[c]) g = glifoDe(comillas[c]);
        else if (marcas.length && GLIFOS[base]) g = crearGlifo(base === "i" ? "\u0131" : base === "j" ? "\u0237" : base, marcas);
        else g = crearGlifo("?", []);
      }
      memoriaGlifos.set(c, g);
    }
    return g;
  };
  /** Ancho en píxeles de una letra (sin la separación de un píxel que la sigue). */
  export const anchoDeLetra = (c: string): number => glifoDe(c).w;
  /** Ancho de un texto de una línea con la fuente de píxel, ampliado `escala` veces. */
  export const anchoTextoPixel = (t: string, escala = 1): number => { let w = 0; for (const c of t) w += glifoDe(c).w + 1; return Math.max(0, w - 1) * escala; };
  /** Dibuja una letra en un mapa de píxeles con su esquina superior izquierda en (x, y). */
  export const dibujarLetra = (dst: Mapa, c: string, x: number, y: number, color: number, escala = 1): number => {
    const g = glifoDe(c);
    for (const [px, py] of g.px) for (let j = 0; j < escala; j++) for (let i = 0; i < escala; i++) { const tx = x + px * escala + i, ty = y + py * escala + j; if (tx >= 0 && ty >= 0 && tx < dst.w && ty < dst.h) mezclarPixel(dst, ty * dst.w + tx, color); }
    return (g.w + 1) * escala;
  };
  /** Dibuja un texto de una línea. Devuelve el ancho ocupado. */
  export const dibujarTextoPixel = (dst: Mapa, t: string, x: number, y: number, color: number, escala = 1, sombra = 0): number => {
    let cx = x;
    if (sombra) { let sx = x + escala; for (const c of t) sx += dibujarLetra(dst, c, sx, y + escala, sombra, escala); }
    for (const c of t) cx += dibujarLetra(dst, c, cx, y, color, escala);
    return cx - x;
  };
  /** Texto suelto en un mapa nuevo, del tamaño justo (alto de una línea). */
  export const mapaDeTexto = (t: string, color: number, escala = 1, sombra = 0): Mapa => {
    const m = crearMapa(Math.max(1, anchoTextoPixel(t, escala) + (sombra ? escala : 0)), ALTO_FUENTE * escala + (sombra ? escala : 0));
    dibujarTextoPixel(m, t, 0, 0, color, escala, sombra); return m;
  };

  // ---- Iconos dentro del texto ----
  const COLORES_ICONO: Record<string, string> = { k: "#1d1f30", r: "#e8664f", R: "#b83a48", y: "#fbd480", Y: "#f6a15c", w: "#ffffff", g: "#c2cad6", G: "#8a94ab", b: "#62c4ec", B: "#2f86c8", m: "#8c5236", v: "#84cf6a", V: "#3c9a5c" };
  /** Iconos de \\I[n]: 1 corazón, 2 estrella, 3 moneda, 4 espada, 5 escudo, 6 poción, 7 llave, 8 gema, 9 hoja, 10 rayo. */
  export const ICONOS_TEXTO: string[] = [
    ".kk.kk.|kwrkrrk|krrrrrk|kRrrrRk|.kRrRk.|..kRk..|...k...",
    "...k...|..kyk..|kkywykk|.kyyyk.|.kyYyk.|kyYkYyk|kk...kk",
    ".kkkkk.|kyyyyYk|kywyyYk|kyyyyYk|kyyyyYk|kYyyYYk|.kkkkk.",
    ".....kk|....kgk|...kgk.|k.kgk..|kkGk...|.kmk...|k.kk...",
    "kkkkkkk|kBbbbBk|kBbwbBk|kBbbbBk|.kBbBk.|..kBk..|...k...",
    "..kkk..|...k...|..kgk..|.krrrk.|krrwrRk|krrrrRk|.kkkkk.",
    ".kkk...|kyYyk..|kY.Yk..|kyYykkk|.kkkyYk|....kYk|.....k.",
    ".kkkkk.|kbwbbBk|kbbbbBk|.kbbBk.|.kbbBk.|..kBk..|...k...",
    "....kk.|..kkvk.|.kvvVk.|kvvVk..|kvVk...|.kk....|k......",
    "...kkk.|..kyyk.|.kyyk..|kyyyyk.|..kyk..|.kyk...|.kk...."
  ];
  export const dibujarIcono = (dst: Mapa, n: number, x: number, y: number, escala = 1): number => {
    const d = ICONOS_TEXTO[n - 1]; if (!d) return 0;
    filasDe(d).forEach((f, py) => { for (let px = 0; px < f.length; px++) { const k = COLORES_ICONO[f[px]]; if (!k) continue; const c = hexAColor(k); for (let j = 0; j < escala; j++) for (let i = 0; i < escala; i++) { const tx = x + px * escala + i, ty = y + (py + 3) * escala + j; if (tx >= 0 && ty >= 0 && tx < dst.w && ty < dst.h) dst.u[ty * dst.w + tx] = c; } } });
    return 8 * escala;
  };
  /** Atlas blanco de la fuente y de los iconos, para dibujar los mensajes fuera del navegador (Godot los tiñe al pintar). */
  export const atlasDeFuente = (): { imagen: Mapa; glifos: Record<string, { x: number; y: number; w: number }>; iconos: { x: number; y: number; w: number; h: number }[] } => {
    const letras = [...new Set([..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÁÉÍÓÚÜÑáéíóúüñ¿¡.,;:!?\"'()[]{}+-*/=<>@#$%&_|\\…—–«»°·▶◀▲▼●♥★→← "])];
    const maxW = 256, glifos: Record<string, { x: number; y: number; w: number }> = {}, iconos: { x: number; y: number; w: number; h: number }[] = [];
    let x = 0, y = 0, ancho = 1;
    const hueco = (w: number): { x: number; y: number } => { if (x > 0 && x + w > maxW) { x = 0; y += ALTO_FUENTE; } const p = { x, y }; x += w + 1; ancho = Math.max(ancho, x); return p; };
    for (const c of letras) { const w = Math.max(1, anchoDeLetra(c)), p = hueco(w); glifos[c] = { ...p, w }; }
    for (let n = 0; n < ICONOS_TEXTO.length; n++) iconos.push({ ...hueco(8), w: 8, h: ALTO_FUENTE });
    const imagen = crearMapa(Math.max(1, ancho), y + ALTO_FUENTE), blanco = hexAColor("#ffffff");
    for (const [c, p] of Object.entries(glifos)) if (c !== " ") dibujarLetra(imagen, c, p.x, p.y, blanco);
    iconos.forEach((ic, i) => dibujarIcono(imagen, i + 1, ic.x, ic.y));
    return { imagen, glifos, iconos };
  };

  // ---- Mensajes con códigos ----
  /** Colores de \\C[n]: 0 es el color del texto del diálogo. También vale \\C[#rrggbb]. */
  export const COLORES_TEXTO = ["", "#ff8a7a", "#7fd6a0", "#62c4ec", "#fbd480", "#c79bff", "#f6a15c", "#8a94ab", "#ffffff", "#ff5d73"];
  /** Un trozo de mensaje: una letra (con su color, o "" si es el del texto), un icono, una pausa en fotogramas o un salto de línea. */
  export type TrozoDeTexto = { c: string; color: string } | { icono: number } | { pausa: number } | { salto: true };
  /** Lee los códigos de un mensaje: \\C[n] color, \\I[n] icono, \\. pausa corta, \\| pausa de un segundo y \\W[n] espera n fotogramas. */
  export const leerCodigos = (t: string): TrozoDeTexto[] => {
    const r: TrozoDeTexto[] = []; let color = "";
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === "\n") { r.push({ salto: true }); continue; }
      if (c === "\\" && i + 1 < t.length) {
        const sig = t[i + 1], arg = /^\[([^\]]*)\]/.exec(t.slice(i + 2));
        if (sig === ".") { r.push({ pausa: 15 }); i++; continue; }
        if (sig === "|") { r.push({ pausa: 60 }); i++; continue; }
        if ((sig === "C" || sig === "c") && arg) { const v = arg[1]; color = /^#[0-9a-f]{6}$/i.test(v) ? v : COLORES_TEXTO[limitar(Math.round(Number(v) || 0), 0, COLORES_TEXTO.length - 1)]; i += 1 + arg[0].length; continue; }
        if ((sig === "I" || sig === "i") && arg) { const n = Math.round(Number(arg[1]) || 0); if (ICONOS_TEXTO[n - 1]) r.push({ icono: n }); i += 1 + arg[0].length; continue; }
        if ((sig === "W" || sig === "w") && arg) { r.push({ pausa: limitar(Math.round(Number(arg[1]) || 0), 0, 600) }); i += 1 + arg[0].length; continue; }
        if (sig === "\\") { r.push({ c: "\\", color }); i++; continue; }
      }
      r.push({ c, color });
    }
    return r;
  };
  /** Quita los códigos de formato y deja solo el texto que se lee. */
  export const textoSinCodigos = (t: string): string => leerCodigos(t).map(x => "c" in x ? x.c : "icono" in x ? "\u25cf" : "salto" in x ? "\n" : "").join("");
  const anchoTrozo = (x: TrozoDeTexto, escala: number): number => "c" in x ? (glifoDe(x.c).w + 1) * escala : "icono" in x ? 9 * escala : 0;
  /** Parte los trozos en líneas que quepan en `ancho` (cortando por los espacios). */
  export const maquetarTexto = (trozos: TrozoDeTexto[], ancho: number, escala = 1): TrozoDeTexto[][] => {
    const lineas: TrozoDeTexto[][] = []; let linea: TrozoDeTexto[] = [], w = 0, palabra: TrozoDeTexto[] = [], wp = 0;
    const cerrarPalabra = (): void => {
      if (w + wp > ancho && linea.length) { while (linea.length && "c" in linea[linea.length - 1] && (linea[linea.length - 1] as { c: string }).c === " ") linea.pop(); lineas.push(linea); linea = []; w = 0; }
      linea.push(...palabra); w += wp; palabra = []; wp = 0;
    };
    for (const x of trozos) {
      if ("salto" in x) { cerrarPalabra(); lineas.push(linea); linea = []; w = 0; continue; }
      palabra.push(x); wp += anchoTrozo(x, escala);
      if ("c" in x && x.c === " ") cerrarPalabra();
    }
    cerrarPalabra(); lineas.push(linea);
    return lineas;
  };
  /** Cuántas letras e iconos se ven en una página (las pausas no cuentan). */
  export const letrasDe = (lineas: TrozoDeTexto[][]): number => lineas.reduce((s, l) => s + l.filter(x => "c" in x || "icono" in x).length, 0);
  /** Pausa que hay justo antes de la letra número `n` de la página (0 si no hay). */
  export const pausaAntesDe = (lineas: TrozoDeTexto[][], n: number): number => {
    let k = 0, pausa = 0;
    for (const l of lineas) for (const x of l) { if ("pausa" in x) { pausa += x.pausa; continue; } if (k === n) return pausa; k++; pausa = 0; }
    return k === n ? pausa : 0;
  };
  /** Dibuja líneas maquetadas: solo las primeras `visibles` letras. `color` es el del texto. */
  export const dibujarLineas = (dst: Mapa, lineas: TrozoDeTexto[][], x: number, y: number, color: number, escala: number, visibles = Infinity, paso = INTERLINEA): void => {
    let quedan = visibles;
    lineas.forEach((l, i) => {
      let cx = x;
      for (const t of l) {
        if ("pausa" in t || "salto" in t) continue;
        if (quedan <= 0) return;
        quedan--;
        if ("icono" in t) cx += dibujarIcono(dst, t.icono, cx, y + i * paso * escala, escala) + escala;
        else cx += dibujarLetra(dst, t.c, cx, y + i * paso * escala, t.color ? hexAColor(t.color, color) : color, escala);
      }
    });
  };
}
