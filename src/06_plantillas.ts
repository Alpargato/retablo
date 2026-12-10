// Plantillas de animación: generan fotogramas clave a partir del esqueleto, según el arma y el movimiento.
// Las poses se describen de forma «semántica» (ángulos de brazos, apoyo de los pies, ángulo del arma)
// y se resuelven contra las medidas reales del esqueleto con cinemática inversa.
namespace Retablo {
  export const MOVIMIENTOS = ["reposo", "andar", "correr", "ataque", "habilidad", "golpe", "muerte", "victoria", "guardia"] as const;
  export type Movimiento = typeof MOVIMIENTOS[number];
  export const ETIQUETAS: Record<string, string> = { reposo: "idle", andar: "walk", correr: "run", ataque: "attack", habilidad: "skill", golpe: "hit", muerte: "death", victoria: "victory", guardia: "guard" };
  export const NOMBRES_MOVIMIENTO: Record<string, string> = { reposo: "Reposo", andar: "Andar", correr: "Correr", ataque: "Ataque", habilidad: "Habilidad", golpe: "Golpe", muerte: "Muerte", victoria: "Victoria", guardia: "Guardia" };
  export const NOMBRES_ARMA: Record<string, string> = { espada: "Espada", katana: "Katana", rifle: "Rifle", pistola: "Pistola", canon: "Cañón pesado", punos: "Puños", baston: "Bastón", lanzar: "Lanzamiento", apoyo: "Curar / apoyo" };
  /** Huesos que las plantillas saben mover. Un esqueleto sin alguno de ellos sigue funcionando: se ignora. */
  export const HUESOS_PLANTILLA = ["cadera", "torso", "cabeza", "brazo_d", "antebrazo_d", "mano_d", "arma", "brazo_t", "antebrazo_t", "mano_t", "muslo_d", "pierna_d", "pie_d", "muslo_t", "pierna_t", "pie_t"];

  /** Apoyo de un pie: avance y elevación en fracciones del largo de la pierna, y giro del pie en grados. */
  type Pie = [number, number, number?];
  interface Semi {
    cad?: { a?: number; dx?: number; dy?: number };
    /** Altura de la cadera sobre el suelo en fracciones del largo de la pierna (sustituye a cad.dy). */
    alturaCadera?: number;
    tor?: number; cab?: number;
    bd?: number; ad?: number; md?: number;
    bt?: number; at?: number; mt?: number;
    /** Ángulo absoluto del arma: 0 apunta al frente, -90 hacia arriba. */
    arma?: number; armaOculta?: boolean;
    /** La mano trasera busca el segundo agarre del arma. */
    dosManos?: boolean;
    pieD?: Pie; pieT?: Pie;
    /** Ángulos directos de las piernas (muslo, pierna y pie de cada lado) cuando el personaje no pisa el suelo. */
    fk?: { msd: number; pd: number; pid?: number; mst: number; pt: number; pit?: number };
  }
  type ClaveSemi = [number, Semi, Curva?];
  interface Receta { n: number; ms: number[]; bucle: boolean; claves: ClaveSemi[] }

  const POSTURAS: Record<string, Semi> = {
    espada: { bd: -20, ad: -75, arma: -52, bt: 22, at: -35 },
    katana: { bd: -32, ad: -68, arma: -38, dosManos: true },
    rifle: { bd: -22, ad: -78, arma: 14, dosManos: true },
    pistola: { bd: -15, ad: -110, arma: -62, bt: 16, at: -28 },
    canon: { bd: 16, ad: -78, arma: 2, dosManos: true, tor: -3 },
    punos: { bd: -35, ad: -105, bt: -58, at: -92, tor: 4 },
    baston: { bd: -35, ad: -60, arma: -84, bt: 16, at: -30 },
    lanzar: { bd: -10, ad: -62, arma: -30, bt: 20, at: -40 },
    apoyo: { bd: -8, ad: -25, arma: -20, bt: 10, at: -22 }
  };
  const PLANTADO: Semi = { cad: { dy: 0.04 }, pieD: [-0.12, 0], pieT: [0.2, 0] };
  const unir = (...partes: Semi[]): Semi => {
    const r: Semi = {};
    for (const p of partes) { Object.assign(r, p); }
    // La cadera se combina campo a campo para que una parte pueda cambiar solo dx o dy.
    const cad: { a?: number; dx?: number; dy?: number } = {};
    for (const p of partes) if (p.cad) Object.assign(cad, p.cad);
    r.cad = cad;
    return r;
  };

  const recetaDe = (mov: Movimiento, arma: string): Receta => {
    const base = POSTURAS[arma] ?? POSTURAS.punos, dosManos = base.dosManos === true;
    const S = (...x: Semi[]): Semi => unir(PLANTADO, base, ...x);
    const mas = (v: number | undefined, d: number): number => (v ?? 0) + d;
    switch (mov) {
      case "reposo":
        return { n: 4, ms: [170, 170, 170, 170], bucle: true, claves: [
          [0, S()],
          [0.5, S({ cad: { dy: 0.11 }, tor: mas(base.tor, 2), bd: mas(base.bd, 3), ad: mas(base.ad, -3), bt: mas(base.bt, 3), arma: mas(base.arma, 2) })]
        ] };
      case "andar": {
        const fd = dosManos ? 0.25 : 0.5, s = 0.34;
        const paso = (fase: number): Semi => ({ bd: mas(base.bd, 18 * fd * fase), bt: mas(base.bt, -24 * fase), arma: mas(base.arma, 3 * fase) });
        return { n: 6, ms: [110, 110, 110, 110, 110, 110], bucle: true, claves: [
          [0, S(paso(1), { cad: { dy: 0.09 }, pieD: [s, 0, -12], pieT: [-s, 0.02, 18] }), "lineal"],
          [0.25, S(paso(0), { cad: { dy: 0 }, pieD: [0, 0], pieT: [0.06, 0.24, 8] }), "lineal"],
          [0.5, S(paso(-1), { cad: { dy: 0.09 }, pieD: [-s, 0.02, 18], pieT: [s, 0, -12] }), "lineal"],
          [0.75, S(paso(0), { cad: { dy: 0 }, pieD: [0.06, 0.24, 8], pieT: [0, 0] }), "lineal"]
        ] };
      }
      case "correr": {
        const fd = dosManos ? 0.3 : 0.9, s = 0.52, tor = mas(base.tor, 13);
        const paso = (fase: number): Semi => ({ tor, bd: mas(base.bd, 38 * fd * fase), ad: mas(base.ad, dosManos ? 0 : -18), bt: mas(base.bt, -46 * fase), at: mas(base.at, -30), arma: mas(base.arma, 6 * fase) });
        return { n: 6, ms: [80, 80, 80, 80, 80, 80], bucle: true, claves: [
          [0, S(paso(1), { cad: { dy: 0.16 }, pieD: [s, 0.02, -16], pieT: [-s - 0.05, 0.24, 48] }), "lineal"],
          [0.25, S(paso(0), { cad: { dy: -0.02 }, pieD: [0, 0, 10], pieT: [0.12, 0.46, 24] }), "lineal"],
          [0.5, S(paso(-1), { cad: { dy: 0.16 }, pieD: [-s - 0.05, 0.24, 48], pieT: [s, 0.02, -16] }), "lineal"],
          [0.75, S(paso(0), { cad: { dy: -0.02 }, pieD: [0.12, 0.46, 24], pieT: [0, 0, 10] }), "lineal"]
        ] };
      }
      case "golpe":
        return { n: 3, ms: [80, 120, 140], bucle: false, claves: [
          [0, S({ cad: { dx: -0.14, dy: 0.08 }, tor: -17, cab: -12, bd: mas(base.bd, 24), bt: mas(base.bt, 34), arma: mas(base.arma, 18), pieD: [-0.3, 0], pieT: [0.12, 0.05] })],
          [0.5, S({ cad: { dx: -0.22, dy: 0.14 }, tor: -9, cab: 10, bd: mas(base.bd, 12), bt: mas(base.bt, 18), arma: mas(base.arma, 8), pieD: [-0.38, 0], pieT: [0.02, 0] })],
          [1, S()]
        ] };
      case "muerte":
        return { n: 5, ms: [100, 120, 130, 160, 420], bucle: false, claves: [
          [0, S({ cad: { dx: -0.12, dy: 0.06 }, tor: -18, cab: -14, bd: mas(base.bd, 25), bt: mas(base.bt, 30), pieD: [-0.28, 0], dosManos: false })],
          [0.25, S({ cad: { dx: 0.05, dy: 0.34, a: -14 }, tor: -22, cab: -20, bd: -70, ad: -40, bt: -95, at: -30, arma: mas(base.arma, 50), pieD: [-0.42, 0], pieT: [0.05, 0], dosManos: false })],
          [0.5, S({ cad: { dx: 0.25, a: -52 }, alturaCadera: 0.72, tor: -12, cab: -16, bd: -110, ad: -30, bt: -130, at: -25, arma: 30, dosManos: false, fk: { msd: 40, pd: 42, pid: -20, mst: 10, pt: 48, pit: -10 } }), "lineal"],
          [0.75, S({ cad: { dx: 0.5, a: -88 }, alturaCadera: 0.46, tor: -3, cab: 14, bd: -62, ad: -12, bt: -150, at: -18, arma: 4, dosManos: false, fk: { msd: -2, pd: 20, pid: -30, mst: 8, pt: 6, pit: -40 } }), "entrada"],
          [1, S({ cad: { dx: 0.55, a: -90 }, alturaCadera: 0.42, tor: -2, cab: 6, bd: -40, ad: -8, bt: -165, at: -10, arma: 2, dosManos: false, fk: { msd: -2, pd: 6, pid: -45, mst: 6, pt: -2, pit: -55 } })]
        ] };
      case "victoria": {
        // El brazo del arma se alza; con armas largas se alza menos y con el cañón se alza el brazo libre.
        const alza = (brazo: number, ante: number): Semi => arma === "canon" ? { bt: brazo, at: ante } : arma === "baston" ? { bd: brazo * 0.62, ad: ante - 30 } : { bd: brazo, ad: ante };
        const arriba: Semi = arma === "canon" ? { dosManos: false, cab: -6 } : { arma: arma === "baston" ? -76 : -92, bt: mas(POSTURAS.apoyo.bt, 6), at: -40, dosManos: false, cab: -6 };
        return { n: 6, ms: [110, 110, 110, 110, 110, 110], bucle: true, claves: [
          [0, S(arriba, alza(-168, -14), { cad: { dy: 0.04 } })],
          [0.25, S(arriba, alza(-150, -30), { cad: { dy: 0.2 }, tor: 5 })],
          [0.55, S(arriba, alza(-174, -6), { cad: { dy: -0.3 }, pieD: [-0.1, 0.26, 20], pieT: [0.18, 0.3, 20], tor: -4 }), "salida"],
          [0.8, S(arriba, alza(-168, -14), { cad: { dy: 0.16 }, tor: 4 }), "entrada"]
        ] };
      }
      case "guardia": {
        const brazos: Record<string, Semi> = {
          espada: { bd: -72, ad: -70, arma: -102, bt: -30, at: -70 }, katana: { bd: -78, ad: -52, arma: -112 }, rifle: { bd: -55, ad: -72, arma: -68 },
          pistola: { bd: -50, ad: -100, arma: -82, bt: -55, at: -85 }, canon: { bd: 4, ad: -84, arma: -22 }, punos: { bd: -62, ad: -112, bt: -78, at: -100 },
          baston: { bd: -72, ad: -40, arma: -100, bt: -60, at: -62 }, lanzar: { bd: -60, ad: -100, bt: -72, at: -95, arma: -80 }, apoyo: { bd: -60, ad: -100, bt: -72, at: -95, arma: -80 }
        };
        const g = S(brazos[arma] ?? brazos.punos, { cad: { dy: 0.16, dx: -0.04 }, tor: mas(base.tor, 7), cab: 3, pieD: [-0.24, 0], pieT: [0.28, 0] });
        return { n: 3, ms: [80, 110, 220], bucle: false, claves: [[0, S()], [0.5, g, "salida"], [1, g]] };
      }
      case "ataque": return recetaAtaque(arma, S);
      default: return recetaHabilidad(arma, S);
    }
  };

  const recetaAtaque = (arma: string, S: (...x: Semi[]) => Semi): Receta => {
    const paso: Semi = { pieT: [0.46, 0], pieD: [-0.2, 0, 14] };
    switch (arma) {
      case "espada": return { n: 5, ms: [100, 80, 60, 90, 130], bucle: false, claves: [
        [0, S({ bd: -150, ad: -45, arma: -135, tor: -6, cad: { dx: -0.06 } })],
        [0.25, S({ bd: -166, ad: -40, arma: -150, tor: -9, cad: { dx: -0.1 } })],
        [0.5, S(paso, { bd: -78, ad: -8, arma: -8, tor: 13, cad: { dx: 0.2, dy: 0.1 } }), "entrada"],
        [0.75, S(paso, { bd: -40, ad: -12, arma: 36, tor: 19, cad: { dx: 0.24, dy: 0.14 } }), "salida"],
        [1, S()]
      ] };
      case "katana": return { n: 6, ms: [100, 90, 50, 60, 110, 130], bucle: false, claves: [
        [0, S({ bd: 28, ad: -92, arma: -172, tor: 10, cad: { dx: -0.08, dy: 0.14 }, dosManos: false, bt: -20, at: -60 })],
        [0.2, S({ bd: 34, ad: -96, arma: -178, tor: 13, cad: { dx: -0.12, dy: 0.18 }, dosManos: false, bt: -24, at: -62 })],
        [0.4, S(paso, { bd: -72, ad: -18, arma: -18, tor: 12, cad: { dx: 0.24, dy: 0.12 }, dosManos: false, bt: 30, at: -30 }), "entrada"],
        [0.6, S(paso, { bd: -122, ad: -8, arma: -78, tor: 16, cad: { dx: 0.28, dy: 0.12 }, dosManos: false, bt: 40, at: -30 }), "salida"],
        [0.8, S(paso, { bd: -128, ad: -8, arma: -84, tor: 15, cad: { dx: 0.26, dy: 0.1 }, dosManos: false, bt: 40, at: -30 })],
        [1, S()]
      ] };
      case "rifle": return { n: 4, ms: [90, 60, 100, 120], bucle: false, claves: [
        [0, S({ bd: -56, ad: -54, arma: 0, cab: 2 })],
        [1 / 3, S({ bd: -50, ad: -60, arma: -6, cad: { dx: -0.06 }, tor: -5 }), "escalon"],
        [2 / 3, S({ bd: -56, ad: -54, arma: 0, cab: 2 })],
        [1, S()]
      ] };
      case "pistola": return { n: 4, ms: [80, 60, 100, 120], bucle: false, claves: [
        [0, S({ bd: -86, ad: -5, arma: 0, tor: 3 })],
        [1 / 3, S({ bd: -98, ad: -14, arma: -28, tor: -3, cad: { dx: -0.04 } }), "escalon"],
        [2 / 3, S({ bd: -86, ad: -5, arma: 0, tor: 3 })],
        [1, S()]
      ] };
      case "canon": return { n: 5, ms: [110, 100, 60, 110, 140], bucle: false, claves: [
        [0, S({ cad: { dy: 0.14 }, tor: 6, arma: 0 })],
        [0.25, S({ cad: { dy: 0.17 }, tor: 8, arma: 1 })],
        [0.5, S({ cad: { dx: -0.18, dy: 0.08 }, tor: -11, cab: -4, arma: -10, pieD: [-0.3, 0] }), "escalon"],
        [0.75, S({ cad: { dx: -0.09, dy: 0.1 }, tor: -4, arma: -3, pieD: [-0.2, 0] })],
        [1, S()]
      ] };
      case "baston": return { n: 5, ms: [100, 90, 60, 100, 130], bucle: false, claves: [
        [0, S({ bd: -120, ad: -40, arma: -112, tor: -6 })],
        [0.25, S({ bd: -142, ad: -34, arma: -124, tor: -9, cad: { dx: -0.06 } })],
        [0.5, S(paso, { bd: -70, ad: -10, arma: -16, tor: 14, cad: { dx: 0.16, dy: 0.08 } }), "entrada"],
        [0.75, S(paso, { bd: -62, ad: -12, arma: -6, tor: 16, cad: { dx: 0.18, dy: 0.1 } })],
        [1, S()]
      ] };
      case "lanzar": return { n: 5, ms: [100, 90, 60, 100, 130], bucle: false, claves: [
        [0, S({ bd: 62, ad: -84, arma: -150, tor: -12, cad: { dx: -0.08 }, bt: -50, at: -30 })],
        [0.25, S({ bd: 78, ad: -90, arma: -160, tor: -15, cad: { dx: -0.12 }, bt: -62, at: -24 })],
        [0.5, S(paso, { bd: -96, ad: -5, arma: 0, armaOculta: true, tor: 16, cad: { dx: 0.2, dy: 0.08 }, bt: 30, at: -40 }), "entrada"],
        [0.75, S(paso, { bd: -70, ad: -14, arma: 20, armaOculta: true, tor: 18, cad: { dx: 0.22, dy: 0.1 }, bt: 36, at: -40 })],
        [1, S()]
      ] };
      case "apoyo": return { n: 4, ms: [90, 80, 110, 120], bucle: false, claves: [
        [0, S({ bd: -70, ad: -40, arma: -10, tor: 4 })],
        [1 / 3, S({ bd: -92, ad: -2, arma: 0, tor: 9, cad: { dx: 0.1 } }), "entrada"],
        [2 / 3, S({ bd: -88, ad: -6, arma: -4, tor: 8, cad: { dx: 0.08 } })],
        [1, S()]
      ] };
      default: return { n: 5, ms: [70, 70, 80, 70, 110], bucle: false, claves: [
        [0, S({ bt: -88, at: -4, tor: 9, cad: { dx: 0.1 }, pieT: [0.36, 0] })],
        [0.25, S({ tor: 5, cad: { dx: 0.06 }, pieT: [0.36, 0] })],
        [0.5, S(paso, { bd: -90, ad: -3, tor: 19, cad: { dx: 0.24, dy: 0.08 }, bt: -38, at: -112 }), "entrada"],
        [0.75, S(paso, { bd: -84, ad: -8, tor: 17, cad: { dx: 0.22, dy: 0.08 }, bt: -38, at: -112 })],
        [1, S()]
      ] };
    }
  };

  const recetaHabilidad = (arma: string, S: (...x: Semi[]) => Semi): Receta => {
    const paso: Semi = { pieT: [0.5, 0], pieD: [-0.26, 0, 18] }, enAire: Semi = { pieD: [-0.08, 0.3, 26], pieT: [0.2, 0.36, 18] };
    switch (arma) {
      case "espada": return { n: 6, ms: [100, 120, 70, 60, 110, 140], bucle: false, claves: [
        [0, S({ bd: -170, ad: -10, arma: -94, tor: -4, cad: { dy: 0.12 } })],
        [0.2, S({ bd: -176, ad: -8, arma: -100, tor: -6, cad: { dy: 0.2 } })],
        [0.4, S(enAire, { bd: -178, ad: -6, arma: -112, tor: -8, cad: { dy: -0.34, dx: 0.12 } }), "salida"],
        [0.6, S(paso, { bd: -62, ad: -5, arma: 20, tor: 22, cad: { dx: 0.3, dy: 0.2 } }), "entrada"],
        [0.8, S(paso, { bd: -58, ad: -6, arma: 24, tor: 23, cad: { dx: 0.3, dy: 0.22 } })],
        [1, S()]
      ] };
      case "katana": return { n: 6, ms: [110, 120, 50, 60, 120, 140], bucle: false, claves: [
        [0, S({ bd: 34, ad: -100, arma: -176, tor: 14, cad: { dy: 0.2, dx: -0.08 }, dosManos: false, bt: -10, at: -70 })],
        [0.2, S({ bd: 38, ad: -104, arma: -180, tor: 17, cad: { dy: 0.24, dx: -0.14 }, dosManos: false, bt: -12, at: -72 })],
        [0.4, S({ pieT: [0.62, 0], pieD: [-0.5, 0.04, 30] }, { bd: -82, ad: -5, arma: -4, tor: 22, cad: { dx: 0.5, dy: 0.16 }, dosManos: false, bt: 44, at: -24 }), "entrada"],
        [0.6, S({ pieT: [0.62, 0], pieD: [-0.5, 0.04, 30] }, { bd: -146, ad: -6, arma: -104, tor: 18, cad: { dx: 0.54, dy: 0.14 }, dosManos: false, bt: 48, at: -24 }), "salida"],
        [0.8, S({ pieT: [0.6, 0], pieD: [-0.46, 0, 24] }, { bd: -150, ad: -6, arma: -108, tor: 16, cad: { dx: 0.5, dy: 0.12 }, dosManos: false, bt: 48, at: -24 })],
        [1, S()]
      ] };
      case "rifle": { const rodilla: Semi = { cad: { dy: 0.34 }, tor: 4, pieD: [-0.42, 0, 34], pieT: [0.3, 0] }; return { n: 6, ms: [110, 110, 60, 100, 60, 150], bucle: false, claves: [
        [0, S(rodilla, { bd: -56, ad: -54, arma: 0 })],
        [0.2, S(rodilla, { bd: -56, ad: -54, arma: 0, cab: 3 })],
        [0.4, S(rodilla, { bd: -50, ad: -60, arma: -7, cad: { dy: 0.34, dx: -0.06 }, tor: -2 }), "escalon"],
        [0.6, S(rodilla, { bd: -56, ad: -54, arma: 0, cab: 3 })],
        [0.8, S(rodilla, { bd: -50, ad: -60, arma: -7, cad: { dy: 0.34, dx: -0.06 }, tor: -2 }), "escalon"],
        [1, S()]
      ] }; }
      case "pistola": { const apunta: Semi = { bd: -86, ad: -5, arma: 0, tor: 4, bt: -70, at: -30, cad: { dy: 0.1 } }, tiro: Semi = { bd: -98, ad: -14, arma: -26, tor: -2, bt: -70, at: -30, cad: { dy: 0.1, dx: -0.04 } }; return { n: 6, ms: [90, 60, 80, 60, 100, 130], bucle: false, claves: [
        [0, S(apunta)], [0.2, S(tiro), "escalon"], [0.4, S(apunta)], [0.6, S(tiro), "escalon"], [0.8, S(apunta)], [1, S()]
      ] }; }
      case "canon": return { n: 6, ms: [130, 130, 130, 60, 120, 150], bucle: false, claves: [
        [0, S({ cad: { dy: 0.16 }, tor: 8, arma: 0 })],
        [0.2, S({ cad: { dy: 0.19 }, tor: 10, arma: 3 })],
        [0.4, S({ cad: { dy: 0.17 }, tor: 9, arma: -2 })],
        [0.6, S({ cad: { dx: -0.3, dy: 0.06 }, tor: -17, cab: -6, arma: -15, pieD: [-0.36, 0], pieT: [0.1, 0.05] }), "escalon"],
        [0.8, S({ cad: { dx: -0.16, dy: 0.1 }, tor: -6, arma: -4, pieD: [-0.26, 0] })],
        [1, S()]
      ] };
      case "baston": return { n: 6, ms: [110, 130, 130, 130, 110, 140], bucle: false, claves: [
        [0, S({ bd: -112, ad: -44, arma: -80, bt: -70, at: -20, cab: -6 })],
        [0.2, S({ bd: -122, ad: -38, arma: -84, bt: -78, at: -14, cab: -8, cad: { dy: -0.03 } })],
        [0.4, S({ bd: -116, ad: -42, arma: -78, bt: -72, at: -18, cab: -7 })],
        [0.6, S({ bd: -124, ad: -36, arma: -86, bt: -80, at: -12, cab: -9, cad: { dy: -0.03 } })],
        [0.8, S({ bd: -92, ad: -10, arma: -44, bt: -30, at: -40, tor: 9, cad: { dx: 0.08 } }), "entrada"],
        [1, S()]
      ] };
      case "lanzar": return { n: 6, ms: [110, 100, 70, 70, 110, 140], bucle: false, claves: [
        [0, S({ bd: 60, ad: -86, arma: -150, tor: -6, cad: { dy: 0.22 } })],
        [0.2, S(enAire, { bd: 82, ad: -92, arma: -165, tor: -14, cad: { dy: -0.36 } }), "salida"],
        [0.4, S(enAire, { bd: -100, ad: -4, arma: 10, armaOculta: true, tor: 18, cad: { dy: -0.4, dx: 0.06 } }), "entrada"],
        [0.6, S(enAire, { bd: -60, ad: -16, arma: 30, armaOculta: true, tor: 14, cad: { dy: -0.2, dx: 0.08 } })],
        [0.8, S({ bd: -30, ad: -40, armaOculta: true, tor: 8, cad: { dy: 0.2, dx: 0.08 } }), "entrada"],
        [1, S()]
      ] };
      case "apoyo": return { n: 6, ms: [110, 130, 130, 130, 110, 140], bucle: false, claves: [
        [0, S({ bd: -150, ad: -30, bt: -150, at: -30, arma: -90, cab: -8 })],
        [0.2, S({ bd: -166, ad: -18, bt: -164, at: -20, arma: -92, cab: -10, cad: { dy: -0.03 } })],
        [0.4, S({ bd: -158, ad: -24, bt: -156, at: -26, arma: -88, cab: -9 })],
        [0.6, S({ bd: -168, ad: -16, bt: -166, at: -18, arma: -94, cab: -10, cad: { dy: -0.03 } })],
        [0.8, S({ bd: -80, ad: -30, bt: -80, at: -30, arma: -40, tor: 4 })],
        [1, S()]
      ] };
      default: return { n: 6, ms: [100, 110, 60, 110, 100, 130], bucle: false, claves: [
        [0, S({ cad: { dy: 0.24 }, tor: 16, bd: 12, ad: -122 })],
        [0.2, S({ cad: { dy: 0.28 }, tor: 18, bd: 18, ad: -126 })],
        [0.4, S(enAire, { cad: { dy: -0.28, dx: 0.12 }, tor: -6, bd: -150, ad: -72, bt: 20, at: -80 }), "entrada"],
        [0.6, S(enAire, { cad: { dy: -0.34, dx: 0.14 }, tor: -8, bd: -158, ad: -66, bt: 24, at: -80 })],
        [0.8, S({ cad: { dy: 0.14, dx: 0.1 }, tor: 6 }), "entrada"],
        [1, S()]
      ] };
    }
  };

  /** Borde inferior (coordenada y) del dibujo de los huesos indicados en una pose. */
  const bajoDePose = (pj: Personaje, pose: Pose, huesos: string[]): number => {
    const mundo = resolverPose(pj.esqueleto, pose), reposo = resolverPose(pj.esqueleto, {});
    let bajo = -Infinity;
    for (const id of huesos) {
      const w = mundo[id], r = reposo[id]; if (!w || !r || w.oculto) continue;
      const rad = w.a * Math.PI / 180, sin = Math.sin(rad), cos = Math.cos(rad);
      for (const m of Object.values(pj.piezas[id]?.capas ?? {})) {
        const c = cajaDe(m); if (!c) continue;
        for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (m.d[(y * m.w + x) * 4 + 3]) {
          const v = w.y + (x + 0.5 - r.x) * sin + (y + 0.5 - r.y) * cos + 0.5; if (v > bajo) bajo = v;
        }
      }
    }
    return bajo;
  };
  const largo = (h: Hueso | undefined): number => h ? Math.hypot(h.x, h.y) : 0;
  const direccion = (h: Hueso | undefined): number => h ? Math.atan2(h.y, h.x) * 180 / Math.PI : 90;
  /** Resuelve una pose semántica contra las medidas del esqueleto. */
  const semiAPose = (pj: Personaje, s: Semi): Pose => {
    const esq = pj.esqueleto, H = (id: string): Hueso | undefined => huesoDe(esq, id);
    const reposo = resolverPose(esq, {});
    const L = (largo(H("pierna_d")) + largo(H("pie_d"))) || Math.max(4, pj.lienzo.h * 0.2);
    const pose: Pose = {};
    const fijar = (id: string, p: PoseHueso): void => { if (H(id)) pose[id] = p; };
    const cad = s.cad ?? {};
    let dy = Math.round(num(cad.dy) * L);
    if (num(cad.dy) !== 0 && dy === 0) dy = cad.dy as number > 0 ? 1 : -1;
    if (s.alturaCadera !== undefined && reposo["cadera"]) dy = Math.round(pj.ancla.y - s.alturaCadera * L - reposo["cadera"].y);
    fijar("cadera", { a: num(cad.a), dx: Math.round(num(cad.dx) * L), dy });
    fijar("torso", { a: num(s.tor) });
    fijar("cabeza", { a: s.cab ?? -num(s.tor) * 0.6 });
    fijar("brazo_d", { a: num(s.bd) }); fijar("antebrazo_d", { a: num(s.ad) }); fijar("mano_d", { a: num(s.md) });
    fijar("brazo_t", { a: num(s.bt) }); fijar("antebrazo_t", { a: num(s.at) }); fijar("mano_t", { a: num(s.mt) });
    // Piernas: directas o por apoyo de los pies.
    for (const lado of ["d", "t"] as const) {
      const muslo = H(`muslo_${lado}`), pierna = H(`pierna_${lado}`), pie = H(`pie_${lado}`);
      if (!muslo || !pierna || !pie) continue;
      if (s.fk) {
        const fk = s.fk;
        fijar(muslo.id, { a: lado === "d" ? fk.msd : fk.mst }); fijar(pierna.id, { a: lado === "d" ? fk.pd : fk.pt }); fijar(pie.id, { a: (lado === "d" ? fk.pid : fk.pit) ?? 0 });
        continue;
      }
      const apoyo = (lado === "d" ? s.pieD : s.pieT) ?? [0, 0];
      const mundo = resolverPose(esq, pose), cadera = mundo[muslo.padre ?? ""]?.a ?? 0;
      const tobillo = reposo[pie.id], origen = mundo[muslo.id];
      const tx = tobillo.x + apoyo[0] * L, base = Math.min(tobillo.y - apoyo[1] * L, tobillo.y);
      // Un pie girado baja la punta o el talón: se sube el tobillo lo justo para que no atraviese el suelo.
      for (let alzado = 0, intento = 0; intento < 4; intento++) {
        const [a1, a2] = ikDosHuesos(origen.x, origen.y, tx, base - alzado, largo(pierna), largo(pie), -1);
        const m1 = a1 - direccion(pierna), m2 = a2 - direccion(pie);
        fijar(muslo.id, { a: m1 - cadera }); fijar(pierna.id, { a: m2 - m1 }); fijar(pie.id, { a: num(apoyo[2]) - m2 });
        const exceso = bajoDePose(pj, pose, [pie.id]) - pj.ancla.y;
        if (exceso <= 0.05) break;
        alzado += Math.ceil(exceso - 0.05);
      }
    }
    // Tumbado o en el aire con las piernas libres: el cuerpo no puede hundirse en el suelo.
    if (s.fk && pose["cadera"]) {
      const cuerpo = esq.huesos.map(h => h.id).filter(id => id !== "arma" && huesoDe(esq, id)?.padre !== "arma");
      const exceso = bajoDePose(pj, pose, cuerpo) - pj.ancla.y;
      if (exceso > 0.05) pose["cadera"].dy = num(pose["cadera"].dy) - Math.ceil(exceso - 0.05);
    }
    // Arma: ángulo absoluto.
    if (H("arma")) {
      const mundo = resolverPose(esq, pose), padre = H("arma")?.padre ?? "";
      const p: PoseHueso = { a: num(s.arma) - (mundo[padre]?.a ?? 0) };
      if (s.armaOculta) p.oculto = true;
      pose["arma"] = p;
      // Un arma que apunta hacia abajo no debe clavarse en el suelo: se levanta la punta lo necesario.
      for (let i = 0; i < 24 && !s.fk && num(s.arma) > 0 && bajoDePose(pj, pose, ["arma"]) - pj.ancla.y > 0.05; i++) p.a = num(p.a) - 3;
    }
    // Mano trasera al segundo agarre.
    const brazo = H("brazo_t"), ante = H("antebrazo_t"), mano = H("mano_t");
    if (s.dosManos && brazo && ante && mano) {
      const agarre = resolverPuntos(esq, pose)["agarre2"];
      if (agarre) {
        const mundo = resolverPose(esq, pose), hombro = mundo[brazo.id], padre = mundo[brazo.padre ?? ""]?.a ?? 0;
        const [a1, a2] = ikDosHuesos(hombro.x, hombro.y, agarre.x, agarre.y, largo(ante), largo(mano), 1);
        const m1 = a1 - direccion(ante), m2 = a2 - direccion(mano);
        pose[brazo.id] = { a: m1 - padre }; pose[ante.id] = { a: m2 - m1 }; pose[mano.id] = { a: 0 };
      }
    }
    for (const p of Object.values(pose)) if (p.a !== undefined) { const a = Math.round(p.a * 100) / 100; if (a) p.a = a; else delete p.a; }
    for (const p of Object.values(pose)) { if (!p.dx) delete p.dx; if (!p.dy) delete p.dy; }
    return pose;
  };

  const lerp = (a: number | undefined, b: number | undefined, u: number): number => num(a) + (num(b) - num(a)) * u;
  const mezclarPie = (a: Pie | undefined, b: Pie | undefined, u: number): Pie => { const x = a ?? [0, 0, 0], y = b ?? [0, 0, 0]; return [lerp(x[0], y[0], u), lerp(x[1], y[1], u), lerp(x[2], y[2], u)]; };
  /** Mezcla dos poses semánticas. Lo que no es un número (piernas libres, arma oculta, dos manos) cambia a mitad de camino. */
  const mezclarSemi = (a: Semi, b: Semi, u: number): Semi => {
    if (u <= 0) return a; if (u >= 1) return b;
    const cerca = u < 0.5 ? a : b, r: Semi = {
      cad: { a: lerp(a.cad?.a, b.cad?.a, u), dx: lerp(a.cad?.dx, b.cad?.dx, u), dy: lerp(a.cad?.dy, b.cad?.dy, u) },
      tor: lerp(a.tor, b.tor, u), bd: lerp(a.bd, b.bd, u), ad: lerp(a.ad, b.ad, u), md: lerp(a.md, b.md, u), bt: lerp(a.bt, b.bt, u), at: lerp(a.at, b.at, u), mt: lerp(a.mt, b.mt, u),
      arma: lerp(a.arma, b.arma, u), armaOculta: cerca.armaOculta, dosManos: cerca.dosManos,
      pieD: mezclarPie(a.pieD, b.pieD, u), pieT: mezclarPie(a.pieT, b.pieT, u)
    };
    if (a.cab !== undefined || b.cab !== undefined) r.cab = lerp(a.cab ?? -num(a.tor) * 0.6, b.cab ?? -num(b.tor) * 0.6, u);
    if (a.alturaCadera !== undefined && b.alturaCadera !== undefined) r.alturaCadera = lerp(a.alturaCadera, b.alturaCadera, u); else if (cerca.alturaCadera !== undefined) r.alturaCadera = cerca.alturaCadera;
    if (a.fk && b.fk) r.fk = { msd: lerp(a.fk.msd, b.fk.msd, u), pd: lerp(a.fk.pd, b.fk.pd, u), pid: lerp(a.fk.pid, b.fk.pid, u), mst: lerp(a.fk.mst, b.fk.mst, u), pt: lerp(a.fk.pt, b.fk.pt, u), pit: lerp(a.fk.pit, b.fk.pit, u) };
    else if (cerca.fk) r.fk = cerca.fk;
    return r;
  };
  /** Pose semántica de una receta en el instante t, con las curvas de sus claves. */
  const muestrear = (receta: Receta, t: number): Semi => {
    const c = receta.claves, primera = c[0], ultima = c[c.length - 1];
    if (c.length === 1) return primera[1];
    if (t >= ultima[0]) {
      if (!receta.bucle || ultima[0] >= 1) return ultima[1];
      return mezclarSemi(ultima[1], primera[1], aplicarCurva((t - ultima[0]) / (1 - ultima[0] + primera[0]), primera[2]));
    }
    if (t <= primera[0]) return primera[1];
    let i = 1; while (c[i][0] < t) i++;
    return mezclarSemi(c[i - 1][1], c[i][1], aplicarCurva((t - c[i - 1][0]) / (c[i][0] - c[i - 1][0]), c[i][2]));
  };

  export interface Plantilla { claves: Clave[]; ms: number[]; bucle: boolean; etiqueta: string; nombre: string }
  /** Genera las claves de un movimiento para el arma dada, a la medida del esqueleto del personaje. */
  export const generarPlantilla = (pj: Personaje, movimiento: string, arma: string): Plantilla => {
    const mov = (MOVIMIENTOS as readonly string[]).includes(movimiento) ? movimiento as Movimiento : "reposo";
    const receta = recetaDe(mov, arma);
    // Una clave por fotograma: la pose semántica se interpola y se resuelve en cada instante,
    // así los pies siguen bien apoyados también en los fotogramas intermedios.
    const n = receta.ms.length;
    const claves: Clave[] = receta.ms.map((_ms, i) => { const t = instanteDe(i, n, receta.bucle); return { t, pose: semiAPose(pj, muestrear(receta, t)), curva: "lineal" as Curva }; });
    // Los ángulos que salen de la cinemática inversa (piernas y brazo trasero) se acercan al de la clave
    // anterior para no dar vueltas completas. Los demás se dejan como están: así el arma recorre el arco previsto.
    const porIk = /^(muslo|pierna|pie)_|^(brazo|antebrazo|mano)_t$/;
    for (let i = 1; i < claves.length; i++) for (const [id, p] of Object.entries(claves[i].pose)) {
      if (!porIk.test(id)) continue;
      const previo = num(claves[i - 1].pose[id]?.a); let a = num(p.a);
      while (a - previo > 180) a -= 360; while (a - previo < -180) a += 360;
      if (a) p.a = a; else delete p.a;
    }
    return { claves, ms: receta.ms, bucle: receta.bucle, etiqueta: ETIQUETAS[mov], nombre: NOMBRES_MOVIMIENTO[mov] };
  };

  /**
   * Aplica una plantilla a una animación. Si ya existía, conserva sus fotogramas y el retoque hecho a mano:
   * solo cambian las claves (y se añaden fotogramas si faltan).
   */
  /**
   * Hueso dueño de cada píxel del lienzo en una pose: el de la pieza que se ve encima en ese punto (la de mayor `z`), o -1 si no hay pieza.
   * Se calcula al revés (de cada píxel del lienzo a su pieza en reposo), sin componer la pose.
   */
  export const duenosDePose = (pj: Personaje, mundo: Record<string, Mundo>, w: number, h: number): { duenos: Int16Array; ids: string[] } => {
    const reposo = resolverPose(pj.esqueleto, {}), huesos = pj.esqueleto.huesos.filter(b => pj.piezas[b.id] && mundo[b.id] && reposo[b.id] && !mundo[b.id].oculto).sort((p, q) => p.z - q.z);
    const duenos = new Int16Array(w * h).fill(-1), ids = huesos.map(b => b.id);
    huesos.forEach((b, k) => {
      const capas = Object.values(pj.piezas[b.id].capas); let caja: Caja | null = null; for (const c of capas) caja = unirCajas(caja, cajaDe(c)); if (!caja) return;
      const o = mundo[b.id], r = reposo[b.id], g = o.a * Math.PI / 180, co = Math.cos(g), se = Math.sin(g);
      const esquinas = [[caja.x, caja.y], [caja.x + caja.w, caja.y], [caja.x, caja.y + caja.h], [caja.x + caja.w, caja.y + caja.h]].map(([x, y]) => [o.x + (x - r.x) * co - (y - r.y) * se, o.y + (x - r.x) * se + (y - r.y) * co]);
      const x0 = Math.max(0, Math.floor(Math.min(...esquinas.map(e => e[0])) - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(...esquinas.map(e => e[0])) + 1));
      const y0 = Math.max(0, Math.floor(Math.min(...esquinas.map(e => e[1])) - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(...esquinas.map(e => e[1])) + 1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - o.x, py = y + 0.5 - o.y, sx = Math.floor(r.x + px * co + py * se), sy = Math.floor(r.y - px * se + py * co);
        for (const c of capas) if (leer(c, sx, sy) >>> 24) { duenos[y * w + x] = k; break; }
      }
    });
    return { duenos, ids };
  };
  /**
   * Lleva un retoque dibujado sobre una pose a otra pose. Cada píxel va con la pieza que tiene debajo en la pose de antes (la que se ve
   * encima); si cae fuera de las piezas, con la pieza de al lado (hasta dos píxeles) o con el hueso más cercano; y se mueve y gira con ella.
   * Después se rellenan los huecos de un píxel que deja el giro: un hueco entre dos píxeles del mismo hueso toma el color del píxel de origen
   * que le corresponde, si ese píxel era del mismo hueso (un hueco que ya estaba en el dibujo se respeta). Así, al cambiar de arma o de plantilla,
   * lo pintado a mano sigue pegado a su pieza y sin agujeros.
   */
  export const reubicarRetoque = (pj: Personaje, antes: Pose, despues: Pose, m: Mapa): Mapa => {
    const a = resolverPose(pj.esqueleto, antes), b = resolverPose(pj.esqueleto, despues), huesos = pj.esqueleto.huesos.filter(h => a[h.id] && b[h.id]);
    if (!huesos.length || huesos.every(h => Math.abs(a[h.id].x - b[h.id].x) < 0.01 && Math.abs(a[h.id].y - b[h.id].y) < 0.01 && Math.abs(a[h.id].a - b[h.id].a) < 0.01)) return m;
    // Cada hueso es el tramo que va de su origen al de su primer hijo (o un punto, si no tiene): sirve cuando no hay pieza debajo.
    const tramos = huesos.map(h => { const hijo = pj.esqueleto.huesos.find(x => x.padre === h.id && a[x.id]), o = a[h.id], f = hijo ? a[hijo.id] : o; return { id: h.id, x0: o.x, y0: o.y, x1: f.x, y1: f.y }; });
    const W = m.w, H = m.h, r = crearMapa(W, H), lejos = Math.pow(Math.max(8, H * 0.22), 2), { duenos, ids } = duenosDePose(pj, a, W, H), indice = new Map(huesos.map((h, i) => [h.id, i]));
    const grupoOrigen = new Int16Array(W * H).fill(-1), grupoDestino = new Int16Array(W * H).fill(-1);
    const transformar = (id: string, x: number, y: number): [number, number] => { const o = a[id], n = b[id], g = (n.a - o.a) * Math.PI / 180, co = Math.cos(g), se = Math.sin(g), rx = x + 0.5 - o.x, ry = y + 0.5 - o.y; return [Math.floor(n.x + rx * co - ry * se), Math.floor(n.y + rx * se + ry * co)]; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, c = m.u[i]; if (!(c >>> 24)) continue;
      let id: string | undefined = duenos[i] >= 0 ? ids[duenos[i]] : undefined;
      // Fuera de las piezas: la pieza más cercana a uno o dos píxeles (un contorno o un brillo pintado junto a ella).
      if (!id) { let mejor = Infinity; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy, d = dx * dx + dy * dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H || d >= mejor) continue; const k = duenos[yy * W + xx]; if (k >= 0) { mejor = d; id = ids[k]; } } }
      let dist = 0;
      if (!id) { dist = Infinity; for (const t of tramos) { const dx = t.x1 - t.x0, dy = t.y1 - t.y0, l = dx * dx + dy * dy, u = l ? limitar(((x - t.x0) * dx + (y - t.y0) * dy) / l, 0, 1) : 0, px = t.x0 + dx * u - x, py = t.y0 + dy * u - y, d = px * px + py * py; if (d < dist) { dist = d; id = t.id; } } }
      const k = id !== undefined ? indice.get(id) ?? -1 : -1;
      const [nx, ny] = k >= 0 ? transformar(id as string, x, y) : [-1, -1];
      // Lo pintado lejos de cualquier hueso (un fondo, una firma) y lo que caería fuera del lienzo se queda donde estaba.
      if (k < 0 || dist > lejos || nx < 0 || ny < 0 || nx >= W || ny >= H) { if (!(r.u[i] >>> 24)) r.u[i] = c; continue; }
      r.u[ny * W + nx] = c; grupoOrigen[i] = k; grupoDestino[ny * W + nx] = k;
    }
    // Huecos de un píxel entre dos píxeles movidos (a izquierda y derecha, o arriba y abajo, o con tres vecinos) de huesos que giran.
    const gira = huesos.map(h => Math.abs(b[h.id].a - a[h.id].a) > 0.5);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (r.u[i] >>> 24) continue;
      const vecinos = (grupoDestino[i - 1] >= 0 ? 1 : 0) + (grupoDestino[i + 1] >= 0 ? 1 : 0) + (grupoDestino[i - W] >= 0 ? 1 : 0) + (grupoDestino[i + W] >= 0 ? 1 : 0);
      if (!((grupoDestino[i - 1] >= 0 && grupoDestino[i + 1] >= 0) || (grupoDestino[i - W] >= 0 && grupoDestino[i + W] >= 0) || vecinos >= 3)) continue;
      for (const g of new Set([grupoDestino[i - 1], grupoDestino[i + 1], grupoDestino[i - W], grupoDestino[i + W]])) {
        if (g < 0 || !gira[g]) continue;
        // El píxel de origen que le toca a este hueco, deshaciendo el giro de ese hueso: vale si se movió y cayó junto al hueco.
        const id = huesos[g].id, o = a[id], n = b[id], ang = (o.a - n.a) * Math.PI / 180, co = Math.cos(ang), se = Math.sin(ang), dx = x + 0.5 - n.x, dy = y + 0.5 - n.y;
        const sx = Math.floor(o.x + dx * co - dy * se), sy = Math.floor(o.y + dx * se + dy * co);
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const gs = grupoOrigen[sy * W + sx]; if (gs < 0) continue;
        const [tx, ty] = transformar(huesos[gs].id, sx, sy); if (Math.abs(tx - x) > 1 || Math.abs(ty - y) > 1) continue;
        r.u[i] = m.u[sy * W + sx]; break;
      }
    }
    return r;
  };
  export const aplicarPlantilla = (pj: Personaje, movimiento: string, arma: string, existente?: Animacion): Animacion => {
    const pl = generarPlantilla(pj, movimiento, arma);
    // Si la animación ya existía con otra pose (otra arma), el retoque de cada fotograma viaja con su hueso.
    if (existente && existente.origen === "esqueleto" && existente.claves.length) {
      const n0 = existente.fotogramas.length, n1 = pl.ms.length;
      existente.fotogramas.forEach((f, i) => {
        if (i >= n1 || (!f.retoque && !f.borrado)) return;
        const antes = poseEn(existente.claves, instanteDe(i, n0, existente.bucle), existente.bucle), despues = poseEn(pl.claves, instanteDe(i, n1, pl.bucle), pl.bucle);
        if (f.retoque && !estaVacio(f.retoque)) f.retoque = reubicarRetoque(pj, antes, despues, f.retoque);
        if (f.borrado && !estaVacio(f.borrado)) f.borrado = reubicarRetoque(pj, antes, despues, f.borrado);
      });
    }
    let anim = existente;
    if (!anim) {
      const id = idLibre(movimiento, pj.animaciones.map(a => a.id));
      anim = { id, nombre: pl.nombre, etiqueta: idLibre(pl.etiqueta, pj.animaciones.map(a => a.etiqueta)), bucle: pl.bucle, origen: "esqueleto", claves: [], fotogramas: [] };
      pj.animaciones.push(anim);
    }
    if (anim.origen !== "esqueleto") { anim.origen = "esqueleto"; }
    anim.plantilla = { movimiento, arma }; anim.bucle = pl.bucle; anim.claves = pl.claves;
    while (anim.fotogramas.length < pl.ms.length) anim.fotogramas.push(crearFotograma());
    // Los fotogramas que sobran solo se quitan si no tienen retoque.
    while (anim.fotogramas.length > pl.ms.length) {
      const ultimo = anim.fotogramas[anim.fotogramas.length - 1];
      if ((ultimo.retoque && !estaVacio(ultimo.retoque)) || (ultimo.borrado && !estaVacio(ultimo.borrado)) || ultimo.capas) break;
      anim.fotogramas.pop();
    }
    anim.fotogramas.forEach((f, i) => { if (i < pl.ms.length) f.ms = pl.ms[i]; });
    return anim;
  };
  /** Crea o regenera todas las animaciones de plantilla del personaje para un arma. */
  export const aplicarTodasLasPlantillas = (pj: Personaje, arma: string): void => {
    for (const mov of MOVIMIENTOS) aplicarPlantilla(pj, mov, arma, pj.animaciones.find(a => a.origen === "esqueleto" && a.plantilla?.movimiento === mov));
  };
}
