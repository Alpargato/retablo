// Hoja de teselas de muestra, dibujada por código: sirve para probar los mapas sin tener arte propio
// y es la que usan los proyectos de ejemplo. Teselas de 16 px en una hoja de 8 × 12: suelos, objetos, interior,
// autoteselas de suelo, de pared y de cascada (algunas animadas) y teselas animadas.
namespace Retablo {
  const T = 16;
  const ruido = (x: number, y: number, s = 0): number => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const C = (hex: string): number => hexAColor(hex);
  /** Pinta una tesela con una función de color por píxel (0 = transparente). */
  const tesela = (m: Mapa, cx: number, cy: number, f: (x: number, y: number) => number, w = 1, h = 1): void => { for (let y = 0; y < T * h; y++) for (let x = 0; x < T * w; x++) { const c = f(x, y); if (c) poner(m, cx * T + x, cy * T + y, c); } };
  const moteado = (base: string, claro: string, oscuro: string, s: number, densidad = 0.12) => (x: number, y: number): number => { const r = ruido(x, y, s); return C(r < densidad ? oscuro : r > 1 - densidad ? claro : base); };
  /**
   * Pinta un bloque de autotesela (2 × 3 teselas): la tesela suelta, la de esquinas interiores y el parche de 2 × 2.
   * `color` recibe la distancia al borde del terreno (0 en el píxel del borde).
   */
  const bloqueAuto = (m: Mapa, bx: number, by: number, color: (d: number, x: number, y: number) => number, alto = 3): void => {
    const pintar = (ox: number, oy: number, w: number, h: number, fuera: (x: number, y: number) => boolean): void => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (fuera(x, y)) continue;
        let d = 9;
        for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (fuera(x + i, y + j)) d = Math.min(d, Math.max(Math.abs(i), Math.abs(j)) + (i && j ? 0.4 : 0) - 1);
        const c = color(Math.max(0, Math.round(d)), ox + x, oy + y); if (c) poner(m, bx * T + ox + x, by * T + oy + y, c);
      }
    };
    const redondo = (w: number, h: number, r: number) => (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= w || y >= h) return true;
      const ex = Math.min(x, w - 1 - x), ey = Math.min(y, h - 1 - y);
      return ex < r && ey < r && Math.hypot(r - ex - 0.5, r - ey - 0.5) > r;
    };
    pintar(0, 0, T, T, redondo(T, T, 5));
    pintar(T, 0, T, T, (x, y) => x >= 0 && y >= 0 && x < T && y < T && Math.hypot(Math.min(x, T - 1 - x) + 0.5, Math.min(y, T - 1 - y) + 0.5) < 3.2);
    if (alto === 3) pintar(0, T, T * 2, T * 2, redondo(T * 2, T * 2, 5));
  };
  /** Crea la hoja de muestra y la añade al proyecto, con sus autoteselas y teselas animadas ya definidas. */
  export const crearHojaDeMuestra = (p: Proyecto): Hoja => {
    const m = crearMapa(T * 8, T * 12);
    const hierba = moteado("#3c9a5c", "#84cf6a", "#22604a", 1);
    // Fila 0: suelos.
    tesela(m, 0, 0, hierba); tesela(m, 1, 0, moteado("#3c9a5c", "#84cf6a", "#22604a", 2, 0.2));
    tesela(m, 2, 0, (x, y) => { const f = [[4, 4, "#fbd480"], [11, 6, "#f4f6f8"], [6, 12, "#e8664f"], [13, 13, "#fbd480"]].find(q => q[0] === x && q[1] === y); return f ? C(f[2] as string) : hierba(x, y); });
    tesela(m, 3, 0, moteado("#c0825a", "#e6b48c", "#8c5236", 3)); tesela(m, 4, 0, moteado("#fbd480", "#fdf1c4", "#f6a15c", 4, 0.08));
    tesela(m, 5, 0, (x, y) => C(x % 8 === 0 || y % 8 === 0 ? "#56607c" : ruido(x, y, 5) < 0.1 ? "#8a94ab" : "#c2cad6"));
    tesela(m, 6, 0, (x, y) => C(y % 4 === 3 ? "#5a3020" : (x + (y >> 2) * 5) % 9 === 0 ? "#8c5236" : "#c0825a"));
    tesela(m, 7, 0, (x, y) => C((x + y * 3) % 11 === 0 && ruido(x, y, 6) > 0.4 ? "#b6ecf6" : ruido(x, y, 7) < 0.15 ? "#1d5088" : "#2f86c8"));
    // Fila 1: objetos pequeños sobre fondo transparente.
    const forma = (dentro: (x: number, y: number) => number) => (x: number, y: number): number => dentro(x, y);
    const borde = "#0c0d16";
    const bola = (cx: number, cy: number, rx: number, ry: number, luz: string, base: string, sombra: string) => (x: number, y: number): number => {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
      if (d > 1) return 0; if (d > 0.72) return C(borde);
      return C(-(nx + ny) > 0.45 ? luz : nx + ny > 0.5 ? sombra : base);
    };
    tesela(m, 0, 1, bola(8, 9, 7, 6, "#84cf6a", "#3c9a5c", "#22604a")); tesela(m, 1, 1, bola(8, 10, 6.5, 5, "#c2cad6", "#8a94ab", "#56607c"));
    tesela(m, 2, 1, forma((x, y) => { for (const [fx, fy, col] of [[4, 6, "#e8664f"], [10, 4, "#fbd480"], [8, 11, "#a665cc"]] as [number, number, string][]) { if (x === fx && y === fy) return C("#fdf1c4"); if (Math.abs(x - fx) + Math.abs(y - fy) === 1) return C(col); if (x === fx && y > fy + 1 && y < fy + 4) return C("#22604a"); } return 0; }));
    tesela(m, 3, 1, forma((x, y) => x >= 4 && x <= 11 && y >= 7 && y <= 13 ? C(x === 4 || x === 11 || y === 13 || y === 7 ? borde : y === 8 ? "#e6b48c" : "#8c5236") : 0));
    tesela(m, 4, 1, forma((x, y) => (x >= 2 && x <= 13 && y >= 2 && y <= 8) ? C(x === 2 || x === 13 || y === 2 || y === 8 ? borde : y === 4 || y === 6 ? "#5a3020" : "#e6b48c") : (x >= 7 && x <= 8 && y > 8 && y <= 14) ? C("#5a3020") : 0));
    tesela(m, 5, 1, forma((x, y) => x >= 2 && x <= 13 && y >= 5 && y <= 14 ? C(x === 2 || x === 13 || y === 5 || y === 14 ? borde : y === 9 ? "#5a3020" : (x === 7 || x === 8) && y >= 8 && y <= 10 ? "#fbd480" : y < 9 ? "#c0825a" : "#8c5236") : 0));
    tesela(m, 6, 1, forma((x, y) => (x % 5 === 2 && y >= 3 && y <= 14) ? C(y === 3 ? "#e6b48c" : "#8c5236") : (y === 6 || y === 11) ? C("#c0825a") : 0));
    tesela(m, 7, 1, bola(8, 9, 5.5, 6.5, "#c0825a", "#8c5236", "#5a3020"));
    // Filas 2 y 3: árbol de 2 × 2 y casa de 3 × 2.
    const copa = bola(16, 13, 15, 12.5, "#84cf6a", "#3c9a5c", "#22604a");
    tesela(m, 0, 2, (x, y) => (x >= 13 && x <= 18 && y >= 22 && y <= 30) ? C(x === 13 || x === 18 || y === 30 ? borde : x < 16 ? "#8c5236" : "#5a3020") : copa(x, y), 2, 2);
    tesela(m, 2, 2, (x, y) => { const d = Math.max(0, 8 - y) * 1.6; if (x < d || x > 47 - d) return 0; return C(x < d + 1 || x > 46 - d || y === 0 ? borde : y === 15 ? "#73263a" : (x + y * 2) % 8 === 0 ? "#73263a" : y < 5 ? "#e8664f" : "#b83a48"); }, 3, 1);
    tesela(m, 2, 3, (x, y) => {
      if (x === 0 || x === 47 || y === 15) return C(borde);
      if (x >= 20 && x <= 27 && y >= 3) return C(x === 20 || x === 27 || y === 3 ? borde : x === 25 && y === 9 ? "#fbd480" : "#8c5236");
      if (((x >= 6 && x <= 13) || (x >= 34 && x <= 41)) && y >= 4 && y <= 10) return C(x === 6 || x === 13 || x === 34 || x === 41 || y === 4 || y === 10 ? borde : y < 7 ? "#b6ecf6" : "#62c4ec");
      return C(y % 5 === 4 ? "#c2cad6" : "#f4f6f8");
    }, 3, 1);
    tesela(m, 5, 2, (x, y) => C(x < 2 || x > 13 ? "#5a3020" : y % 4 === 0 ? "#8c5236" : "#c0825a"));
    tesela(m, 5, 3, (x, y) => C(y % 4 < 2 ? "#8a94ab" : "#56607c"));
    tesela(m, 6, 2, (x, y) => C((y % 8 === 7) || ((x + (y >> 3) * 8) % 16 === 15) ? "#343a52" : ruido(x, y, 9) < 0.12 ? "#56607c" : "#8a94ab"));
    tesela(m, 7, 2, (x, y) => C((y % 8 === 7) || ((x + (y >> 3) * 8) % 16 === 15) ? "#1d1f30" : "#343a52"));
    tesela(m, 6, 3, moteado("#1d1f30", "#343a52", "#0c0d16", 10)); tesela(m, 7, 3, (x, y) => C((x >> 2) % 2 === (y >> 2) % 2 ? "#63388c" : "#33204e"));
    // Fila 4: interior.
    tesela(m, 0, 4, (x, y) => C(x % 8 === 7 || y % 8 === 7 ? "#8c5236" : "#e6b48c")); tesela(m, 1, 4, (x, y) => C((x >> 3) % 2 === (y >> 3) % 2 ? "#f4f6f8" : "#8a94ab"));
    tesela(m, 2, 4, forma((x, y) => x >= 1 && x <= 14 && y >= 4 && y <= 13 ? C(x === 1 || x === 14 || y === 4 || y === 13 ? borde : y < 7 ? "#e6b48c" : "#8c5236") : 0));
    tesela(m, 3, 4, forma((x, y) => x >= 2 && x <= 13 && y >= 1 && y <= 14 ? C(x === 2 || x === 13 || y === 1 || y === 14 ? borde : y < 5 ? "#f4f6f8" : "#b83a48") : 0));
    tesela(m, 4, 4, forma((x, y) => x >= 5 && x <= 10 && y >= 2 && y <= 14 ? C(x === 5 || x === 10 || y === 2 || y === 14 ? borde : y % 4 === 0 ? "#fbd480" : "#5a3020") : 0));
    tesela(m, 5, 4, bola(8, 8, 4, 4, "#fdf1c4", "#fbd480", "#f6a15c"));
    tesela(m, 6, 4, forma((x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 6 ? C(d > 4.5 ? borde : d < 2 ? "#b6ecf6" : "#62c4ec") : 0; }));
    tesela(m, 7, 4, forma((x, y) => (x === 7 || x === 8) && y >= 6 && y <= 14 ? C("#5a3020") : Math.hypot(x - 7.5, y - 4) < 3 ? C(y < 3 ? "#fdf1c4" : "#f6a15c") : 0));
    // Filas 5 a 7: cuatro autoteselas (camino, agua, muro y hierba alta).
    bloqueAuto(m, 0, 5, (d, x, y) => C(d === 0 ? "#8c5236" : ruido(x, y, 11) < 0.1 ? "#c0825a" : ruido(x, y, 12) > 0.93 ? "#fdf1c4" : "#e6b48c"));
    bloqueAuto(m, 2, 5, (d, x, y) => C(d === 0 ? "#b6ecf6" : d === 1 ? "#62c4ec" : (x + y * 3) % 13 === 0 ? "#62c4ec" : "#2f86c8"));
    bloqueAuto(m, 4, 5, (d, x, y) => C(d === 0 ? "#0c0d16" : d === 1 ? "#c2cad6" : (x + y) % 6 === 0 ? "#56607c" : "#8a94ab"));
    bloqueAuto(m, 6, 5, (d, x, y) => C(d === 0 ? "#16352e" : (x * 3 + y) % 5 === 0 ? "#3c9a5c" : "#22604a"));
    // Fila 8: cofre abierto, agua animada (3 cuadros), antorcha (2 cuadros) y flores al viento (2 cuadros).
    tesela(m, 0, 8, forma((x, y) => {
      if (x >= 2 && x <= 13 && y >= 9 && y <= 14) return C(x === 2 || x === 13 || y === 14 || y === 9 ? borde : y === 11 ? "#5a3020" : "#8c5236");
      if (x >= 3 && x <= 12 && y >= 6 && y <= 8) return C(y === 6 || x === 3 || x === 12 ? borde : (x + y) % 3 === 0 ? "#fdf1c4" : "#fbd480");
      if (x >= 2 && x <= 13 && y >= 1 && y <= 5) return C(x === 2 || x === 13 || y === 1 ? borde : y === 5 ? "#5a3020" : "#c0825a");
      return 0;
    }));
    for (let f = 0; f < 3; f++) tesela(m, 1 + f, 8, (x, y) => C(((x + y * 3 + f * 4) % 11 === 0 && ruido(x, y, 6) > 0.35) ? "#b6ecf6" : ((x * 2 + y + f * 5) % 17 === 0) ? "#62c4ec" : ruido(x, y, 7) < 0.15 ? "#1d5088" : "#2f86c8"));
    for (let f = 0; f < 2; f++) tesela(m, 4 + f, 8, forma((x, y) => {
      if ((x === 7 || x === 8) && y >= 8 && y <= 15) return C(y === 15 ? borde : "#5a3020");
      const llama = Math.hypot((x - 7.5) * 1.4, y - (f ? 4.5 : 5)) < (f ? 3.6 : 3.2), centro = Math.hypot((x - 7.5) * 1.6, y - (f ? 5 : 5.5)) < 1.8;
      return llama ? C(centro ? "#fdf1c4" : y < (f ? 3 : 4) ? "#e8664f" : "#f6a15c") : 0;
    }));
    for (let f = 0; f < 2; f++) tesela(m, 6 + f, 8, forma((x, y) => { for (const [fx, fy, col] of [[4, 6, "#e8664f"], [10, 4, "#fbd480"], [8, 11, "#a665cc"]] as [number, number, string][]) { const ox = fx + (f && fy < 10 ? 1 : 0); if (x === ox && y === fy) return C("#fdf1c4"); if (Math.abs(x - ox) + Math.abs(y - fy) === 1) return C(col); if (y > fy + 1 && y <= fy + 4 && x === fx + (f && y < fy + 3 ? 1 : 0)) return C("#22604a"); } return 0; }));
    // Filas 9 y 10, columnas 0 y 1: pared de piedra (autotesela de pared: borde fuera, sillares dentro).
    for (let y = 0; y < T * 2; y++) for (let x = 0; x < T * 2; x++) {
      const borde1 = x < 1 || x > 30 || y > 30, tapa = y < 2, sillar = (y % 6 === 5) || ((x + (Math.floor(y / 6) % 2) * 5) % 10 === 9);
      poner(m, x, 9 * T + y, C(borde1 ? "#0c0d16" : tapa ? (y === 0 ? "#0c0d16" : "#c2cad6") : x < 2 ? "#a7b0c2" : x > 29 || y > 29 ? "#56607c" : sillar ? "#56607c" : ruido(x, y, 21) < 0.1 ? "#a7b0c2" : "#8a94ab"));
    }
    // Filas 9 a 11, columnas 2 y 3: cascada animada (tres cuadros de 2 × 1, uno debajo de otro).
    for (let f = 0; f < 3; f++) for (let y = 0; y < T; y++) for (let x = 0; x < T * 2; x++) {
      const orilla = x < 3 || x > 28, chorro = (x * 7 + Math.floor((y - f * 5 + 48) / 3) * 3) % 9;
      poner(m, (2 * T) + x, (9 + f) * T + y, C(orilla ? (x === 0 || x === 31 ? "#0c0d16" : x < 2 || x > 29 ? "#56607c" : "#8a94ab") : chorro === 0 ? "#f4f6f8" : chorro < 3 ? "#b6ecf6" : chorro < 6 ? "#62c4ec" : "#2f86c8"));
    }
    // Filas 9 a 11, columnas 4 a 7: agua animada (autotesela de suelo con dos cuadros seguidos hacia la derecha).
    for (let f = 0; f < 2; f++) bloqueAuto(m, 4 + f * 2, 9, (d, x, y) => C(d === 0 ? "#b6ecf6" : d === 1 ? "#62c4ec" : (x + y * 3 + f * 6) % 13 === 0 ? "#b6ecf6" : (x * 2 + y + f * 7) % 19 === 0 ? "#62c4ec" : "#2f86c8"));
    const h = crearHoja(p, "Muestra", m, T, T);
    h.autoteselas = [{ id: "camino", nombre: "Camino", x: 0, y: 5 }, { id: "agua", nombre: "Agua", x: 2, y: 5 }, { id: "muro", nombre: "Muro", x: 4, y: 5 }, { id: "hierba_alta", nombre: "Hierba alta", x: 6, y: 5 },
      { id: "pared", nombre: "Pared", x: 0, y: 9, tipo: "pared" }, { id: "cascada", nombre: "Cascada", x: 2, y: 9, tipo: "cascada", cuadros: 3, ms: 140 }, { id: "agua_viva", nombre: "Agua animada", x: 4, y: 9, cuadros: 2, ms: 420 }];
    h.animadas = [{ t: 8 * 8 + 1, cuadros: 3, ms: 320 }, { t: 8 * 8 + 4, cuadros: 2, ms: 180 }, { t: 8 * 8 + 6, cuadros: 2, ms: 520 }];
    return h;
  };
}
