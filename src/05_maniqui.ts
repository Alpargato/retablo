// Generador del personaje de partida: esqueleto, piezas del maniquí por capas y arte de las armas.
// Todo se dibuja con las rampas de la paleta del personaje, con luz arriba a la izquierda.
namespace Retablo {
  export type Proporcion = "chibi" | "media" | "alta";
  export type Peinado = "corto" | "melena" | "coleta" | "cresta" | "calvo";
  export interface OpcionesManiqui {
    id: string; nombre: string;
    w: number; h: number; alto: number;
    proporcion: Proporcion; peinado: Peinado;
    mangas: "sin" | "cortas" | "largas"; pantalon: "corto" | "largo";
    arma: string;
    rampas?: Partial<Record<string, string[]>>;
  }
  export const ARMAS = ["espada", "katana", "rifle", "pistola", "canon", "punos", "baston", "lanzar", "apoyo"] as const;
  export const RAMPAS_BASE: Rampa[] = [
    { id: "piel", nombre: "Piel", colores: ["#f8d6b4", "#e2a986", "#b0726a"] },
    { id: "pelo", nombre: "Pelo", colores: ["#a8643e", "#74402e", "#452428"] },
    { id: "ojos", nombre: "Ojos", colores: ["#62c4ec", "#1d5088"] },
    { id: "ropa", nombre: "Ropa", colores: ["#e8664f", "#b83a48", "#73263a"] },
    { id: "ropa2", nombre: "Pantalón", colores: ["#56607c", "#343a52", "#1d1f30"] },
    { id: "calzado", nombre: "Calzado", colores: ["#8c5236", "#5a3020", "#3a1522"] },
    { id: "metal", nombre: "Metal", colores: ["#f4f6f8", "#8a94ab", "#56607c"] },
    { id: "detalle", nombre: "Detalle", colores: ["#fdf1c4", "#fbd480", "#f6a15c"] }
  ];
  /**
   * Medidas de cada proporción, en fracciones de la altura del personaje: cabeza (alto y ancho), cuello, torso, muslo, pierna, pie, brazo y grosor.
   * `ojo` y `ojoW` van en fracciones del alto de la cabeza. Chibi tiene unas 2,5 cabezas; media, unas 5; alta, unas 7,5.
   */
  const MEDIDAS: Record<Proporcion, { cabeza: number; cabezaW: number; cuello: number; torso: number; torsoW: number; muslo: number; pierna: number; pie: number; brazo: number; grosor: number; ojo: number; ojoW: number }> = {
    chibi: { cabeza: 0.40, cabezaW: 0.42, cuello: 0, torso: 0.21, torsoW: 0.25, muslo: 0.125, pierna: 0.105, pie: 0.065, brazo: 0.105, grosor: 0.052, ojo: 0.21, ojoW: 0.1 },
    media: { cabeza: 0.205, cabezaW: 0.195, cuello: 0.03, torso: 0.28, torsoW: 0.19, muslo: 0.2, pierna: 0.175, pie: 0.055, brazo: 0.15, grosor: 0.04, ojo: 0.17, ojoW: 0.09 },
    alta: { cabeza: 0.135, cabezaW: 0.125, cuello: 0.035, torso: 0.3, torsoW: 0.16, muslo: 0.225, pierna: 0.215, pie: 0.045, brazo: 0.17, grosor: 0.032, ojo: 0.13, ojoW: 0.08 }
  };

  type Tonos = [number, number, number];
  const tonos = (colores: string[]): Tonos => {
    const c = colores.map(x => hexAColor(x, rgba(255, 0, 255)));
    return [c[0], c[1] ?? c[0], c[2] ?? c[1] ?? c[0]];
  };
  const masOscuro = (t: Tonos): Tonos => [t[1], t[2], t[2]];
  const tono = (t: Tonos, luz: number, claro = 0.42, oscuro = -0.38): number => luz > claro ? t[0] : luz < oscuro ? t[2] : t[1];

  // ---- Formas sombreadas ----
  /** Elipse con sombreado de volumen. `test` permite recortar la forma. */
  export const pintarElipse = (m: Mapa, cx: number, cy: number, rx: number, ry: number, t: Tonos, test?: (x: number, y: number) => boolean, claro = 0.5, oscuro = -0.52): void => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny > 1 || (test && !test(x, y))) continue;
      poner(m, x, y, tono(t, -(nx + ny) / 1.25, claro, oscuro));
    }
  };
  /** Cápsula (segmento con grosor) sombreada. */
  export const pintarCapsula = (m: Mapa, x0: number, y0: number, x1: number, y1: number, r: number, t: Tonos): void => {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.ceil(Math.max(y0, y1) + r); y++) for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.ceil(Math.max(x0, x1) + r); x++) {
      const px = x + 0.5, py = y + 0.5, s = limitar(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
      const qx = x0 + dx * s, qy = y0 + dy * s, ox = px - qx, oy = py - qy;
      if (ox * ox + oy * oy > r * r) continue;
      poner(m, x, y, tono(t, -(ox + oy * 0.6) / r, 0.45, -0.45));
    }
  };
  /** Cápsula que se estrecha de `r0` a `r1` (muslo hacia la rodilla, antebrazo hacia la muñeca). */
  export const pintarCono = (m: Mapa, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, t: Tonos): void => {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, r = Math.max(r0, r1);
    for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.ceil(Math.max(y0, y1) + r); y++) for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.ceil(Math.max(x0, x1) + r); x++) {
      const px = x + 0.5, py = y + 0.5, s2 = limitar(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1), rr = r0 + (r1 - r0) * s2;
      const ox = px - (x0 + dx * s2), oy = py - (y0 + dy * s2);
      if (ox * ox + oy * oy > rr * rr) continue;
      poner(m, x, y, tono(t, -(ox + oy * 0.6) / rr, 0.45, -0.45));
    }
  };
  /** Caja de esquinas redondeadas sombreada: luz en el borde izquierdo y superior, sombra en el derecho e inferior. */
  export const pintarCaja = (m: Mapa, x0: number, y0: number, x1: number, y1: number, t: Tonos, redondeo = 1): void => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const ex = Math.min(x - x0, x1 - x), ey = Math.min(y - y0, y1 - y);
      if (ex + ey < redondeo) continue;
      const luz = (x - x0 <= 0 || y - y0 <= 0) && x < x1 && y < y1 ? 1 : (x1 - x <= (x1 - x0 > 6 ? 1 : 0) || y1 - y <= 0) ? -1 : 0;
      poner(m, x, y, tono(t, luz));
    }
  };

  const R = Math.round;
  /** Crea un personaje completo: esqueleto, maniquí por capas, arma, paleta y variante base. */
  export const crearManiqui = (o: OpcionesManiqui): Personaje => {
    const pj = crearPersonajeVacio(o.id, o.nombre, o.w, o.h);
    const a = o.alto, k = MEDIDAS[o.proporcion] ?? MEDIDAS.chibi;
    pj.capas = clonar(CAPAS_BASE);
    pj.paleta.rampas = clonar(RAMPAS_BASE).map(r => ({ ...r, colores: o.rampas?.[r.id]?.slice() ?? r.colores }));
    pj.contornoAuto = true; pj.arma = o.arma;
    // Cómo se generó: las vistas de frente y de espaldas lo usan para dibujar el mismo peinado y la misma ropa.
    pj.generador = { proporcion: o.proporcion, peinado: o.peinado, mangas: o.mangas, pantalon: o.pantalon };
    const cx = R(o.w * 0.38), suelo = o.h - 2;
    pj.ancla = { x: cx, y: suelo };
    const muslo = Math.max(2, R(a * k.muslo)), pierna = Math.max(2, R(a * k.pierna)), pie = Math.max(2, R(a * k.pie));
    const torso = Math.max(3, R(a * k.torso)), brazo = Math.max(2, R(a * k.brazo)), g = Math.max(1.2, a * k.grosor);
    const rx = a * k.cabezaW / 2, ry = a * k.cabeza / 2;
    const sep = Math.max(1, R(a * 0.045));
    const caderaY = suelo - pie - pierna - muslo - 1;
    const hombroY = -(torso - Math.max(1, R(a * 0.04)));
    pj.esqueleto.huesos = [
      { id: "cadera", padre: null, x: cx, y: caderaY, z: 40, grupo: "cuerpo" },
      { id: "torso", padre: "cadera", x: 0, y: -1, z: 41, grupo: "cuerpo" },
      { id: "cabeza", padre: "torso", x: 0, y: -torso, z: 50, grupo: "cabeza" },
      { id: "pelo_atras", padre: "cabeza", x: 0, y: 0, z: 0, grupo: "pelo_atras" },
      { id: "brazo_t", padre: "torso", x: sep + 1, y: hombroY, z: 10, grupo: "brazo_t" },
      { id: "antebrazo_t", padre: "brazo_t", x: 0, y: brazo, z: 11, grupo: "brazo_t" },
      { id: "mano_t", padre: "antebrazo_t", x: 0, y: brazo, z: 12, grupo: "brazo_t" },
      { id: "muslo_t", padre: "cadera", x: sep, y: 1, z: 20, grupo: "pierna_t" },
      { id: "pierna_t", padre: "muslo_t", x: 0, y: muslo, z: 21, grupo: "pierna_t" },
      { id: "pie_t", padre: "pierna_t", x: 0, y: pierna, z: 22, grupo: "pierna_t" },
      { id: "muslo_d", padre: "cadera", x: -sep, y: 1, z: 30, grupo: "pierna_d" },
      { id: "pierna_d", padre: "muslo_d", x: 0, y: muslo, z: 31, grupo: "pierna_d" },
      { id: "pie_d", padre: "pierna_d", x: 0, y: pierna, z: 32, grupo: "pierna_d" },
      { id: "arma", padre: "mano_d", x: 0, y: 1, z: 60, grupo: "arma" },
      { id: "brazo_d", padre: "torso", x: -sep, y: hombroY, z: 70, grupo: "brazo_d" },
      { id: "antebrazo_d", padre: "brazo_d", x: 0, y: brazo, z: 71, grupo: "brazo_d" },
      { id: "mano_d", padre: "antebrazo_d", x: 0, y: brazo, z: 72, grupo: "brazo_d" }
    ];
    const pos = resolverPose(pj.esqueleto, {});
    const rampa = (id: string): Tonos => tonos(pj.paleta.rampas.find(r => r.id === id)?.colores ?? ["#ff00ff"]);
    const piel = rampa("piel"), pelo = rampa("pelo"), ropa = rampa("ropa"), ropa2 = rampa("ropa2"), calzado = rampa("calzado"), ojos = rampa("ojos");
    const lienzo = (): Mapa => crearMapa(o.w, o.h);
    const piezas: Record<string, Pieza> = {};
    const capa = (hueso: string, capaId: string): Mapa => { const pz = (piezas[hueso] ??= { capas: {} }); return (pz.capas[capaId] ??= lienzo()); };
    const chibi = o.proporcion === "chibi", alta = o.proporcion === "alta";

    // Brazos y piernas: el lado trasero usa los tonos un paso más oscuros. En media y alta, los miembros se estrechan hacia la muñeca y el tobillo.
    for (const lado of ["t", "d"] as const) {
      const tp = lado === "t" ? masOscuro(piel) : piel, tr = lado === "t" ? masOscuro(ropa) : ropa, tr2 = lado === "t" ? masOscuro(ropa2) : ropa2, tc = lado === "t" ? masOscuro(calzado) : calzado;
      const b = pos[`brazo_${lado}`], ab = pos[`antebrazo_${lado}`], mn = pos[`mano_${lado}`];
      pintarCono(capa(`brazo_${lado}`, "cuerpo"), b.x, b.y, ab.x, ab.y - 0.5, g * (chibi ? 1 : 1.08), g * 0.95, tp);
      pintarCono(capa(`antebrazo_${lado}`, "cuerpo"), ab.x, ab.y, mn.x, mn.y - 0.5, g * 0.92, g * (chibi ? 0.92 : 0.72), tp);
      // Mano: palma con el pulgar hacia delante; en chibi, una bola.
      const manoM = capa(`mano_${lado}`, "cuerpo");
      if (chibi) pintarElipse(manoM, mn.x, mn.y + g * 0.4, g * 1.12, g * 1.12, tp);
      else { pintarElipse(manoM, mn.x, mn.y + g * 0.75, g * 0.95, g * 1.15, tp); poner(manoM, R(mn.x + g * 0.9), R(mn.y + g * 0.2), tp[1]); poner(manoM, R(mn.x - g * 0.3), R(mn.y + g * 1.6), tp[2]); }
      if (o.mangas !== "sin") pintarCono(capa(`brazo_${lado}`, "ropa"), b.x, b.y, ab.x, ab.y - (o.mangas === "cortas" ? 1.5 : 0.5), g * (chibi ? 1 : 1.08) + 0.4, g * 0.95 + 0.35, tr);
      if (o.mangas === "largas") { const am2 = capa(`antebrazo_${lado}`, "ropa"); pintarCono(am2, ab.x, ab.y, mn.x, mn.y - 1, g * 0.92 + 0.3, g * (chibi ? 0.92 : 0.72) + 0.35, tr); if (!chibi) for (let k2 = -1; k2 <= 1; k2++) poner(am2, R(mn.x + k2), R(mn.y - 1), tr[2]); }
      const ms = pos[`muslo_${lado}`], pr = pos[`pierna_${lado}`], pi = pos[`pie_${lado}`];
      pintarCono(capa(`muslo_${lado}`, "cuerpo"), ms.x, ms.y, pr.x, pr.y - 0.5, g * (chibi ? 1.12 : 1.3), g * (chibi ? 1.12 : 1), tp);
      pintarCono(capa(`pierna_${lado}`, "cuerpo"), pr.x, pr.y, pi.x, pi.y, g * (chibi ? 1 : 0.98), g * (chibi ? 1 : 0.7), tp);
      // Calzado: puntera hacia delante, suela oscura y brillo en la puntera.
      const largoPie = Math.max(3, R(a * (chibi ? 0.11 : alta ? 0.075 : 0.09))), formaPie = (m: Mapa, t: Tonos): void => pintarElipse(m, pi.x + largoPie * 0.28, pi.y + pie * 0.62, largoPie * 0.78, pie * 0.72, t, (_x, y) => y < suelo);
      formaPie(capa(`pie_${lado}`, "cuerpo"), tp);
      const zap = capa(`pie_${lado}`, "ropa"); formaPie(zap, tc);
      if (!chibi) { for (let x = Math.floor(pi.x - largoPie * 0.5); x <= Math.ceil(pi.x + largoPie * 1.06); x++) if (leer(zap, x, suelo - 1) >>> 24) poner(zap, x, suelo - 1, tc[2]); poner(zap, R(pi.x + largoPie * 0.75), R(pi.y + pie * 0.3), tc[0]); }
      const muslo2 = capa(`muslo_${lado}`, "ropa");
      pintarCono(muslo2, ms.x, ms.y, pr.x, pr.y - (o.pantalon === "corto" ? 2 : 0.5), g * (chibi ? 1.12 : 1.3) + 0.4, g * (chibi ? 1.12 : 1) + 0.35, tr2);
      if (o.pantalon === "largo") { const pm = capa(`pierna_${lado}`, "ropa"); pintarCono(pm, pr.x, pr.y, pi.x, pi.y - 0.5, g * (chibi ? 1 : 0.98) + 0.35, g * (chibi ? 1 : 0.78) + 0.35, tr2); if (!chibi) poner(pm, R(pr.x + g * 0.4), R(pr.y + 1), tr2[2]); }
    }
    // Torso: en chibi, una caja; en media y alta, hombros, pecho un poco adelantado, cintura más estrecha y cuello.
    const tw = Math.max(3, R(a * k.torsoW)), tx0 = R(cx - tw / 2), tx1 = tx0 + tw - 1, cintura = R(pos.torso.y), cuelloY = R(pos.cabeza.y);
    if (chibi) {
      pintarCaja(capa("torso", "cuerpo"), tx0, cuelloY, tx1, cintura, piel, 2);
      pintarCaja(capa("torso", "ropa"), tx0, cuelloY + 1, tx1, cintura, ropa, 1);
    } else {
      const alto2 = Math.max(4, cintura - cuelloY), borde = (y: number): [number, number] => {
        const t = (y - cuelloY) / alto2, hombro = t < 0.12 ? (0.12 - t) * tw * 1.4 : 0, pecho = t > 0.18 && t < 0.55 ? 1 : 0, talle = t > 0.6 ? (t - 0.6) * tw * 0.28 : 0;
        return [tx0 + hombro * 0.5 + talle, tx1 - hombro * 0.4 + pecho - talle * 0.6];
      };
      const forma = (m: Mapa, t: Tonos, desde: number): void => {
        for (let y = cuelloY + desde; y <= cintura; y++) { const [xa, xb] = borde(y), izq = R(xa), der = R(xb); for (let x = izq; x <= der; x++) poner(m, x, y, x <= izq + (tw > 8 ? 1 : 0) ? t[0] : x >= der ? t[2] : y >= cintura - 1 ? t[2] : t[1]); }
      };
      forma(capa("torso", "cuerpo"), piel, 0);
      const camisa = capa("torso", "ropa"); forma(camisa, ropa, 1);
      // Cuello de la camisa y un pliegue bajo el pecho.
      const [ca, cb] = borde(cuelloY + 1), mitad = R((ca + cb) / 2 + 1);
      for (let x = mitad - 1; x <= mitad + 1; x++) poner(camisa, x, cuelloY + 1, ropa[2]);
      poner(camisa, mitad, cuelloY + 2, ropa[2]);
      const pliegue = R(cuelloY + alto2 * 0.62), [pa, pb] = borde(pliegue); for (let x = R(pa + 2); x <= R(pb - 1); x += 2) poner(camisa, x, pliegue, ropa[2]);
      // Cuello: de la base del cuello a la mandíbula, en la pieza de la cabeza para que gire con ella.
      const largoCuello = Math.max(1, R(a * k.cuello)), anchoCuello = Math.max(2, a * k.cabezaW * 0.42);
      pintarCaja(capa("cabeza", "cuerpo"), R(cx - anchoCuello / 2 + 0.5), cuelloY - largoCuello - 1, R(cx + anchoCuello / 2 + 0.5), cuelloY + 1, [piel[1], piel[1], piel[2]], 0);
    }
    const cw = Math.max(3, tw - 1), cx0 = R(cx - cw / 2), cx1 = cx0 + cw - 1, altoCadera = Math.max(2, R(a * (chibi ? 0.07 : 0.06)));
    pintarCaja(capa("cadera", "cuerpo"), cx0, cintura, cx1, cintura + altoCadera, ropa2.map(c => c) as Tonos, 1);
    pintarCaja(capa("cadera", "ropa"), cx0, cintura, cx1, cintura + altoCadera, ropa2, 1);
    for (let x = cx0; x <= cx1; x++) poner(capa("cadera", "ropa"), x, cintura, ropa2[2]); // Cinturón.
    if (!chibi) { const det = rampa("detalle"); poner(capa("cadera", "ropa"), R(cx + cw * 0.25), cintura, det[1]); }
    // Cabeza: en chibi, una elipse; en media y alta, cráneo con mandíbula que se estrecha hacia la barbilla.
    const largoCuello = chibi ? 0 : Math.max(1, R(a * k.cuello));
    const hx = pos.cabeza.x + a * 0.02, hy = pos.cabeza.y - largoCuello - ry + Math.max(1, a * (chibi ? 0.03 : 0.012));
    const mandibula = (x: number, y: number): boolean => chibi || y + 0.5 < hy + ry * 0.12 || x + 0.5 > hx - rx * 0.95 + (y + 0.5 - hy - ry * 0.12) * 1.15;
    pintarElipse(capa("cabeza", "cuerpo"), hx, hy, rx, ry, piel, mandibula, 0.62, -0.7);
    const cara = capa("cabeza", "cara"), oscuro = hexAColor("#1d1f30"), blanco = hexAColor("#ffffff"), altoCabeza = ry * 2;
    // Ojos: su tamaño va con el de la cabeza, no con el del cuerpo.
    const oh = Math.max(2, R(altoCabeza * k.ojo)), ow = Math.max(1, R(rx * 2 * k.ojoW)), oy = R(hy + ry * (chibi ? 0.12 : 0.02));
    const ojo = (ex: number, ancho: number): void => {
      for (let y = 0; y < oh; y++) for (let x = 0; x < ancho; x++) poner(cara, ex + x, oy + y, y === 0 ? oscuro : y >= oh - 1 && oh > 2 ? ojos[0] : ojos[1]);
      if (oh > 2) poner(cara, ex, oy + 1, blanco);
    };
    if (chibi) { ojo(R(hx + rx * 0.08), ow); ojo(R(hx + rx * 0.62), Math.max(1, ow - (ow > 1 ? 1 : 0))); }
    else {
      // De tres cuartos: el ojo de delante entero y el de detrás más estrecho; cejas encima, nariz en el borde y oreja atrás.
      const e1 = R(hx + rx * 0.5), e0 = R(hx + rx * (alta ? -0.02 : 0.0));
      ojo(e1, ow); if (!alta || rx >= 5) ojo(e0, Math.max(1, ow - 1));
      const ceja = pelo[2]; for (let x = 0; x <= ow; x++) poner(cara, e1 + x - 1 + (x === 0 ? 0 : 0), oy - 2, ceja); if (!alta || rx >= 5) for (let x = 0; x < ow; x++) poner(cara, e0 + x, oy - 2, ceja);
      const narizX = R(hx + rx * 0.86), narizY = R(oy + oh); poner(cara, narizX, narizY, piel[2]); if (alta) poner(cara, narizX, narizY - 1, piel[1]);
      const bocaY = R(hy + ry * 0.62); for (let x = 0; x < Math.max(1, R(rx * 0.35)); x++) poner(cara, R(hx + rx * 0.55) + x, bocaY, piel[2]);
      const orejaX = R(hx - rx * 0.28), orejaY = R(hy + ry * 0.05), cuerpoCab = capa("cabeza", "cuerpo");
      for (let y = 0; y < Math.max(2, R(ry * 0.4)); y++) { poner(cuerpoCab, orejaX, orejaY + y, piel[1]); poner(cuerpoCab, orejaX + 1, orejaY + y, y === 0 ? piel[0] : piel[2]); }
    }
    if (chibi) { const bocaY = R(hy + ry * 0.66); for (let x = 0; x < Math.max(1, R(a * 0.04)); x++) poner(cara, R(hx + rx * 0.36) + x, bocaY, piel[2]); }
    if (o.peinado !== "calvo") pintarPelo(capa("cabeza", "pelo"), capa("pelo_atras", "pelo"), o.peinado, hx, hy, rx, ry, pelo, piel, chibi, alta, a);
    pj.piezas = piezas;
    for (const pz of Object.values(pj.piezas)) for (const kc of Object.keys(pz.capas)) if (estaVacio(pz.capas[kc])) delete pz.capas[kc];
    pj.esqueleto.puntos = [
      { id: "cabeza", hueso: "cabeza", x: 0, y: -R(ry * 2 + 2 + largoCuello) },
      { id: "pecho", hueso: "torso", x: 0, y: -R(torso / 2) },
      { id: "suelo", hueso: "cadera", x: 0, y: suelo - caderaY }
    ];
    generarArma(pj, o.arma, a);
    // Retrato e icono propios, dibujados a su tamaño con el peinado, la cara, la ropa y los colores clave del maniquí.
    generarRetratoDeManiqui(pj, pj.retrato, "retrato"); generarRetratoDeManiqui(pj, pj.icono, "icono");
    return pj;
  };

  /**
   * Pelo: casquete con flequillo y brillo sobre el cráneo (pieza de la cabeza) y lo que cae por detrás (pieza «pelo_atras»).
   * La cresta es una franja de puntas sobre la línea media con los lados rapados.
   */
  const pintarPelo = (p: Mapa, atras: Mapa, peinado: Peinado, hx: number, hy: number, rx: number, ry: number, pelo: Tonos, piel: Tonos, chibi: boolean, alta: boolean, a: number): void => {
    const enCabeza = (x: number, y: number, extra: number): boolean => { const nx = (x + 0.5 - hx) / (rx + extra), ny = (y + 0.5 - hy) / (ry + extra); return nx * nx + ny * ny <= 1; };
    if (peinado === "cresta") {
      // Lados rapados: un punteado del tono oscuro del pelo sobre el cráneo.
      for (let y = Math.floor(hy - ry); y < hy - ry * 0.1; y++) for (let x = Math.floor(hx - rx); x <= hx + rx * 0.3; x++) if (enCabeza(x, y, -0.6)) poner(p, x, y, (x * 3 + y * 2) % 7 === 0 ? pelo[2] : piel[1]);
      // Puntas que crecen de delante atrás, inclinadas hacia la nuca.
      const largo = Math.max(3, R(rx * 1.5)), alto = Math.max(3, R(ry * (chibi ? 0.55 : 0.75))), x0 = R(hx + rx * 0.45), n = Math.max(2, R(largo / Math.max(2, R(rx * 0.35))));
      for (let i = 0; i < largo; i++) {
        const x = x0 - i, base = Math.floor(hy - Math.sqrt(Math.max(0, 1 - ((x + 0.5 - hx) / rx) ** 2)) * ry) + 1, fase = (i % Math.max(2, R(largo / n))) / Math.max(2, R(largo / n)), punta = R(alto * (0.55 + 0.45 * (1 - fase)) * (0.7 + 0.3 * Math.min(1, i / (largo * 0.4))));
        for (let y = base - punta; y <= base; y++) poner(p, x, y, y === base - punta ? pelo[1] : i % 3 === 1 && y < base - 1 ? pelo[0] : x === x0 - largo + 1 || y === base ? pelo[2] : pelo[1]);
      }
      return;
    }
    // Línea del nacimiento: baja por delante (flequillo) y por detrás hasta la oreja; arriba, todo pelo.
    const flequillo = (x: number): number => { const f = (x - (hx - rx)) / (2 * rx); return hy - ry * (chibi ? 0.34 - 0.26 * f * f : 0.42 - 0.3 * f * f) + (Math.abs(R(x)) % 3 === 0 ? 1 : 0); };
    const nuca = hx - rx * (chibi ? 0.45 : 0.3), bajaNuca = hy + ry * (chibi ? 0.55 : peinado === "corto" ? 0.3 : 0.5), extra = chibi ? 1 : alta ? 0.6 : 0.8;
    for (let y = Math.floor(hy - ry - 3); y <= Math.ceil(hy + ry); y++) for (let x = Math.floor(hx - rx - 2); x <= Math.ceil(hx + rx + 2); x++) {
      if (!enCabeza(x, y, extra) || !(y < flequillo(x) || (x + 0.5 < nuca && y < bajaNuca))) continue;
      const nx = (x + 0.5 - hx) / rx, ny = (y + 0.5 - hy) / ry, luz = -(nx + ny) / 1.25;
      const borde = !enCabeza(x - 1, y + 1, extra) || (x + 0.5 >= nuca && y >= flequillo(x) - 1);
      // Brillo en arco sobre la coronilla, y mechones más oscuros cada pocos píxeles en media y alta.
      const mechon = !chibi && (x * 2 + y) % 5 === 0 && luz < 0.6;
      poner(p, x, y, luz > 0.72 && luz < 0.98 ? pelo[0] : luz < -0.5 || borde || mechon ? pelo[2] : pelo[1]);
    }
    // Patilla delante de la oreja en media y alta.
    if (!chibi) for (let y = R(hy - ry * 0.2); y <= R(hy + ry * 0.25); y++) poner(p, R(hx - rx * 0.05), y, pelo[2]);
    const po = masOscuro(pelo);
    if (peinado === "melena") pintarElipse(atras, hx - rx * (chibi ? 0.42 : 0.5), hy + ry * (chibi ? 0.55 : 0.9), rx * (chibi ? 0.86 : 0.75), ry * (chibi ? 1.12 : 1.35), [pelo[1], pelo[2], pelo[2]]);
    else if (peinado === "coleta") { const r0 = Math.max(1.5, rx * 0.26); pintarCono(atras, hx - rx * 0.9, hy - ry * 0.25, hx - rx * (chibi ? 1.45 : 1.3), hy + ry * (chibi ? 0.75 : 1.5), r0 * 1.2, r0 * 0.7, pelo); pintarElipse(atras, hx - rx * 0.92, hy - ry * 0.25, Math.max(1, rx * 0.2), Math.max(1, rx * 0.2), po); }
    else if (peinado === "corto") pintarElipse(atras, hx - rx * 0.5, hy + ry * 0.2, rx * 0.62, ry * 0.74, po);
    void piel; void a;
  };

  /** Altura aproximada del personaje según su esqueleto (de la coronilla a los pies). */
  export const altoDeEsqueleto = (pj: Personaje): number => {
    const pos = resolverPose(pj.esqueleto, {}), ys = Object.values(pos).map(p => p.y);
    if (!ys.length) return pj.lienzo.h;
    const cabeza = pj.esqueleto.puntos.find(q => q.id === "cabeza"), arriba = cabeza && pos[cabeza.hueso] ? pos[cabeza.hueso].y + cabeza.y : Math.min(...ys);
    return Math.max(8, pj.ancla.y - arriba);
  };

  /**
   * Dibuja el arma en la pieza «arma» (capa «arma») y coloca sus puntos de efecto.
   * El arma se dibuja apuntando a la derecha, con la empuñadura en el hueso «arma».
   */
  export const generarArma = (pj: Personaje, tipo: string, altoRef?: number): void => {
    pj.arma = tipo;
    const hueso = huesoDe(pj.esqueleto, "arma");
    if (!hueso) return;
    if (!pj.capas.some(c => c.id === "arma")) pj.capas.push({ id: "arma", nombre: "Arma" });
    for (const base of RAMPAS_BASE) if ((base.id === "metal" || base.id === "detalle" || base.id === "calzado") && !pj.paleta.rampas.some(r => r.id === base.id)) pj.paleta.rampas.push(clonar(base));
    const rampa = (id: string): Tonos => tonos(pj.paleta.rampas.find(r => r.id === id)?.colores ?? ["#8a94ab"]);
    const metal = rampa("metal"), det = rampa("detalle"), mango = rampa("calzado"), negro = tonos(["#56607c", "#343a52", "#1d1f30"]);
    const a = altoRef ?? altoDeEsqueleto(pj), pos = resolverPose(pj.esqueleto, {})["arma"];
    const gx = R(pos.x), gy = R(pos.y), m = crearMapa(pj.lienzo.w, pj.lienzo.h);
    const caja = (x0: number, y0: number, x1: number, y1: number, t: Tonos): void => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) poner(m, gx + x, gy + y, y1 > y0 ? (y === y0 ? t[0] : y === y1 ? t[2] : t[1]) : t[1]); };
    const puntos: Punto[] = [];
    const punto = (id: string, x: number, y: number): void => { puntos.push({ id, hueso: "arma", x, y }); };
    const L = (f: number, min = 1): number => Math.max(min, R(a * f));
    switch (tipo) {
      case "espada": {
        const hoja = L(0.44, 6);
        caja(-2, 0, 1, 0, mango); caja(-3, -1, -3, 1, det);
        caja(2, -2, 2, 2, det);
        caja(3, -1, 3 + hoja - 3, 1, metal); caja(3 + hoja - 2, -1, 3 + hoja - 2, 0, metal); poner(m, gx + 3 + hoja - 1, gy - 1, metal[0]);
        punto("punta", 3 + hoja, 0); punto("filo", 3 + R(hoja / 2), 0);
        break;
      }
      case "katana": {
        const hoja = L(0.56, 8);
        caja(-4, 0, 1, 0, negro); for (let x = -3; x <= 1; x += 2) poner(m, gx + x, gy, det[1]);
        caja(2, -1, 2, 1, det);
        for (let i = 0; i < hoja; i++) { const sube = i > hoja * 0.55 ? (i > hoja * 0.85 ? 2 : 1) : 0; poner(m, gx + 3 + i, gy - 1 - sube, metal[0]); if (i < hoja - 1) poner(m, gx + 3 + i, gy - sube, metal[1]); }
        punto("punta", 3 + hoja, -2); punto("filo", 3 + R(hoja / 2), -1); punto("agarre2", -3, 0);
        break;
      }
      case "rifle": {
        const culata = L(0.17, 3), cuerpo = L(0.2, 4), canon = L(0.24, 4);
        caja(-culata, -2, -1, 0, negro); caja(-culata, -1, -culata + 1, 1, negro);
        caja(0, -3, cuerpo, -1, negro); caja(0, 0, 1, 1, negro);
        caja(R(cuerpo * 0.45), 0, R(cuerpo * 0.45) + 1, 2, metal);
        caja(cuerpo + 1, -3, cuerpo + R(canon * 0.5), -2, negro); caja(cuerpo + 1, -3, cuerpo + canon, -3, metal);
        caja(R(cuerpo * 0.25), -5, R(cuerpo * 0.25) + Math.max(2, R(cuerpo * 0.6)), -4, metal); poner(m, gx + R(cuerpo * 0.25) + Math.max(2, R(cuerpo * 0.6)), gy - 5, det[1]);
        punto("boca", cuerpo + canon + 1, -3); punto("agarre2", cuerpo + 2, -1);
        break;
      }
      case "pistola": {
        const canon = L(0.15, 3);
        caja(-1, 0, 0, 2, negro); caja(-1, -2, canon, -1, metal); poner(m, gx + 1, gy, negro[1]);
        punto("boca", canon + 1, -2);
        break;
      }
      case "canon": {
        const largo = L(0.5, 8), radio = L(0.075, 2), atras = L(0.14, 2);
        caja(-atras, -radio, largo - atras, radio, negro);
        caja(-atras, -radio, -atras + 1, radio, metal); caja(R(largo * 0.35) - atras, -radio, R(largo * 0.35) - atras + 1, radio, metal);
        caja(largo - atras - 1, -radio - 1, largo - atras, radio + 1, metal); caja(largo - atras + 1, -radio + 1, largo - atras + 1, radio - 1, det);
        caja(R(largo * 0.45) - atras, -radio - 3, R(largo * 0.45) - atras + 3, -radio - 3, metal); poner(m, gx + R(largo * 0.45) - atras, gy - radio - 2, metal[1]); poner(m, gx + R(largo * 0.45) - atras + 3, gy - radio - 2, metal[1]);
        caja(-1, radio + 1, 0, radio + 2, negro);
        punto("boca", largo - atras + 2, 0); punto("agarre2", R(largo * 0.45) - atras + 1, -radio - 3);
        break;
      }
      case "baston": {
        const largo = L(0.78, 10), bajo = R(largo * 0.3), orbe = Math.max(1.6, a * 0.055);
        caja(-bajo, 0, largo - bajo, 0, mango); caja(-1, 0, 1, 0, det);
        pintarElipse(m, gx + largo - bajo + orbe + 0.5, gy + 0.5, orbe, orbe, det);
        caja(largo - bajo - 1, -1, largo - bajo, 1, metal);
        punto("punta", largo - bajo + R(orbe) + 1, 0); punto("agarre2", -R(bajo * 0.6), 0);
        break;
      }
      case "lanzar": {
        const hoja = L(0.13, 3);
        caja(-1, 0, 1, 0, negro); caja(2, -1, 2, 1, det); caja(3, -1, 2 + hoja, 0, metal); poner(m, gx + 2 + hoja, gy - 1, 0);
        punto("punta", 3 + hoja, 0);
        break;
      }
      case "apoyo": {
        const largo = L(0.16, 3);
        caja(-1, 0, largo, 0, metal); caja(largo + 1, -1, largo + 2, 1, det); poner(m, gx + largo + 1, gy, blancoPuro);
        punto("punta", largo + 3, 0);
        break;
      }
      default: break; // «punos»: sin arma.
    }
    const pieza = (pj.piezas["arma"] ??= { capas: {} });
    if (estaVacio(m)) delete pieza.capas["arma"]; else pieza.capas["arma"] = m;
    pj.esqueleto.puntos = pj.esqueleto.puntos.filter(q => q.hueso !== "arma").concat(puntos);
  };
  const blancoPuro = rgba(255, 255, 255);

  // ---- Vistas de frente y de espaldas ----
  /** Los tres tonos más usados de una capa, de claro a oscuro (o los de reserva si la capa está vacía). */
  const tonosDeCapa = (ms: (Mapa | undefined)[], defecto: Tonos): Tonos => {
    const cuenta = new Map<number, number>(); for (const m of ms) if (m) contarColores(m, cuenta);
    const top = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => (c | 0xff000000) >>> 0);
    if (!top.length) return defecto;
    const luz = (c: number): number => canalR(c) * 0.3 + canalG(c) * 0.59 + canalB(c) * 0.11; top.sort((a, b) => luz(b) - luz(a));
    return [top[0], top[Math.min(1, top.length - 1)], top[top.length - 1]];
  };
  const HUESOS_DEL_MANIQUI = new Set(["cadera", "torso", "cabeza", "pelo_atras", "brazo_t", "antebrazo_t", "mano_t", "muslo_t", "pierna_t", "pie_t", "muslo_d", "pierna_d", "pie_d", "arma", "brazo_d", "antebrazo_d", "mano_d"]);
  /** Peinado del personaje: el de su generador o, si se dibujó a mano, el que se deduce de la forma de su pelo. */
  const peinadoDe = (pj: Personaje): Peinado => {
    const g = cad(comoObj(pj.generador).peinado); if (["corto", "melena", "coleta", "cresta", "calvo"].includes(g)) return g as Peinado;
    const pelo = pj.piezas.cabeza?.capas.pelo, atras = pj.piezas.pelo_atras?.capas.pelo, cab = pj.piezas.cabeza?.capas.cuerpo, cp = pelo ? calcularCaja(pelo) : null, ca = atras ? calcularCaja(atras) : null, cc = cab ? calcularCaja(cab) : null;
    if (!cp && !ca) return "calvo";
    if (cc && ca && ca.h > cc.h * 0.9) return ca.w < cc.w * 0.45 ? "coleta" : "melena";
    if (cc && cp && cp.w < cc.w * 0.6 && cp.y < cc.y) return "cresta";
    return "corto";
  };
  /**
   * Genera las vistas de frente y de espaldas: `andar_abajo` y `andar_arriba` (cuatro pasos) y `reposo_abajo` y `reposo_arriba` (respiración),
   * con las medidas del esqueleto (o de la silueta), el peinado, los colores de la ropa, los accesorios y el arma del propio personaje.
   * Sustituye a las que hubiera con esos nombres. Devuelve los identificadores creados.
   */
  export const generarVistasVerticales = (pj: Personaje): string[] => {
    const w = pj.lienzo.w, h = pj.lienzo.h, cx = pj.ancla.x, pies = pj.ancla.y, pos = pj.esqueleto.huesos.length ? resolverPose(pj.esqueleto, {}) : null;
    const lateral = animacionDeRol(pj, "reposo") ?? pj.animaciones.find(a => !/^(andar|reposo)_(abajo|arriba)$/.test(a.id)), caja = lateral ? calcularCaja(componerFotograma(pj, lateral, 0)) : null;
    // Lo alto de la cabeza sale de su pieza (un arma levantada no cuenta); sin esqueleto, de la silueta.
    let coronilla = Infinity; if (pos) for (const id of ["cabeza", "pelo_atras"]) for (const m of Object.values(pj.piezas[id]?.capas ?? {})) { const c = calcularCaja(m); if (c) coronilla = Math.min(coronilla, c.y); }
    const arriba = Number.isFinite(coronilla) ? coronilla : caja ? caja.y : Math.max(0, pies - Math.round(h * 0.8)), alto = Math.max(12, pies - arriba);
    const cabezaPieza = pj.piezas.cabeza?.capas.cuerpo ? calcularCaja(pj.piezas.cabeza.capas.cuerpo) : null;
    const prop = cad(comoObj(pj.generador).proporcion), fr0 = cabezaPieza ? cabezaPieza.h / alto : 0.4, k = MEDIDAS[(["chibi", "media", "alta"].includes(prop) ? prop : fr0 > 0.3 ? "chibi" : fr0 > 0.17 ? "media" : "alta") as Proporcion];
    const chibi = k === MEDIDAS.chibi, alta = k === MEDIDAS.alta;
    // Partes del cuerpo medidas en el esqueleto: el cráneo, la base del cuello, la cadera.
    const finCabeza = cabezaPieza ? cabezaPieza.y + cabezaPieza.h : arriba + alto * k.cabeza, cuello = pos?.cabeza ? pos.cabeza.y : arriba + alto * 0.4, cadera = pos?.cadera ? pos.cadera.y : arriba + alto * 0.7;
    const rampa = (id: string, defecto: string[]): Tonos => tonos(pj.paleta.rampas.find(r => r.id === id)?.colores ?? defecto);
    const capaDe = (hueso: string, c: string): Mapa | undefined => pj.piezas[hueso]?.capas[c];
    const piel = tonosDeCapa([capaDe("cabeza", "cuerpo")], rampa("piel", RAMPAS_BASE[0].colores)), pelo = tonosDeCapa([capaDe("cabeza", "pelo"), capaDe("pelo_atras", "pelo")], rampa("pelo", RAMPAS_BASE[1].colores));
    const ojos = rampa("ojos", RAMPAS_BASE[2].colores), ropa = tonosDeCapa([capaDe("torso", "ropa")], rampa("ropa", RAMPAS_BASE[3].colores)), ropa2 = tonosDeCapa([capaDe("muslo_d", "ropa"), capaDe("cadera", "ropa")], rampa("ropa2", RAMPAS_BASE[4].colores));
    const calzado = tonosDeCapa([capaDe("pie_d", "ropa")], rampa("calzado", RAMPAS_BASE[5].colores)), contorno = hexAColor(pj.contorno, rgba(12, 13, 22));
    const mangas = capaDe("antebrazo_d", "ropa") ? "largas" : capaDe("brazo_d", "ropa") ? "cortas" : pos ? "sin" : "cortas", pantalon = capaDe("pierna_d", "ropa") || !pos ? "largo" : "corto", peinado = peinadoDe(pj);
    // Cabeza: el cráneo de su pieza sin el cuello (las filas anchas), para que la cabeza de frente mida lo mismo que de perfil.
    let craneo = arriba, finCraneo = finCabeza;
    const cabCuerpo = capaDe("cabeza", "cuerpo");
    if (cabCuerpo && cabezaPieza) {
      const anchos: number[] = []; for (let y = cabezaPieza.y; y < cabezaPieza.y + cabezaPieza.h; y++) { let n = 0; for (let x = cabezaPieza.x; x < cabezaPieza.x + cabezaPieza.w; x++) if (leer(cabCuerpo, x, y) >>> 24) n++; anchos.push(n); }
      // El cuello es el tramo final de filas del mismo ancho, estrecho; lo que queda por encima es el cráneo con la mandíbula.
      const max = Math.max(...anchos), ultimo = anchos[anchos.length - 1]; let n = anchos.length;
      while (n > 1 && anchos[n - 1] === ultimo) n--;
      if (anchos.length - n < 2 || ultimo > max * 0.65) n = anchos.length;
      craneo = cabezaPieza.y; finCraneo = cabezaPieza.y + n;
    }
    const rxCabeza = Math.max(3, alto * k.cabezaW / 2), ryCabeza = Math.max(3, (finCraneo - craneo) / 2), anchoTorso = Math.max(4, alto * k.torsoW * 1.15), grosor = Math.max(1.2, alto * k.grosor);
    // Hombros más anchos que la cintura en media y alta (unas dos cabezas); en chibi, un tronco compacto que se estrecha poco.
    const mitadHombros = chibi ? anchoTorso / 2 : Math.max(anchoTorso / 2, rxCabeza * 1.5), hombrosTronco = mitadHombros - grosor * (chibi ? 0.5 : 0.8), mitadCintura = hombrosTronco * (chibi ? 0.84 : 0.76), mitadCadera = mitadCintura * (chibi ? 1.06 : 1.1);
    const largoBrazo = Math.max(4, alto * k.brazo * 2), oscuro = hexAColor("#1d1f30"), blanco = blancoPuro;
    // Los ojos miden lo mismo de alto que de perfil; de frente se ven enteros, con dos píxeles de ancho como poco para que quepa el brillo.
    const ojoH = Math.max(2, Math.round(ryCabeza * 2 * k.ojo)), ojoW = Math.max(2, Math.round(rxCabeza * 2 * k.ojoW)), separacion = Math.max(1, Math.round(rxCabeza * (chibi ? 0.26 : 0.24)));
    const detalle = rampa("detalle", RAMPAS_BASE[7].colores);
    // Accesorios: la capa «accesorio» de la cabeza (gafas, cintas), la del torso (bufandas) y los huesos propios (mochilas, colas).
    const accesorioCabeza = capaDe("cabeza", "accesorio"), accesorioTorso = capaDe("torso", "accesorio");
    const cajaAccCab = accesorioCabeza ? calcularCaja(accesorioCabeza) : null, cajaAccTorso = accesorioTorso ? calcularCaja(accesorioTorso) : null;
    const extras = pos ? pj.esqueleto.huesos.filter(b => !HUESOS_DEL_MANIQUI.has(b.id) && Object.values(pj.piezas[b.id]?.capas ?? {}).some(m => !estaVacio(m))).map(b => ({ b, caja: unirCajasDe(Object.values(pj.piezas[b.id]?.capas ?? {})), t: tonosDeCapa(Object.values(pj.piezas[b.id]?.capas ?? {}), ropa) })) : [];
    const torsoZ = huesoDe(pj.esqueleto, "torso")?.z ?? 40;
    // El arma: su pieza tal cual, girada para llevarla a la espalda.
    const arma = capaDe("arma", "arma"), agarre = pos?.arma;
    /**
     * Cada parte del cuerpo se dibuja aparte y recibe su propio contorno, como los grupos de huesos de la vista lateral:
     * así se separan los brazos del tronco y las piernas entre sí. Las partes van de atrás adelante.
     */
    const dibujar = (espaldas: boolean, paso: number, quieto: boolean): Mapa => {
      const partes: Mapa[] = [], parte = (): Mapa => { const u = crearMapa(w, h); partes.push(u); return u; };
      const bote = paso % 2 ? 1 : 0, largoPierna = pies - cadera - 1, rodilla = cadera + largoPierna * 0.5, sep = Math.max(1.5, mitadCadera * 0.5);
      const y0 = Math.round(cuello + bote), y1 = Math.round(cadera + 1 + bote), cyH = craneo + ryCabeza + bote;
      const armaEspalda = (): void => { if (arma && agarre && !estaVacio(arma)) estamparGirado(parte(), arma, agarre.x, agarre.y, cx - mitadHombros * 0.55, cadera - (cadera - cuello) * 0.15 + bote, espaldas ? -60 : -120); };
      // De frente, el arma asoma por detrás del hombro; la melena cae por detrás de los hombros.
      if (!espaldas) {
        armaEspalda();
        if (peinado === "melena") { const u = parte(); for (const lado of [-1, 1]) pintarCono(u, cx + lado * rxCabeza * 0.9, cyH, cx + lado * rxCabeza * 1.02, cyH + ryCabeza * 1.7, rxCabeza * 0.36, rxCabeza * 0.24, lado < 0 ? pelo : masOscuro(pelo)); }
      }
      // Piernas, cada una con su contorno: en los pasos 1 y 3 una se recoge (la rodilla hacia delante) y su pie sube.
      for (const lado of [-1, 1]) {
        const u = parte(), recogida = !quieto && ((paso === 1 && lado === 1) || (paso === 3 && lado === -1)), fin = pies - 1 - (recogida ? Math.max(1, Math.round(largoPierna * 0.3)) : 0), x = cx + lado * sep - (lado > 0 ? 0 : 0);
        const r0 = grosor * (chibi ? 1.05 : 1.25), r1 = grosor * (chibi ? 1.05 : 0.8);
        if (pantalon === "largo") pintarCono(u, x, cadera + bote, x + lado * 0.3, fin - 1, r0, r1, ropa2);
        else { pintarCono(u, x, cadera + bote, x + lado * 0.2, rodilla + bote, r0, grosor * 1.02, ropa2); pintarCono(u, x + lado * 0.2, rodilla + bote, x + lado * 0.3, fin - 1, grosor * 0.95, grosor * (chibi ? 0.95 : 0.7), piel); }
        // Zapato visto de frente: puntera redonda, suela oscura y brillo arriba a la izquierda.
        const zx = x + lado * 0.3, zrx = grosor * (chibi ? 1.3 : 1.2), zry = Math.max(1, grosor * 0.85);
        pintarElipse(u, zx, fin, zrx, zry, calzado);
        for (let px = Math.floor(zx - zrx); px <= Math.ceil(zx + zrx); px++) if (leer(u, px, Math.round(fin + zry - 0.5)) >>> 24 && !chibi) poner(u, px, Math.round(fin + zry - 0.5), calzado[2]);
      }
      // Tronco: hombros redondeados, pecho, cintura y cadera; luz por la izquierda, sombra por la derecha, cinturón y cuello de la camisa.
      const tronco = parte(), mitadEn = (y: number): number => {
        const t = (y + 0.5 - y0) / Math.max(1, y1 - y0);
        const hombros = hombrosTronco;
        if (t < 0.16) return hombros * (0.78 + 0.22 * Math.sqrt(Math.max(0, t / 0.16)));
        if (t < 0.62) return hombros - (hombros - mitadCintura) * Math.pow((t - 0.16) / 0.46, 1.25);
        return mitadCintura + (mitadCadera - mitadCintura) * Math.min(1, (t - 0.62) / 0.3);
      };
      // Cuello (media y alta), de la barbilla al tronco.
      if (!chibi) pintarCaja(tronco, Math.round(cx - rxCabeza * 0.38), Math.round(cyH + ryCabeza * 0.6), Math.round(cx + rxCabeza * 0.38) - 1, y0 + 1, [piel[1], piel[1], piel[2]], 0);
      const cinturon = Math.round(cadera - 1 + bote);
      for (let y = y0; y <= y1; y++) {
        const m2 = mitadEn(y), xa = Math.round(cx - m2), xb = Math.round(cx + m2) - 1;
        for (let x = xa; x <= xb; x++) {
          const enCintura = y >= cinturon, sombra = x > cx + m2 * 0.45, t = enCintura ? ropa2 : ropa;
          let c = x <= xa ? t[0] : x >= xb || sombra ? t[2] : t[1];
          if (!enCintura && y === y0 && x < cx + m2 * 0.3) c = t[0];
          if (enCintura && y === cinturon) c = x === Math.round(cx + m2 * 0.3) && !chibi ? detalle[1] : ropa2[2];
          poner(tronco, x, y, c);
        }
      }
      // Omóplatos de espaldas.
      if (espaldas && !chibi) for (const lado of [-1, 1]) for (let i = 0; i < Math.max(2, Math.round((y1 - y0) * 0.18)); i++) poner(tronco, Math.round(cx + lado * mitadHombros * 0.42) - (lado > 0 ? 1 : 0), y0 + Math.round((y1 - y0) * 0.2) + i, ropa[2]);
      // Escote: un pico de piel bajo la barbilla, con el borde oscuro.
      if (!espaldas) {
        const fondo = Math.max(1, Math.round((y1 - y0) * (chibi ? 0.12 : 0.18))), ancho = Math.max(1, rxCabeza * (chibi ? 0.3 : 0.32));
        for (let j = 0; j < fondo; j++) { const a2 = ancho * (1 - j / fondo); for (let x = Math.round(cx - a2); x < Math.round(cx + a2); x++) poner(tronco, x, y0 + j, j === fondo - 1 || x === Math.round(cx - a2) || x === Math.round(cx + a2) - 1 ? ropa[2] : piel[1]); }
      }
      // Bufanda o cuello del torso: una franja con sus colores a la altura que tiene en la vista lateral.
      if (cajaAccTorso && accesorioTorso) { const ta = tonosDeCapa([accesorioTorso], ropa), ya = Math.round(cajaAccTorso.y + bote), hA = Math.min(cajaAccTorso.h, Math.max(2, Math.round((cadera - cuello) * 0.3))); for (let y = ya; y < ya + hA; y++) { const m2 = mitadEn(y) + 1; for (let x = Math.round(cx - m2); x < Math.round(cx + m2); x++) poner(tronco, x, y, y === ya ? ta[0] : y === ya + hA - 1 ? ta[2] : ta[1]); } }
      // Huesos propios: lo que va detrás del cuerpo (mochila) se ve de espaldas; lo de delante, de frente.
      for (const ex of extras) {
        if (!ex.caja || (ex.b.z < torsoZ) !== espaldas) continue;
        const ew = Math.min(mitadHombros * 1.6, Math.max(3, ex.caja.w)), eh = Math.min(ex.caja.h, (cadera - cuello) * 1.1), ey = Math.round(Math.max(cuello, ex.caja.y) + bote);
        if (ex.caja.h > (cadera - cuello) * 0.5) pintarCaja(parte(), Math.round(cx - ew / 2), ey, Math.round(cx + ew / 2) - 1, Math.round(ey + eh), ex.t, 1);
      }
      if (espaldas) armaEspalda();
      // Brazos, cada uno con su contorno y por delante del tronco: su arranque redondea el hombro; del hombro al codo van un poco hacia fuera
      // y del codo a la mano hacia dentro; al andar se balancean al revés que las piernas (el que va hacia delante dobla el codo y la mano sube).
      const hombroY = y0 + grosor * (chibi ? 0.9 : 1.05);
      for (const lado of [-1, 1]) {
        const u = parte(), vaiven = quieto ? 0 : paso === 1 ? lado : paso === 3 ? -lado : 0, hx2 = cx + lado * (mitadHombros - grosor * (chibi ? 0.75 : 0.95));
        const codoX = hx2 + lado * Math.max(0.6, grosor * 0.4), codoY = hombroY + largoBrazo * 0.47;
        const manoX = codoX - lado * (vaiven > 0 ? 1.2 : vaiven < 0 ? -0.6 : 0.3), manoY = codoY + largoBrazo * (vaiven > 0 ? 0.36 : vaiven < 0 ? 0.43 : 0.47) - (quieto && paso ? 0 : 0);
        const tp = lado > 0 ? masOscuro(piel) : piel, tr = lado > 0 ? masOscuro(ropa) : ropa;
        const rHombro = grosor * (chibi ? 0.95 : 0.92), rCodo = grosor * (chibi ? 0.88 : 0.76), rMuneca = grosor * (chibi ? 0.88 : 0.6);
        pintarCono(u, hx2, hombroY, codoX, codoY, rHombro, rCodo, tp);
        pintarCono(u, codoX, codoY, manoX, manoY, rCodo * 0.96, rMuneca, tp);
        if (mangas !== "sin") pintarCono(u, hx2, hombroY - 0.5, codoX, mangas === "largas" ? codoY : codoY - largoBrazo * 0.12, rHombro + 0.45, rCodo + 0.4, tr);
        if (mangas === "largas") { pintarCono(u, codoX, codoY, manoX, manoY - 1, rCodo * 0.96 + 0.35, rMuneca + 0.35, tr); if (!chibi) for (let d = -1; d <= 1; d++) poner(u, Math.round(manoX + d), Math.round(manoY - 1), tr[2]); }
        // Mano con el pulgar hacia el cuerpo.
        pintarElipse(u, manoX, manoY + grosor * 0.5, grosor * (chibi ? 1.05 : 0.9), grosor * (chibi ? 1.05 : 1.05), tp);
        if (!chibi) poner(u, Math.round(manoX - lado * grosor * 0.9), Math.round(manoY + grosor * 0.2), tp[1]);
      }
      // Cabeza: piel con la luz arriba a la izquierda y la sombra en el borde derecho y bajo la barbilla; en media y alta, mandíbula y orejas.
      const cabeza = parte(), enCabeza = (x: number, y: number): boolean => {
        const px = x + 0.5, py = y + 0.5, nx = (px - cx) / rxCabeza, ny = (py - cyH) / ryCabeza;
        if (chibi || ny < 0.15) return nx * nx + ny * ny <= 1;
        const u2 = (ny - 0.15) / 0.85, mitad = Math.sqrt(Math.max(0, 1 - 0.15 * 0.15)) * (1 - 0.5 * Math.pow(u2, 1.8));
        return u2 <= 1 && Math.abs(nx) <= mitad;
      };
      const pinta = (u: Mapa, x: number, y: number, c: number): void => poner(u, x, y, c);
      for (let y = Math.floor(cyH - ryCabeza - 1); y <= Math.ceil(cyH + ryCabeza + 1); y++) for (let x = Math.floor(cx - rxCabeza - 1); x <= Math.ceil(cx + rxCabeza + 1); x++) {
        if (!enCabeza(x, y)) continue;
        const nx = (x + 0.5 - cx) / rxCabeza, ny = (y + 0.5 - cyH) / ryCabeza, luz = -(nx * 0.8 + ny * 0.55);
        pinta(cabeza, x, y, luz < -0.62 || (!enCabeza(x, y + 1) && nx > -0.3) ? piel[1] : piel[0]);
      }
      if (!chibi) for (const lado of [-1, 1]) for (let j = 0; j < Math.max(2, Math.round(ryCabeza * 0.35)); j++) { const ox = Math.round(cx + lado * rxCabeza) - (lado > 0 ? 0 : 1), oy = Math.round(cyH - ryCabeza * 0.05) + j; if (!(leer(cabeza, ox, oy) >>> 24)) poner(cabeza, ox, oy, j === 0 ? piel[0] : lado > 0 ? piel[2] : piel[1]); }
      // Pelo de la cabeza: casquete con flequillo en puntas, brillo en arco y mechones oscuros; de espaldas, todo pelo hasta la nuca.
      const grosorPelo = chibi ? 1 : 0.8, periodo = Math.max(2, Math.round(rxCabeza * (chibi ? 0.42 : 0.36))), punta = Math.max(1, Math.round(ryCabeza * 0.14));
      const diente = (x: number): number => { const f = ((x - Math.round(cx)) % periodo + periodo) % periodo / periodo; return (f < 0.5 ? f : 1 - f) * 2; };
      const enCasco = (x: number, y: number): boolean => { const nx = (x + 0.5 - cx) / (rxCabeza + grosorPelo), ny = (y + 0.5 - cyH) / (ryCabeza + grosorPelo); return nx * nx + ny * ny <= 1; };
      const lados = peinado === "melena" ? 0.55 : peinado === "coleta" ? 0.1 : 0.02;
      const cubre = (x: number, y: number): boolean => {
        if (!enCasco(x, y)) return false;
        const py = y + 0.5, nx = (x + 0.5 - cx) / rxCabeza;
        if (espaldas) return py < cyH + ryCabeza * (peinado === "corto" ? 0.55 : 1.1);
        if (py < cyH - ryCabeza * (chibi ? 0.3 : 0.42) + diente(x) * punta) return true;
        return Math.abs(nx) > 0.74 && py < cyH + ryCabeza * lados;
      };
      const pelear = (u: Mapa): void => {
        for (let y = Math.floor(cyH - ryCabeza - 2); y <= Math.ceil(cyH + ryCabeza + 1); y++) for (let x = Math.floor(cx - rxCabeza - 2); x <= Math.ceil(cx + rxCabeza + 2); x++) {
          if (!cubre(x, y)) continue;
          const nx = (x + 0.5 - cx) / rxCabeza, ny = (y + 0.5 - cyH) / ryCabeza, luz = -(nx * 0.75 + ny * 0.5);
          const arco = (y + 0.5) - (cyH - ryCabeza * 0.6 + nx * nx * ryCabeza * 0.3), brillo = Math.abs(arco) < 0.7 && nx < 0.35 && nx > -0.85 && x % periodo !== 0;
          const abajo = !cubre(x, y + 1), muesca = !espaldas && diente(x) < 0.25 && !cubre(x, y + punta + 1) && y + 0.5 > cyH - ryCabeza * 0.75;
          const raya = espaldas && ny > 0 && (x - Math.round(cx)) % periodo === 0;
          poner(u, x, y, brillo ? pelo[0] : luz < -0.5 || (abajo && nx > -0.2) || muesca || raya ? pelo[2] : pelo[1]);
        }
      };
      const cresta = (u: Mapa): void => {
        // Lados rapados con un punteado y la cresta por la línea media, con puntas por encima del cráneo.
        for (let y = Math.floor(cyH - ryCabeza); y < cyH + (espaldas ? ryCabeza * 0.6 : -ryCabeza * 0.3); y++) for (let x = Math.floor(cx - rxCabeza); x <= cx + rxCabeza; x++) if (leer(u, x, y) >>> 24 && y % 2 === 0 && (x + y) % 4 === 0) poner(u, x, y, pelo[2]);
        const xa = Math.round(cx - Math.max(1, rxCabeza * 0.24)), xb = Math.round(cx + Math.max(1, rxCabeza * 0.24)) - 1, fin = cyH + ryCabeza * (espaldas ? 0.75 : -0.4), alto2 = Math.max(1, Math.round(ryCabeza * 0.22));
        for (let x = xa; x <= xb; x++) {
          const tope = Math.round(cyH - ryCabeza - alto2 * ((x - xa) % 2 === 0 ? 1 : 0.5));
          for (let y = tope; y < fin; y++) poner(u, x, y, y === tope ? pelo[1] : x === xa ? pelo[0] : x === xb && xb > xa + 1 ? pelo[2] : pelo[1]);
        }
      };
      if (espaldas) {
        if (peinado === "calvo" || peinado === "cresta") { if (peinado === "cresta") cresta(cabeza); }
        else pelear(cabeza);
        // Melena por la espalda y coleta con su lazo, por delante del tronco.
        if (peinado === "melena") {
          const u = parte(), fin = (x: number): number => cyH + ryCabeza * 1.75 + diente(x) * punta * 1.5;
          for (let y = Math.round(cyH); y < cyH + ryCabeza * 1.75 + punta * 2; y++) for (let x = Math.floor(cx - rxCabeza * 1.06); x <= Math.ceil(cx + rxCabeza * 1.06); x++) { const px = x + 0.5, py = y + 0.5, ancho = rxCabeza * (1.04 - 0.16 * Math.max(0, (py - cyH) / (ryCabeza * 1.75))); if (py < fin(x) && Math.abs(px - cx) < ancho) poner(u, x, y, (x - Math.round(cx)) % periodo === 0 && py > cyH + ryCabeza * 0.5 ? pelo[2] : px > cx + ancho * 0.5 ? pelo[2] : px < cx - ancho * 0.6 ? pelo[0] : pelo[1]); }
        }
        if (peinado === "coleta") { const u = parte(); pintarCono(u, cx, cyH - ryCabeza * 0.2, cx + 0.3, cyH + ryCabeza * 1.75, Math.max(1.4, rxCabeza * 0.38), Math.max(1, rxCabeza * 0.2), pelo); pintarElipse(u, cx, cyH - ryCabeza * 0.25, Math.max(1, rxCabeza * 0.26), Math.max(1, rxCabeza * 0.2), masOscuro(masOscuro(pelo))); }
      } else {
        // Cara a la escala de la vista lateral: ojos con pestaña, iris en dos tonos y brillo; cejas, nariz y boca.
        const ojoY = Math.round(cyH + ryCabeza * (chibi ? 0.12 : 0.02));
        for (const lado of [-1, 1]) {
          const x0 = lado < 0 ? Math.round(cx) - separacion - ojoW : Math.round(cx) + separacion;
          for (let r = 0; r < ojoH; r++) for (let c = 0; c < ojoW; c++) poner(cabeza, x0 + c, ojoY + r, r === 0 ? oscuro : r >= ojoH - 1 && ojoH > 2 ? ojos[0] : ojos[1]);
          poner(cabeza, x0, ojoY + 1, blanco);
          if (!chibi) for (let c = -1; c <= ojoW; c++) if (c >= 0 || lado < 0) if (c < ojoW || lado > 0) poner(cabeza, x0 + c, ojoY - 2, pelo[2]);
        }
        if (!chibi) { poner(cabeza, Math.round(cx), ojoY + ojoH + (alta ? 1 : 0), piel[1]); if (alta) poner(cabeza, Math.round(cx), ojoY + ojoH, piel[1]); }
        const bocaY = Math.round(cyH + ryCabeza * (chibi ? 0.62 : 0.6)), largoBoca = Math.max(chibi ? 2 : 2, Math.round(rxCabeza * (chibi ? 0.26 : 0.34)));
        for (let c = 0; c < largoBoca; c++) poner(cabeza, Math.round(cx - largoBoca / 2) + c, bocaY, piel[2]);
        if (peinado === "cresta") cresta(cabeza);
        else if (peinado !== "calvo") pelear(cabeza);
        // Gafas o cinta de la cabeza: una franja con sus colores a su altura relativa en la cara, con un cristal sobre cada ojo.
        if (cajaAccCab && accesorioCabeza && cabezaPieza) { const ta = tonosDeCapa([accesorioCabeza], pelo), ya = Math.round(craneo + bote + (cajaAccCab.y - cabezaPieza.y) * (ryCabeza * 2) / Math.max(1, finCraneo - craneo)); for (let x = Math.round(cx - rxCabeza); x < cx + rxCabeza; x++) poner(cabeza, x, ya, ta[2]); for (const lado of [-1, 1]) { const x0 = lado < 0 ? Math.round(cx) - separacion - ojoW : Math.round(cx) + separacion; pintarCaja(cabeza, x0 - 1, ya - 1, x0 + ojoW, ya + 1, ta, 0); } }
      }
      const m = crearMapa(w, h);
      for (const u of partes) { if (estaVacio(u)) continue; pegarCopia(m, contornoDe(u, contorno)); pegar(m, u); }
      return m;
    };
    // Los pies se apoyan a la misma altura que en la vista lateral.
    const suelo = caja ? caja.y + caja.h : pies, c0 = calcularCaja(dibujar(false, 0, false)), baja = c0 ? suelo - (c0.y + c0.h) : 0, asentar = (m: Mapa): Mapa => baja ? redimensionarLienzo(m, w, h, 0, baja) : m;
    const capa = pj.capas[0]?.id ?? "base", creadas: string[] = [];
    const vistas: [string, string, string, boolean, boolean][] = [["andar_abajo", "Andar abajo", "walk_down", false, false], ["andar_arriba", "Andar arriba", "walk_up", true, false], ["reposo_abajo", "Reposo abajo", "idle_down", false, true], ["reposo_arriba", "Reposo arriba", "idle_up", true, true]];
    for (const [id, nombre, etiqueta, espaldas, quieto] of vistas) {
      const fotos = quieto ? [0, 1].map(paso => ({ ms: 420, capas: { [capa]: asentar(dibujar(espaldas, paso, true)) } })) : [0, 1, 2, 3].map(paso => ({ ms: 140, capas: { [capa]: asentar(dibujar(espaldas, paso, false)) } }));
      const anim: Animacion = { id, nombre, etiqueta, bucle: true, origen: "libre", claves: [], fotogramas: fotos };
      const i = pj.animaciones.findIndex(a => a.id === id); if (i >= 0) pj.animaciones[i] = anim; else pj.animaciones.push(anim);
      creadas.push(id);
    }
    return creadas;
  };
  const unirCajasDe = (ms: Mapa[]): Caja | null => ms.reduce<Caja | null>((c, m) => unirCajas(c, calcularCaja(m)), null);

  // ---- Retrato e icono del maniquí ----
  /** Medidas de la cabeza del retrato (en píxeles de un retrato de 48): radios, alto del centro, caída de hombros, anchos y tamaño de los ojos. */
  const BUSTO: Record<Proporcion, { rx: number; ry: number; cy: number; hombro: number; ancho: number; cuello: number; ojoW: number; ojoH: number }> = {
    chibi: { rx: 15, ry: 15, cy: 0.46, hombro: -1.5, ancho: 15, cuello: 0.3, ojoW: 5, ojoH: 7 },
    media: { rx: 11, ry: 13, cy: 0.4, hombro: 4.5, ancho: 19.5, cuello: 0.44, ojoW: 4, ojoH: 5 },
    alta: { rx: 10, ry: 12.5, cy: 0.39, hombro: 6.5, ancho: 18.5, cuello: 0.38, ojoW: 3.5, ojoH: 4 }
  };
  /**
   * Dibuja el retrato (un busto de tres cuartos) o el icono (la cabeza) de un maniquí a la resolución de la estampa, por capas y con los colores
   * clave de su paleta, para que las variantes los cambien: su peinado, su cara (ojos con brillo, cejas, nariz y boca), su ropa y sus mangas.
   * Si la cabeza o el torso llevan una capa «accesorio» (gafas, cinta, bufanda), se llevan a su sitio. El contorno es selectivo: del tono oscuro
   * de cada material por el lado de la luz y del color de contorno por el de la sombra.
   */
  export const generarRetratoDeManiqui = (pj: Personaje, e: Estampa, tipo: "retrato" | "icono" = e === pj.icono ? "icono" : "retrato"): void => {
    const g = comoObj(pj.generador), pr = cad(g.proporcion);
    const prop: Proporcion = pr === "media" || pr === "alta" ? pr : pr === "chibi" ? "chibi" : (() => { const c = pj.piezas.cabeza?.capas.cuerpo ? calcularCaja(pj.piezas.cabeza.capas.cuerpo) : null, a = altoDeEsqueleto(pj); return !c ? "chibi" : c.h / a > 0.3 ? "chibi" : c.h / a > 0.17 ? "media" : "alta"; })();
    const peinado = peinadoDe(pj), mangas = cad(g.mangas, pj.piezas.antebrazo_d?.capas.ropa ? "largas" : pj.piezas.brazo_d?.capas.ropa || !pj.esqueleto.huesos.length ? "cortas" : "sin");
    const colores = (id: string, i: number): string[] => pj.paleta.rampas.find(r => r.id === id)?.colores ?? RAMPAS_BASE[i].colores;
    const piel = tonos(colores("piel", 0)), pelo = tonos(colores("pelo", 1)), ropa = tonos(colores("ropa", 3)), det = tonos(colores("detalle", 7)), co = colores("ojos", 2), ojos = [hexAColor(co[0]), hexAColor(co[1] ?? co[0])];
    const contorno = hexAColor(pj.contorno, rgba(12, 13, 22)), blanco = blancoPuro, W = e.w, H = e.h, b = BUSTO[prop], chibi = prop === "chibi", alta = prop === "alta";
    // Escala: en el retrato, un busto que llena la estampa; en el icono, la cabeza con su pelo ocupa casi todo el alto.
    const icono = tipo === "icono", arriba = peinado === "cresta" ? (chibi ? 7 : 6) : chibi ? 3 : 2.4, k = icono ? (H - 2) / (b.ry * 2 + arriba) : Math.min(W, H) / 48;
    const rx = b.rx * k, ry = b.ry * k, hx = W / 2 + (icono ? 0 : 0.5 * k), hy = icono ? 1 + (b.ry + arriba) * k : H * b.cy, P = (v: number): number => v * k;
    const capas: Record<string, Mapa> = {}, idCapa = (id: string): string => pj.capas.some(c => c.id === id) ? id : pj.capas[0]?.id ?? "base";
    const capa = (id: string): Mapa => (capas[idCapa(id)] ??= crearMapa(W, H));
    const cuerpo = capa("cuerpo"), traje = capa("ropa"), cara = capa("cara"), mechas = capa("pelo");
    // ---- Cabeza: cráneo y, en media y alta, mandíbula que se estrecha hacia la barbilla (de tres cuartos, mirando a la derecha) ----
    const enElipse = (px: number, py: number, cx: number, cy: number, ax: number, ay: number): boolean => { const nx = (px - cx) / ax, ny = (py - cy) / ay; return nx * nx + ny * ny <= 1; };
    const y0 = hy + ry * 0.1, barbillaY = hy + ry * (chibi ? 0.98 : 1), barbillaX = hx + rx * (chibi ? 0.05 : 0.2);
    const enCabeza = (x: number, y: number): boolean => {
      const px = x + 0.5, py = y + 0.5;
      if (chibi || py <= y0) return enElipse(px, py, hx, hy, rx, ry);
      const u = (py - y0) / (barbillaY - y0); if (u > 1) return false;
      const borde = rx * Math.sqrt(Math.max(0, 1 - ((y0 - hy) / ry) ** 2)), atras = hx - borde + (barbillaX - rx * 0.35 - (hx - borde)) * Math.pow(u, 2.2), delante = hx + borde + (barbillaX + rx * 0.16 - (hx + borde)) * Math.pow(u, 1.35);
      return px >= atras && px <= delante;
    };
    // Hombros y pecho: de la base del cuello hacia fuera, con el hombro redondeado.
    const hombroY = chibi ? hy + ry + P(b.hombro) : hy + ry + P(b.hombro), mitadCuello = rx * b.cuello, mitadHombros = P(b.ancho), cxT = hx - P(1), caida = P(chibi ? 4 : 7);
    const anchoEn = (py: number): number => { const t = (py - hombroY) / caida; return t < 0 ? -1 : mitadCuello + (mitadHombros - mitadCuello) * (t >= 1 ? 1 : Math.sqrt(t * (2 - t))); };
    const enTorso = (x: number, y: number): boolean => { const hw = anchoEn(y + 0.5); return hw >= 0 && Math.abs(x + 0.5 - cxT) <= hw; };
    const brazo = mitadHombros - P(chibi ? 3.5 : 4.5), axila = hombroY + P(chibi ? 4 : 6.5);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5;
      // Cuello, por debajo de la cabeza; la sombra que deja la barbilla, en el tono oscuro.
      if (!chibi && py > hy + ry * 0.4 && py < hombroY + P(3) && px >= hx - rx * b.cuello * 1.05 && px <= hx + rx * b.cuello * 0.62) poner(cuerpo, x, y, enCabeza(x, y - Math.max(1, Math.round(P(2)))) ? piel[2] : px < hx - rx * b.cuello * 0.7 ? piel[0] : piel[1]);
      if (enTorso(x, y)) { const dx = px - cxT, lado = Math.abs(dx) > brazo && py > axila; poner(cuerpo, x, y, lado ? (dx < 0 ? piel[0] : piel[2]) : dx > mitadHombros * 0.55 ? piel[2] : piel[1]); }
      if (enCabeza(x, y)) { const nx = (px - hx) / rx, ny = (py - hy) / ry, luz = -(nx * 0.62 + ny * 0.55); poner(cuerpo, x, y, luz < -0.6 || (!chibi && py > barbillaY - P(1.2) && nx > -0.2) ? piel[1] : piel[0]); }
    }
    // Oreja del lado de atrás, a la altura de los ojos.
    if (!chibi || !icono) { const ox = hx - rx * (chibi ? 0.62 : 0.6), oy = hy + ry * (chibi ? 0.2 : 0.16), orx = Math.max(1, rx * 0.15), ory = Math.max(1.5, ry * 0.19); for (let y = Math.floor(oy - ory); y <= Math.ceil(oy + ory); y++) for (let x = Math.floor(ox - orx); x <= Math.ceil(ox + orx); x++) if (enElipse(x + 0.5, y + 0.5, ox, oy, orx, ory)) { const delante = !enElipse(x + 1.5, y + 0.5, ox, oy, orx, ory); poner(cuerpo, x, y, delante ? piel[1] : x + 0.5 > ox - orx * 0.2 && Math.abs(y + 0.5 - oy) < ory * 0.45 ? piel[2] : piel[0]); } }
    // ---- Ropa: camisa con el escote, pliegues de la axila y un broche; sin mangas, solo el centro del pecho ----
    const escote = (x: number, y: number): boolean => { const px = x + 0.5 - (hx - rx * 0.08), py = y + 0.5 - hombroY, prof = P(chibi ? 2.5 : alta ? 3.5 : 6); return chibi || alta ? enElipse(px, py, 0, -P(1), mitadCuello * 1.05, prof) : py < prof && Math.abs(px) < mitadCuello * 1.1 * (1 - py / prof); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!enTorso(x, y) || escote(x, y)) continue;
      const px = x + 0.5, py = y + 0.5, dx = px - cxT, enBrazo = Math.abs(dx) > brazo && py > axila;
      if (mangas === "sin" && (enBrazo || Math.abs(dx) > brazo - P(chibi ? 1 : 2))) continue;
      const arriba = !enTorso(x, y - 1) || escote(x, y - 1), izquierda = !enTorso(x - 1, y);
      let t = dx > mitadHombros * 0.55 ? ropa[2] : ropa[1];
      if ((arriba && dx < mitadHombros * 0.3) || izquierda) t = ropa[0];
      if (enBrazo && dx > 0) t = ropa[2];
      if (Math.abs(Math.abs(dx) - brazo) < 0.5 && py > axila - P(1)) t = ropa[2];
      if (!enTorso(x, y + 1) && y + 1 < H) t = ropa[2];
      poner(traje, x, y, t);
    }
    // Borde del escote y broche con el color de detalle.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (leer(traje, x, y) >>> 24 && (escote(x, y - 1) || escote(x - 1, y) || escote(x + 1, y)) && y + 0.5 > hombroY - P(2)) poner(traje, x, y, ropa[2]);
    if (!icono && mangas !== "sin") { const bx = Math.round(hx - rx * 0.08 - 0.5), by = Math.round(hombroY + P(chibi ? 3.5 : alta ? 4.5 : 7)); if (by < H - 1) { poner(traje, bx, by, det[0]); poner(traje, bx + 1, by, det[1]); if (k >= 1.5) { poner(traje, bx, by + 1, det[1]); poner(traje, bx + 1, by + 1, det[2]); } } }
    // ---- Cara: ojos con brillo (el de delante entero y el de atrás más estrecho), cejas, nariz y boca ----
    const ojoH = Math.max(2, Math.round(P(b.ojoH))), ojoW = Math.max(1, Math.round(P(b.ojoW))), ojoY = Math.round(hy + ry * (chibi ? 0.2 : 0.1) - ojoH / 2);
    const ojo = (x0: number, ancho: number, delante: boolean): void => {
      for (let r = 0; r < ojoH; r++) for (let c = 0; c < ancho; c++) poner(cara, x0 + c, ojoY + r, r === 0 ? contorno : r < ojoH * 0.55 ? ojos[1] : ojos[0]);
      // Pestaña que sale hacia fuera, blanco del ojo del lado de la nariz y brillo arriba, del lado de la luz.
      poner(cara, delante ? x0 + ancho : x0 - 1, ojoY + (chibi && ojoH > 3 ? 1 : 0), contorno); if (chibi && ojoH > 4) poner(cara, delante ? x0 + ancho : x0 - 1, ojoY, contorno);
      if (ancho >= 4 && ojoH >= 4) for (let r = 1; r < ojoH - 1; r++) poner(cara, delante ? x0 : x0 + ancho - 1, ojoY + r, blanco);
      if (ojoH >= 3) { const bx = delante ? x0 + (ancho >= 4 ? 1 : 0) : x0; poner(cara, bx, ojoY + 1, blanco); if (ojoH >= 6 && ancho >= 3) poner(cara, bx + 1, ojoY + 1, blanco); if (ojoH >= 6) poner(cara, delante ? x0 + ancho - 1 : x0 + ancho - 1, ojoY + ojoH - 2, blanco); }
    };
    const eDelante = Math.round(hx + rx * (chibi ? 0.26 : 0.3)), anchoAtras = Math.max(1, ojoW - 1), eAtras = Math.round(hx - rx * (chibi ? 0.4 : 0.36));
    ojo(eDelante, ojoW, true); ojo(eAtras, anchoAtras, false);
    const cejaY = ojoY - Math.max(2, Math.round(P(chibi ? 2.2 : 2.6)));
    for (let c = -1; c <= ojoW; c++) poner(cara, eDelante + c, cejaY + (c >= ojoW - 1 && ojoW > 2 ? 1 : 0), pelo[2]);
    for (let c = 0; c <= anchoAtras; c++) poner(cara, eAtras + c - 1, cejaY + (c === 0 && anchoAtras > 1 ? 1 : 0), pelo[2]);
    const narizX = Math.round(hx + rx * (chibi ? 0.42 : 0.62)), narizY = Math.round(hy + ry * (chibi ? 0.46 : 0.42));
    poner(cara, narizX, narizY, piel[1]); if (!chibi && k >= 0.9) { poner(cara, narizX - 1, narizY, piel[2]); if (alta || k >= 1.5) poner(cara, narizX, narizY - 1, piel[1]); }
    const bocaY = Math.round(hy + ry * (chibi ? 0.64 : 0.68)), boca0 = Math.round(hx + rx * (chibi ? 0.08 : 0.2)), largoBoca = Math.max(1, Math.round(rx * (chibi ? 0.3 : 0.28)));
    for (let c = 0; c < largoBoca; c++) poner(cara, boca0 + c, bocaY, piel[2]);
    if (largoBoca >= 3) { poner(cara, boca0 - 1, bocaY - 1, piel[1]); if (k >= 1.5) for (let c = 1; c < largoBoca - 1; c++) poner(cara, boca0 + c, bocaY + 1, piel[1]); }
    // ---- Pelo ----
    const grosor = P(chibi ? 2.2 : 1.7), periodo = Math.max(2, Math.round(P(chibi ? 4.5 : 3.6))), punta = Math.max(1, P(chibi ? 3 : 2.4));
    const diente = (x: number): number => { const f = ((x - Math.round(hx)) % periodo + periodo) % periodo / periodo; return (f < 0.5 ? f : 1 - f) * 2; };
    const flequillo = (x: number): number => { const f = (x + 0.5 - (hx - rx)) / (2 * rx); return hy - ry * (chibi ? 0.16 + 0.12 * f : 0.34 + 0.06 * f) + diente(x) * punta; };
    const largoLados = peinado === "melena" ? 0.75 : peinado === "coleta" ? 0.3 : 0.08, nuca = peinado === "corto" ? 0.38 : 0.9;
    const enPelo = (x: number, y: number): boolean => {
      const px = x + 0.5, py = y + 0.5;
      if (!enElipse(px, py, hx, hy - ry * 0.02, rx + grosor, ry + grosor)) return false;
      if (py < flequillo(x)) return true;
      // Por detrás de la oreja baja hasta la nuca; por delante de la oreja, un mechón hasta su altura; en la sien de delante, una franja.
      if (px < hx - rx * 0.62) return py < hy + ry * nuca;
      if (px < hx - rx * 0.46) return py < hy + ry * (peinado === "corto" ? -0.02 : largoLados);
      if (px < hx - rx * 0.22) return py < hy - ry * (peinado === "corto" ? 0.02 : 0.16);
      return px > hx + rx * 0.8 && py < hy + ry * (largoLados * 0.6 + (peinado === "corto" ? -0.05 : 0.05));
    };
    const crestaX = (x: number): boolean => x + 0.5 > hx - rx * 0.85 && x + 0.5 < hx + rx * 0.55;
    if (peinado === "cresta") {
      // Lados rapados: un punteado del tono oscuro sobre el cráneo; la cresta, en puntas inclinadas hacia la nuca.
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (enCabeza(x, y) && y + 0.5 < flequillo(x) - punta * 0.5 && y % 2 === 0 && (x + y) % 4 === 0) poner(mechas, x, y, pelo[2]);
      const alto = P(chibi ? 6 : 5), paso = Math.max(2, Math.round(P(chibi ? 4 : 3.2)));
      for (let x = Math.floor(hx - rx * 0.85); x <= Math.ceil(hx + rx * 0.55); x++) {
        if (!crestaX(x)) continue;
        const base = Math.floor(hy - ry * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - hx) / rx) ** 2))) + Math.max(1, Math.round(P(1.5))), fase = (((Math.round(hx + rx) - x) % paso) + paso) % paso / paso, h2 = Math.round(alto * (0.45 + 0.55 * (1 - fase)) * (0.65 + 0.35 * Math.min(1, (x + 0.5 - (hx - rx * 0.85)) / (rx * 0.6))));
        for (let y = base - h2; y <= base; y++) poner(mechas, x, y, y === base - h2 ? pelo[1] : fase < 0.25 && y < base - 1 ? pelo[0] : fase > 0.7 || y === base ? pelo[2] : pelo[1]);
      }
    } else if (peinado !== "calvo") {
      // Lo que cae por detrás del cuerpo: melena hasta abajo, coleta atada en la nuca, o el pelo corto de la nuca.
      const detras = crearMapa(W, H);
      if (peinado === "melena") {
        const fin = (x: number): number => hy + ry * 2.15 + diente(x) * punta * 1.4;
        for (let y = Math.floor(hy - ry * 0.3); y < H; y++) for (let x = Math.floor(hx - rx * 1.3); x <= Math.ceil(hx + rx * 1.05); x++) { const px = x + 0.5, py = y + 0.5, ancho = rx * (1.12 + 0.12 * Math.min(1, Math.max(0, (py - hy) / ry))); if (py < fin(x) && px > hx - ancho - rx * 0.12 && px < hx + ancho * 0.82 && (py > hy || enElipse(px, py, hx - rx * 0.1, hy, rx * 1.2, ry * 1.1))) poner(detras, x, y, px > hx + rx * 0.4 ? pelo[2] : (x + Math.round(hx)) % periodo === 0 ? pelo[2] : pelo[1]); }
      } else if (peinado === "coleta") {
        pintarCono(detras, hx - rx * 1.0, hy - ry * 0.15, hx - rx * (chibi ? 1.25 : 1.32), hy + ry * (chibi ? 1.1 : 1.55), Math.max(1.4, rx * 0.32), Math.max(1, rx * 0.14), pelo);
      } else pintarElipse(detras, hx - rx * 0.45, hy + ry * 0.4, rx * 0.55, ry * 0.5, masOscuro(pelo));
      for (let i = 0; i < detras.u.length; i++) if (detras.u[i] >>> 24 && !(cuerpo.u[i] >>> 24) && !(traje.u[i] >>> 24)) mechas.u[i] = detras.u[i];
      // Raya oscura donde el pelo de atrás toca el cuerpo, para que se lea por detrás.
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (detras.u[i] >>> 24 && mechas.u[i] >>> 24) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (dentro(cuerpo, x + dx, y + dy) && ((cuerpo.u[i + dy * W + dx] >>> 24) || (traje.u[i + dy * W + dx] >>> 24))) { mechas.u[i] = pelo[2]; break; } } }
      // Casquete con flequillo en puntas, brillo en arco sobre la coronilla y mechones oscuros en las muescas.
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!enPelo(x, y)) continue;
        const px = x + 0.5, py = y + 0.5, nx = (px - hx) / rx, ny = (py - hy) / ry, luz = -(nx * 0.7 + ny * 0.55);
        const arco = py - (hy - ry * (chibi ? 0.58 : 0.62) + nx * nx * ry * 0.32), brillo = Math.abs(arco) < Math.max(0.6, P(0.9)) && nx < 0.45 && nx > -0.9 && (x % periodo) !== 0;
        const muesca = diente(x) < 0.2 && py > flequillo(x) - punta * 2.2 && py < flequillo(x);
        const abajo = !enPelo(x, y + 1), sombra = luz < -0.55 || (abajo && nx > -0.1) || muesca;
        poner(mechas, x, y, brillo ? pelo[0] : sombra ? pelo[2] : pelo[1]);
        // Sombra del flequillo sobre la frente.
        if (abajo && enCabeza(x, y + 1) && !(leer(cara, x, y + 1) >>> 24)) poner(cuerpo, x, y + 1, piel[1]);
      }
      if (peinado === "coleta") { const lx = hx - rx * 0.98, ly = hy - ry * 0.15; pintarElipse(mechas, lx, ly, Math.max(1, rx * 0.17), Math.max(1, rx * 0.17), masOscuro(masOscuro(pelo))); }
      if (peinado === "melena" && !icono) pintarCono(mechas, hx - rx * 0.92, hy + ry * 0.2, hx - rx * 1.02, hy + ry * 1.8, Math.max(1.2, rx * 0.22), Math.max(0.8, rx * 0.1), pelo);
    }
    // ---- Accesorios: los de la cabeza (gafas, cinta) se llevan a la cara; el del torso (bufanda), como una banda al cuello ----
    const accCab = pj.piezas.cabeza?.capas.accesorio, cabPieza = pj.piezas.cabeza?.capas.cuerpo, cAcc = accCab ? calcularCaja(accCab) : null, cCab = cabPieza ? calcularCaja(cabPieza) : null;
    if (accCab && cAcc && cCab) { const acc = capa("accesorio"), sx = cCab.w / (rx * 2), sy = cCab.h / (ry * 2 + (chibi ? 0 : rx * b.cuello)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = leer(accCab, Math.floor(cCab.x + (x + 0.5 - (hx - rx)) * sx), Math.floor(cCab.y + (y + 0.5 - (hy - ry)) * sy)); if (c >>> 24) poner(acc, x, y, c); } }
    const accTorso = pj.piezas.torso?.capas.accesorio;
    if (accTorso && !estaVacio(accTorso) && !icono) { const t = tonosDeCapa([accTorso], ropa), acc = capa("accesorio"), y1 = Math.round(hombroY - P(1)), y2 = Math.round(hombroY + P(chibi ? 2.5 : 3)); for (let y = y1; y <= y2; y++) for (let x = 0; x < W; x++) if (enTorso(x, y) || (y < hombroY + P(1) && Math.abs(x + 0.5 - hx) < mitadCuello * 1.3)) poner(acc, x, y, y === y1 ? t[0] : y === y2 ? t[2] : t[1]); }
    // ---- Contorno selectivo, en la capa de abajo ----
    const junto = crearMapa(W, H); for (const m of Object.values(capas)) pegar(junto, m);
    const oscuroDe = new Map<number, number>(); for (const r of pj.paleta.rampas) { const cs = r.colores.map(c => hexAColor(c)); for (const c of cs) oscuroDe.set(c & 0xffffff, cs[cs.length - 1]); }
    const borde = crearMapa(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (junto.u[y * W + x] >>> 24) continue;
      const der = leer(junto, x + 1, y), deb = leer(junto, x, y + 1), izq = leer(junto, x - 1, y), enc = leer(junto, x, y - 1);
      if (!((der | deb | izq | enc) >>> 24)) continue;
      // Por arriba y por la izquierda (el lado de la luz), el tono más oscuro del material vecino; por abajo y por la derecha, el contorno.
      const luz = (izq >>> 24) || (enc >>> 24) ? 0 : (der >>> 24) ? der : deb;
      borde.u[y * W + x] = luz ? oscuroDe.get(luz & 0xffffff) ?? contorno : contorno;
    }
    pegar(borde, cuerpo); capas[idCapa("cuerpo")] = borde;
    // Mirando a la izquierda, el retrato se voltea.
    e.capas = {};
    for (const [id, m] of Object.entries(capas)) if (!estaVacio(m)) e.capas[id] = pj.mira === "izquierda" ? espejoH(m) : m;
  };
}
