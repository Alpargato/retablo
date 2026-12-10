// Exportación del proyecto a RPG Maker MZ/MV: mapas, hojas de teselas, base de datos, eventos y sistema.
// Los comandos de evento se traducen a los códigos de RPG Maker cuando hay equivalente; si no, quedan como comentario.
namespace Retablo {
  type Cmd = { code: number; indent: number; parameters: unknown[] };
  const json = (v: unknown): Uint8Array => textoABytes(JSON.stringify(v));
  const TESELA_RM = 48;
  const PARAMS: Atributo[] = ["pv", "pm", "atq", "def", "mag", "def", "vel", "vel"]; // mhp, mmp, atk, def, mat, mdf, agi, luk
  const DIR_RM: Record<string, number> = { abajo: 2, izquierda: 4, derecha: 6, arriba: 8 };
  const sonido = (name = "", volume = 90): Obj => ({ name, pan: 0, pitch: 100, volume });

  /** Traduce una fórmula de RETABLO a la expresión JavaScript que usa RPG Maker. */
  export const formulaARpgMaker = (formula: string): string => {
    const CAMPOS: Record<string, string> = { pv: "hp", pm: "mp", atq: "atk", def: "def", mag: "mat", vel: "agi", nivel: "level", pvmax: "mhp", pmmax: "mmp" };
    const FUNCIONES: Record<string, string> = { min: "Math.min", max: "Math.max", abs: "Math.abs", suelo: "Math.floor", floor: "Math.floor", techo: "Math.ceil", ceil: "Math.ceil", redondear: "Math.round", round: "Math.round", raiz: "Math.sqrt", sqrt: "Math.sqrt",
      limitar: "((x,a,b)=>Math.min(Math.max(x,a),b))", clamp: "((x,a,b)=>Math.min(Math.max(x,a),b))", azar: "((a,b)=>a+Math.random()*(b-a))", rand: "((a,b)=>a+Math.random()*(b-a))" };
    const fichas = formula.match(/\s*(\d+\.?\d*|\.\d+|[A-Za-z_áéíóúñÁÉÍÓÚÑ][\wáéíóúñÁÉÍÓÚÑ]*|<=|>=|==|!=|[-+*/%^().,<>])/gy)?.map(t => t.trim()) ?? [];
    return fichas.map((t, i) => {
      if (t === "^") return "**"; if (t === "==") return "==="; if (t === "!=") return "!==";
      if (!/^[A-Za-z_áéíóúñ]/i.test(t)) return t;
      if (fichas[i - 1] === ".") return CAMPOS[t] ?? t;
      if (fichas[i + 1] === "(") return FUNCIONES[t] ?? t;
      if (t === "nivel") return "a.level";
      return t;
    }).join(" ").replace(/ \. /g, ".").replace(/ \(/g, (m, i, s) => /[\w)]/.test(s[i - 1] ?? "") ? "(" : m).replace(/\( /g, "(").replace(/ \)/g, ")").replace(/ ,/g, ",");
  };

  // ---- Teselas ----
  interface JuegoDeTeselas { ids: Map<string, number>; dibujos: Mapa[]; flags: number[] }
  /** Reúne las teselas distintas de un mapa. Cada una lleva si va por encima de los personajes y si corta el paso. */
  const teselaDe = (jt: JuegoDeTeselas, clave: string, bloque: Mapa, estrella: boolean, corta: boolean): number => {
    const k = `${estrella ? "e" : corta ? "c" : "p"}|${clave}`; let id = jt.ids.get(k);
    if (id === undefined) { id = jt.dibujos.length + 1; if (id > 1023) return -1; jt.dibujos.push(bloque); jt.flags[id] = estrella ? 0x10 : corta ? 0x0f : 0; jt.ids.set(k, id); }
    return id;
  };
  /**
   * Formas de las autoteselas de suelo de RPG Maker (A2): para cada una de las 48, de dónde sale cada cuarto (arriba-izquierda,
   * arriba-derecha, abajo-izquierda, abajo-derecha) dentro del bloque de 2 × 3. Es la misma disposición que usa RETABLO.
   */
  export const FORMAS_A2: [number, number][][] = [
    [[2, 4], [1, 4], [2, 3], [1, 3]], [[2, 0], [1, 4], [2, 3], [1, 3]], [[2, 4], [3, 0], [2, 3], [1, 3]], [[2, 0], [3, 0], [2, 3], [1, 3]], [[2, 4], [1, 4], [2, 3], [3, 1]], [[2, 0], [1, 4], [2, 3], [3, 1]], [[2, 4], [3, 0], [2, 3], [3, 1]], [[2, 0], [3, 0], [2, 3], [3, 1]],
    [[2, 4], [1, 4], [2, 1], [1, 3]], [[2, 0], [1, 4], [2, 1], [1, 3]], [[2, 4], [3, 0], [2, 1], [1, 3]], [[2, 0], [3, 0], [2, 1], [1, 3]], [[2, 4], [1, 4], [2, 1], [3, 1]], [[2, 0], [1, 4], [2, 1], [3, 1]], [[2, 4], [3, 0], [2, 1], [3, 1]], [[2, 0], [3, 0], [2, 1], [3, 1]],
    [[0, 4], [1, 4], [0, 3], [1, 3]], [[0, 4], [3, 0], [0, 3], [1, 3]], [[0, 4], [1, 4], [0, 3], [3, 1]], [[0, 4], [3, 0], [0, 3], [3, 1]], [[2, 2], [1, 2], [2, 3], [1, 3]], [[2, 2], [1, 2], [2, 3], [3, 1]], [[2, 2], [1, 2], [2, 1], [1, 3]], [[2, 2], [1, 2], [2, 1], [3, 1]],
    [[2, 4], [3, 4], [2, 3], [3, 3]], [[2, 4], [3, 4], [2, 1], [3, 3]], [[2, 0], [3, 4], [2, 3], [3, 3]], [[2, 0], [3, 4], [2, 1], [3, 3]], [[2, 4], [1, 4], [2, 5], [1, 5]], [[2, 0], [1, 4], [2, 5], [1, 5]], [[2, 4], [3, 0], [2, 5], [1, 5]], [[2, 0], [3, 0], [2, 5], [1, 5]],
    [[0, 4], [3, 4], [0, 3], [3, 3]], [[2, 2], [1, 2], [2, 5], [1, 5]], [[0, 2], [1, 2], [0, 3], [1, 3]], [[0, 2], [1, 2], [0, 3], [3, 1]], [[2, 2], [3, 2], [2, 3], [3, 3]], [[2, 2], [3, 2], [2, 1], [3, 3]], [[2, 4], [3, 4], [2, 5], [3, 5]], [[2, 0], [3, 4], [2, 5], [3, 5]],
    [[0, 4], [1, 4], [0, 5], [1, 5]], [[0, 4], [3, 0], [0, 5], [1, 5]], [[0, 2], [3, 2], [0, 3], [3, 3]], [[0, 2], [1, 2], [0, 5], [1, 5]], [[0, 4], [3, 4], [0, 5], [3, 5]], [[2, 2], [3, 2], [2, 5], [3, 5]], [[0, 2], [3, 2], [0, 5], [3, 5]], [[0, 0], [1, 0], [0, 1], [1, 1]]
  ];
  /** Forma de A2 (0 a 47) que corresponde a los cuartos de una celda, o −1 si no hay ninguna igual. */
  export const formaA2 = (cuartos: [number, number][]): number => FORMAS_A2.findIndex(f => f.every(([x, y], i) => cuartos[i][0] === x && cuartos[i][1] === y));
  /**
   * Formas de pared de RPG Maker (A3): 16 combinaciones de los cuatro lados, en cuartos de un bloque de 2 × 2.
   * Coinciden con los cuartos que calcula RETABLO para una pared.
   */
  export const FORMAS_PARED: [number, number][][] = [
    [[2, 2], [1, 2], [2, 1], [1, 1]], [[0, 2], [1, 2], [0, 1], [1, 1]], [[2, 0], [1, 0], [2, 1], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[2, 2], [3, 2], [2, 1], [3, 1]], [[0, 2], [3, 2], [0, 1], [3, 1]], [[2, 0], [3, 0], [2, 1], [3, 1]], [[0, 0], [3, 0], [0, 1], [3, 1]],
    [[2, 2], [1, 2], [2, 3], [1, 3]], [[0, 2], [1, 2], [0, 3], [1, 3]], [[2, 0], [1, 0], [2, 3], [1, 3]], [[0, 0], [1, 0], [0, 3], [1, 3]],
    [[2, 2], [3, 2], [2, 3], [3, 3]], [[0, 2], [3, 2], [0, 3], [3, 3]], [[2, 0], [3, 0], [2, 3], [3, 3]], [[0, 0], [3, 0], [0, 3], [3, 3]]
  ];
  /** Formas de cascada (A1): solo mira a los lados. Las tres de arriba son el centro, el borde izquierdo, el derecho y los dos. */
  export const FORMAS_CASCADA: [number, number][][] = [[[2, 0], [1, 0], [2, 1], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[2, 0], [3, 0], [2, 1], [3, 1]], [[0, 0], [3, 0], [0, 1], [3, 1]]];
  const formaDe = (tabla: [number, number][][], cuartos: [number, number][]): number => tabla.findIndex(f => f.every(([x, y], i) => cuartos[i][0] === x && cuartos[i][1] === y));
  export const formaPared = (cuartos: [number, number][]): number => formaDe(FORMAS_PARED, cuartos);
  export const formaCascada = (cuartos: [number, number][]): number => formaDe(FORMAS_CASCADA, cuartos);
  /** Iconos de la hoja IconSet que se exporta: son los iconos del texto de RETABLO (posición 1 a 10). */
  const ICONO_RM = { corazon: 1, estrella: 2, moneda: 3, espada: 4, escudo: 5, pocion: 6, llave: 7, gema: 8, hoja: 9, rayo: 10 };
  /** Icono de una habilidad u objeto según lo que hace. */
  const iconoRm = (f: Ficha | null, que: "habilidad" | "objeto"): number => {
    if (!f) return que === "habilidad" ? ICONO_RM.espada : 0;
    const t = cad(f.tipo, "fisico");
    if (t === "revivir") return ICONO_RM.gema; if (t === "curacion") return que === "objeto" ? ICONO_RM.pocion : ICONO_RM.corazon; if (t === "magico") return ICONO_RM.rayo;
    if (t === "apoyo") return que === "objeto" && f.consumible === false ? ICONO_RM.llave : num(f.quitaEstado) > 0 ? ICONO_RM.hoja : ICONO_RM.estrella;
    return que === "objeto" ? ICONO_RM.rayo : ICONO_RM.espada;
  };
  /** IconSet.png de 16 iconos de 32 px por fila: los iconos del texto ampliados ×4. */
  const iconSet = (): Mapa => { const m = crearMapa(512, 32); for (let i = 1; i <= ICONOS_TEXTO.length; i++) { const ic = crearMapa(8, 11); dibujarIcono(ic, i, 0, 0, 1); const c = calcularCaja(ic); if (c) pegar(m, escalar(recortar(ic, c.x, c.y, c.w, c.h), c.w * 4, c.h * 4), i * 32 + ((32 - c.w * 4) >> 1), (32 - c.h * 4) >> 1); } return m; };
  /** Primer identificador de tesela de cada hoja de autoteselas en RPG Maker MZ/MV. A4 no se usa: es el muro con techo, y RETABLO no tiene ese tipo. */
  export const ID_A1 = 2048, ID_A2 = 2816, ID_A3 = 4352;
  /** Huecos de A1 que el motor anima en horizontal (suelo) o hacia abajo (cascada). Cada uno cabe en la hoja de 16 × 12 teselas. */
  const HUECOS_AGUA = [0, 1, 4, 6, 8, 10, 12, 14], HUECOS_CASCADA = [5, 7, 9, 11, 13, 15];
  /** Esquina, en teselas de 48 px, del cuadro `frame` (0 a 2) de un hueco de A1. El suelo ocupa 2 × 3; la cascada, 2 × 1. */
  export const origenA1 = (hueco: number, frame: number): { x: number; y: number; alto: number } => {
    const f = limitar(frame, 0, 2), tx = hueco % 8, ty = Math.floor(hueco / 8);
    if (hueco === 0) return { x: f * 2, y: 0, alto: 3 };
    if (hueco === 1) return { x: f * 2, y: 3, alto: 3 };
    const bx = Math.floor(tx / 4) * 8, by = ty * 6 + (Math.floor(tx / 2) % 2) * 3;
    return hueco % 2 === 0 ? { x: bx + f * 2, y: by, alto: 3 } : { x: bx + 6, y: by + f, alto: 1 };
  };
  /** Esquina, en teselas, de la pared número `n` (0 a 31) en la hoja A3 de 16 × 8. */
  export const origenA3 = (n: number): { x: number; y: number } => { const kind = 48 + n, tx = kind % 8, ty = Math.floor(kind / 8); return { x: tx * 2, y: (ty - 6) * 2 }; };
  const esEncimaRm = (c: CapaMapa): boolean => c.encima === true || (c.encima === undefined && c.id === "encima");
  const imagenDeCapa = (p: Proyecto, m: MapaJuego, c: CapaMapa): Mapa => c.celdas ? componerCapaDeTeselas(p, m, c) : componerCapaDeObjetos(p, m, c);

  // ---- Comandos ----
  interface Contexto { p: Proyecto; mapaId: (id: string) => number; habilidad: (id: unknown) => number; estado: (id: unknown) => number; arma: Map<number, number>; armadura: Map<number, number>; caras: string[]; nombreCaras: string; avisos: Set<string>; audio: (id: string, tipo: "se" | "bgm" | "me") => string;
    /** Solo en las páginas de un grupo: posición en RPG Maker de cada enemigo del grupo (desde 1; -1 si no está) y del miembro oculto de cada invocación. */
    tropa?: { miembro: (n: number) => number; invocar: (enemigo: number) => number } }
  const OP_VAR: Record<string, number> = { "=": 0, "+": 1, "-": 2, "*": 3, "/": 4, "%": 5 }, OP_CMP: Record<string, number> = { "==": 0, ">=": 1, "<=": 2, ">": 3, "<": 4, "!=": 5 };
  const PASO_RM: Record<string, [number, unknown[]]> = { abajo: [1, []], izquierda: [2, []], derecha: [3, []], arriba: [4, []], azar: [9, []], hacia: [10, []], lejos: [11, []], adelante: [12, []], esperar: [15, [20]], mirar_abajo: [16, []], mirar_izquierda: [17, []], mirar_derecha: [18, []], mirar_arriba: [19, []] };
  const rutaRm = (pasos: string[], repetir: boolean, esperar: boolean): Obj => ({ list: [...pasos.filter(s => PASO_RM[s]).map(s => ({ code: PASO_RM[s][0], parameters: PASO_RM[s][1], indent: null })), { code: 0, parameters: [] }], repeat: repetir, skippable: true, wait: esperar });
  /** Convierte una lista de comandos de RETABLO en la lista plana con sangría de RPG Maker. */
  export const comandosARpgMaker = (cx: Contexto, comandos: Comando[]): Cmd[] => {
    const out: Cmd[] = [], p = cx.p, c = (code: number, indent: number, ...parameters: unknown[]): void => { out.push({ code, indent, parameters }); };
    const comentario = (n: number, t: string): void => { t.split("\n").forEach((l, i) => c(i ? 408 : 108, n, l)); };
    const cambio = (v: number): [number, number, number] => [v < 0 ? 1 : 0, 0, Math.abs(v)];
    const condicion = (v: unknown, n: number): unknown[] => {
      const o = comoObj(v);
      switch (o.tipo) {
        case "variable": return [1, num(o.id, 1), 0, num(o.valor), OP_CMP[cad(o.op, "==")] ?? 0];
        case "local": return [2, cad(o.letra, "A"), o.valor === false ? 1 : 0];
        case "objeto": return [8, num(o.id, 1)];
        case "actor": return [4, num(o.id, 1), 0];
        case "oro": { const op = cad(o.op, ">="); if (!["<=", ">=", "<"].includes(op)) { comentario(n, `RETABLO: la condición de oro «${op}» se ha aproximado.`); cx.avisos.add("Alguna condición de oro no tiene equivalente exacto en RPG Maker."); } return [7, num(o.valor), op === "<=" ? 1 : op === "<" ? 2 : 0]; }
        default: return [0, num(o.id, 1), o.valor === false ? 1 : 0];
      }
    };
    const emitir = (lista: Comando[], n: number): void => {
      for (const cmd of lista) {
        if (cx.tropa && SOLO_MAPA.has(cmd.c)) { comentario(n, `RETABLO: «${cmd.c}» no se usa en combate.`); continue; }
        switch (cmd.c) {
          case "texto": {
            const lineas = cad(cmd.texto).split("\n"), cara = cx.caras.indexOf(cad(cmd.retrato)), d = comoObj(p.sistema.dialogo), pos = d.posicion === "arriba" ? 0 : d.posicion === "centro" ? 1 : 2;
            for (let i = 0; i < Math.max(1, lineas.length); i += 4) { c(101, n, cara >= 0 ? `${cx.nombreCaras}${cara >= 8 ? `_${Math.floor(cara / 8) + 1}` : ""}` : "", cara >= 0 ? cara % 8 : 0, 0, pos, cad(cmd.nombre)); for (const l of lineas.slice(i, i + 4)) c(401, n, l); }
            break;
          }
          case "elecciones": {
            const ops = cmd.opciones as Obj[], cancelar = num(cmd.cancelar, -1);
            c(102, n, ops.map(o => cad(o.texto)), cancelar >= 0 && cancelar < ops.length ? cancelar : -1, 0, 2, 0);
            ops.forEach((o, i) => { c(402, n, i, cad(o.texto)); emitir(o.comandos as Comando[], n + 1); c(0, n + 1); });
            c(404, n); break;
          }
          case "numero": c(103, n, num(cmd.variable, 1), limitar(num(cmd.cifras, 3), 1, 8)); break;
          case "comentario": comentario(n, cad(cmd.texto)); break;
          case "si": c(111, n, ...condicion(cmd.cond, n)); emitir(cmd.entonces as Comando[], n + 1); c(0, n + 1); if (Array.isArray(cmd.sino)) { c(411, n); emitir(cmd.sino as Comando[], n + 1); c(0, n + 1); } c(412, n); break;
          case "bucle": c(112, n); emitir(cmd.comandos as Comando[], n + 1); c(0, n + 1); c(413, n); break;
          case "salir_bucle": c(113, n); break;
          case "etiqueta": c(118, n, cad(cmd.nombre)); break;
          case "saltar": c(119, n, cad(cmd.nombre)); break;
          case "evento_comun": c(117, n, num(cmd.id, 1)); break;
          case "esperar": c(230, n, Math.max(1, num(cmd.fotogramas, 1))); break;
          case "borrar_evento": c(214, n); break;
          case "interruptor": { const id = num(cmd.id, 1); if (cmd.valor === "alternar") { c(111, n, 0, id, 0); c(121, n + 1, id, id, 1); c(0, n + 1); c(411, n); c(121, n + 1, id, id, 0); c(0, n + 1); c(412, n); } else c(121, n, id, id, cmd.valor === false ? 1 : 0); break; }
          case "variable": {
            const id = num(cmd.id, 1), op = OP_VAR[cad(cmd.op, "=")] ?? 0, o = comoObj(cmd.operando);
            if (o.tipo === "variable") c(122, n, id, id, op, 1, num(o.id, 1)); else if (o.tipo === "azar") c(122, n, id, id, op, 2, num(o.min), num(o.max));
            else if (o.tipo === "oro") c(122, n, id, id, op, 3, 7, 2, 0); else if (o.tipo === "objeto") c(122, n, id, id, op, 3, 0, num(o.id, 1), 0); else c(122, n, id, id, op, 0, num(o.valor));
            break;
          }
          case "local": c(123, n, cad(cmd.letra, "A"), cmd.valor === false ? 1 : 0); break;
          case "oro": c(125, n, ...cambio(num(cmd.cantidad))); break;
          case "objeto": c(126, n, num(cmd.id, 1), ...cambio(num(cmd.cantidad))); break;
          case "equipo": { const id = num(cmd.id, 1), arma = cx.arma.get(id); if (arma !== undefined) c(127, n, arma, ...cambio(num(cmd.cantidad)), false); else c(128, n, cx.armadura.get(id) ?? 1, ...cambio(num(cmd.cantidad)), false); break; }
          case "grupo": c(129, n, num(cmd.actor, 1), cmd.accion === "quitar" ? 1 : 0, 0); break;
          case "experiencia": c(315, n, 0, num(cmd.actor), ...cambio(num(cmd.cantidad)), false); break;
          case "nivel": c(316, n, 0, num(cmd.actor), ...cambio(num(cmd.cantidad)), false); break;
          case "teletransporte": { const id = cx.mapaId(cad(cmd.mapa)); if (id) c(201, n, 0, id, num(cmd.x), num(cmd.y), DIR_RM[cad(cmd.direccion)] ?? 0, cmd.fundido === false ? 2 : 0); else comentario(n, "RETABLO: teletransporte a un mapa que no existe."); break; }
          case "ruta": { const quien = cmd.objetivo === "jugador" ? -1 : cmd.objetivo === "este" ? 0 : num(cmd.objetivo), r = rutaRm(cmd.pasos as string[], false, cmd.esperar !== false); c(205, n, quien, r); for (const paso of (r.list as Obj[]).slice(0, -1)) c(505, n, paso); break; }
          case "animacion": comentario(n, `RETABLO: mostrar la animación «${cad(cmd.movimiento)}» del personaje (sin equivalente directo).`); cx.avisos.add("«Mostrar animación del personaje» no tiene equivalente en RPG Maker: queda como comentario."); break;
          case "tinte": { const h = cad(cmd.color, "#000000"), f = limitar(num(cmd.fuerza), 0, 1), tono = [1, 3, 5].map(i => Math.round(limitar((parseInt(h.slice(i, i + 2), 16) || 0) - 128, -128, 127) * 2 * f)); c(223, n, [...tono, 0], Math.max(1, num(cmd.fotogramas, 1)), true); break; }
          case "fundido": c(cmd.tipo === "entrar" ? 222 : 221, n); break;
          case "sonido": { const a = cx.audio(cad(cmd.archivo), "se"); if (a) c(250, n, sonido(a, limitar(num(cmd.volumen, 80), 0, 100))); break; }
          case "musica": { const a = cx.audio(cad(cmd.archivo), "bgm"); if (a) c(241, n, sonido(a, limitar(num(cmd.volumen, 80), 0, 100))); else c(242, n, 1); break; }
          case "tienda": {
            const arts = (cmd.articulos as Obj[]).map(a => a.lista === "equipo" ? (cx.arma.has(num(a.id)) ? [1, cx.arma.get(num(a.id))] : [2, cx.armadura.get(num(a.id))]) : [0, num(a.id)]).filter(a => a[1] !== undefined);
            arts.forEach((a, i) => c(i ? 605 : 302, n, a[0], a[1], 0, 0, ...(i ? [] : [false]))); if (!arts.length) comentario(n, "RETABLO: tienda sin artículos."); break;
          }
          case "combate": c(301, n, 0, num(cmd.grupo, 1), cmd.huir !== false, true); c(601, n); emitir(cmd.ganar as Comando[], n + 1); c(0, n + 1); if (cmd.huir !== false) { c(602, n); emitir(cmd.escapar as Comando[], n + 1); c(0, n + 1); } c(603, n); emitir(cmd.perder as Comando[], n + 1); c(0, n + 1); c(604, n); break;
          // Comandos de combate: los de enemigos y el fin del combate solo existen en las páginas de un grupo.
          case "estado": case "vida": {
            const quitar = cmd.accion === "quitar", e = cx.estado(cmd.id), cantidad = Math.round(num(cmd.cantidad)), op = cantidad < 0 ? 1 : 0;
            if (cmd.c === "estado" && !e) { comentario(n, "RETABLO: cambiar un estado que no existe."); break; }
            if (cmd.objetivo === "enemigo") {
              if (!cx.tropa) { comentario(n, `RETABLO: «${cmd.c}» sobre un enemigo fuera de combate.`); break; }
              const i = num(cmd.enemigo) ? cx.tropa.miembro(num(cmd.enemigo)) : -1; if (num(cmd.enemigo) && i < 0) { comentario(n, "RETABLO: ese enemigo no está en el grupo."); break; }
              if (cmd.c === "estado") c(333, n, i, quitar ? 1 : 0, e); else c(331, n, i, op, 0, Math.abs(cantidad), cmd.morir === true);
            } else if (cmd.c === "estado") c(313, n, 0, num(cmd.actor), quitar ? 1 : 0, e); else c(311, n, 0, num(cmd.actor), op, 0, Math.abs(cantidad), cmd.morir === true);
            break;
          }
          case "invocar": { const i = cx.tropa ? cx.tropa.invocar(num(cmd.enemigo)) : -1; if (i >= 0) c(335, n, i); else { comentario(n, "RETABLO: invocar un enemigo (en RPG Maker, solo dentro de un grupo y con hueco para él)."); cx.avisos.add("Alguna invocación de enemigo no cabe en su grupo de RPG Maker (ocho miembros como mucho): queda como comentario."); } break; }
          case "fin_combate": {
            if (!cx.tropa) { comentario(n, "RETABLO: terminar el combate fuera de combate."); break; }
            // RPG Maker solo tiene «Abortar combate» (huida); la victoria deja a todos los enemigos sin vida y la derrota, al grupo.
            if (cmd.resultado === "ganar") c(331, n, -1, 1, 0, 999999, true); else if (cmd.resultado === "perder") c(311, n, 0, 0, 1, 0, 999999, true); else c(340, n);
            break;
          }
          default: comentario(n, `RETABLO: comando «${cmd.c}» sin equivalente.`); cx.avisos.add(`El comando «${cmd.c}» no tiene equivalente en RPG Maker: queda como comentario.`);
        }
      }
    };
    emitir(comandos, 0); c(0, 0);
    return out;
  };

  const TERMINOS = {
    basic: ["Nivel", "Nv", "Vida", "PV", "Magia", "PM", "Técnica", "PT", "Experiencia", "EXP"],
    commands: ["Luchar", "Huir", "Atacar", "Defender", "Objetos", "Habilidades", "Equipo", "Estado", "Formación", "Guardar", "Fin del juego", "Opciones", "Armas", "Armaduras", "Objetos clave", "Equipar", "Optimizar", "Quitar todo", "Nueva partida", "Continuar", null, "Al título", "Cancelar", null, "Comprar", "Vender"],
    params: ["Vida máx.", "Magia máx.", "Ataque", "Defensa", "Poder mágico", "Defensa mágica", "Velocidad", "Suerte", "Puntería", "Evasión"],
    messages: { alwaysDash: "Correr siempre", commandRemember: "Recordar orden", touchUI: "Interfaz táctil", bgmVolume: "Volumen de la música", bgsVolume: "Volumen del ambiente", meVolume: "Volumen de las fanfarrias", seVolume: "Volumen de los efectos", possession: "Tienes", expTotal: "%1 actual", expNext: "Para el %1 siguiente", saveMessage: "¿En qué archivo quieres guardar?", loadMessage: "¿Qué archivo quieres cargar?", file: "Archivo", autosave: "Autoguardado", partyName: "Grupo de %1", emerge: "¡Aparece %1!", preemptive: "¡%1 toma la delantera!", surprise: "¡%1 ha sido sorprendido!", escapeStart: "¡%1 intenta huir!", escapeFailure: "Pero no hay forma de escapar.", victory: "¡%1 gana el combate!", defeat: "%1 ha sido derrotado.", obtainExp: "¡%1 %2 conseguidos!", obtainGold: "¡Se han encontrado %1\\G!", obtainItem: "¡Se ha encontrado %1!", levelUp: "¡%1 sube al %2 %3!", obtainSkill: "¡Aprende %1!", useItem: "¡%1 usa %2!", criticalToEnemy: "¡Un golpe excelente!", criticalToActor: "¡Un golpe terrible!", actorDamage: "¡%1 recibe %2 de daño!", actorRecovery: "¡%1 recupera %3 de %2!", actorGain: "¡%1 gana %3 de %2!", actorLoss: "¡%1 pierde %3 de %2!", actorDrain: "¡A %1 le roban %3 de %2!", actorNoDamage: "¡%1 no recibe daño!", actorNoHit: "Fallo. %1 no recibe daño.", enemyDamage: "¡%1 recibe %2 de daño!", enemyRecovery: "¡%1 recupera %3 de %2!", enemyGain: "¡%1 gana %3 de %2!", enemyLoss: "¡%1 pierde %3 de %2!", enemyDrain: "¡Se roban %3 de %2 a %1!", enemyNoDamage: "¡%1 no recibe daño!", enemyNoHit: "Fallo. %1 no recibe daño.", evasion: "¡%1 esquiva el ataque!", magicEvasion: "¡%1 anula la magia!", magicReflection: "¡%1 refleja la magia!", counterAttack: "¡%1 contraataca!", substitute: "¡%1 protege a %2!", buffAdd: "¡Sube %2 de %1!", debuffAdd: "¡Baja %2 de %1!", buffRemove: "%2 de %1 vuelve a la normalidad.", actionFailure: "No tiene efecto en %1." }
  };

  /**
   * Proyecto para RPG Maker MZ/MV: `data/` (mapas, hojas, sistema y base de datos), `img/` (teselas, personajes, caras y enemigos) y `audio/`.
   * Se copia encima de un proyecto nuevo de RPG Maker.
   */
  export const exportarJuegoRpgMaker = (p: Proyecto): { archivos: Archivo[]; avisos: string[] } => {
    const archivos: Archivo[] = [], avisos = new Set<string>(), mapas = mapasDe(p), nombre = aId(p.nombre, "retablo");
    // Personajes: hojas de caminar, batalleros y caras.
    for (const pj of p.personajes) { if (!pj.animaciones.length) continue; const r = exportarRpgMaker(pj, { celdaBatalla: "auto" }); archivos.push(...r.archivos); }
    const conCara = p.personajes.filter(pj => !estaVacio(componerEstampa(pj, pj.retrato)));
    archivos.push(...exportarCarasRpgMaker(p.personajes, nombre));
    // Equipo: en RPG Maker las armas y las armaduras son listas distintas.
    const arma = new Map<number, number>(), armadura = new Map<number, number>();
    for (const f of fichasDe(p, "equipo")) if (f.tipo === "arma") arma.set(f.id, arma.size + 1); else armadura.set(f.id, armadura.size + 1);
    const tiposDeArma = ARMAS.filter(a => fichasDe(p, "equipo").some(f => f.tipo === "arma" && cad(f.tipoArma, "espada") === a)) as string[];
    const sonidos = new Map<string, string>();
    const cx: Contexto = {
      p, mapaId: id => mapas.findIndex(m => m.id === id) + 1, habilidad: id => fichaDe(p, "habilidades", id) ? num(id) + 2 : 1, estado: id => fichaDe(p, "estados", id) ? num(id) + 2 : 0, arma, armadura, caras: conCara.map(pj => pj.id), nombreCaras: nombre, avisos,
      audio: (id, tipo) => {
        const a = comoObj(comoObj(p.audio)[id]), datos = cad(a.datos), coma = datos.indexOf(","); if (!datos || coma < 0) return "";
        const original = cad(a.nombre, id), ext = (/\.([a-z0-9]+)$/i.exec(original)?.[1] ?? "ogg").toLowerCase(), base = aId(original.replace(/\.[^.]+$/, ""), "sonido"), k = `${tipo}/${base}`;
        if (!sonidos.has(k)) { sonidos.set(k, base); try { archivos.push({ ruta: `audio/${tipo}/${base}.${ext}`, bytes: deBase64(datos.slice(coma + 1)) }); } catch { avisos.add(`No se pudo leer el sonido «${original}».`); } if (ext !== "ogg" && ext !== "m4a") avisos.add(`RPG Maker espera sonido en OGG (y M4A): «${original}» se exporta tal cual.`); }
        return base;
      }
    };
    const figura = (f: Ficha | undefined): string => { const pj = p.personajes.find(x => x.id === f?.personaje); return pj && pj.animaciones.length ? aId(pj.id) : ""; };
    const indiceCara = (f: Ficha): number => conCara.findIndex(pj => pj.id === f.personaje);
    const rasgosBase = [{ code: 22, dataId: 0, value: 0.95 }, { code: 22, dataId: 1, value: 0.05 }, { code: 22, dataId: 2, value: 0.04 }, { code: 23, dataId: 0, value: 1 }];
    const dano = (f: Ficha | null, formula: string): Obj => { const tipo = f ? cad(f.tipo, "fisico") : "fisico"; return { critical: false, elementId: tipo === "fisico" ? -1 : 0, formula: formulaARpgMaker(formula), type: tipo === "curacion" ? 3 : tipo === "apoyo" ? 0 : 1, variance: tipo === "apoyo" ? 0 : 20 }; };
    const alcance = (o: unknown): number => o === "enemigos" ? 2 : o === "aliado" ? 7 : o === "aliados" ? 8 : o === "usuario" ? 11 : 1;
    const efectos = (f: Ficha): Obj[] => cx.estado(f.estado) ? [{ code: 21, dataId: cx.estado(f.estado), value1: limitar(num(f.probabilidad, 100), 0, 100) / 100, value2: 0 }] : [];
    const params = (a: Partial<Atributos>): number[] => PARAMS.map(k => num(a[k]));

    // ---- Base de datos ----
    const actores = fichasDe(p, "actores").map(f => ({ id: f.id, battlerName: figura(f), characterIndex: 0, characterName: figura(f) ? `$${figura(f)}` : "", classId: fichaDe(p, "clases", f.clase) ? num(f.clase) : (fichasDe(p, "clases")[0]?.id ?? 1), equips: [arma.get(num(f.arma)) ?? 0, 0, 0, armadura.get(num(f.armadura)) ?? 0, 0], faceIndex: Math.max(0, indiceCara(f)) % 8, faceName: indiceCara(f) >= 0 ? `${nombre}${indiceCara(f) >= 8 ? `_${Math.floor(indiceCara(f) / 8) + 1}` : ""}` : "", traits: [], initialLevel: limitar(num(f.nivel, 1), 1, 99), maxLevel: 99, name: f.nombre, nickname: "", note: "", profile: cad(f.descripcion) }));
    const clases = fichasDe(p, "clases").map(f => {
      const tabla = PARAMS.map((k, i) => Array.from({ length: 100 }, (_v, nivel) => Math.max(i === 1 ? 0 : 1, valorDeCurva(comoObj(f.curvas)[k], Math.max(1, nivel)))));
      return { id: f.id, expParams: [Math.max(10, num(f.expBase, 30)), Math.max(0, num(f.expExtra, 20)), 30, 30], traits: [...rasgosBase, { code: 41, dataId: 1, value: 0 }, ...tiposDeArma.map((_a, i) => ({ code: 51, dataId: i + 1, value: 0 })), { code: 52, dataId: 1, value: 0 }], learnings: (Array.isArray(f.habilidades) ? f.habilidades as Obj[] : []).filter(h => fichaDe(p, "habilidades", h.habilidad)).map(h => ({ level: limitar(num(h.nivel, 1), 1, 99), note: "", skillId: cx.habilidad(h.habilidad) })), name: f.nombre, note: "", params: tabla };
    });
    const habilidad = (id: number, name: string, f: Ficha | null, extra: Obj): Obj => ({ id, animationId: f && (f.tipo === "curacion" || f.tipo === "apoyo") ? 0 : -1, damage: dano(f, f ? cad(f.formula, "0") : FORMULA_ATAQUE), description: cad(f?.descripcion), effects: f ? efectos(f) : [], hitType: f ? (f.tipo === "fisico" ? 1 : f.tipo === "magico" ? 2 : 0) : 1, iconIndex: iconoRm(f, "habilidad"), message1: "", message2: "", messageType: 1, mpCost: Math.max(0, num(f?.coste)), name, note: "", occasion: f && f.tipo === "curacion" ? 0 : 1, repeats: 1, requiredWtypeId1: 0, requiredWtypeId2: 0, scope: alcance(f?.objetivo), speed: 0, stypeId: f ? 1 : 0, successRate: 100, tpCost: 0, tpGain: 0, ...extra });
    const habilidades = [habilidad(1, "Atacar", null, { message1: "%1 ataca." }), habilidad(2, "Defender", null, { damage: { critical: false, elementId: 0, formula: "0", type: 0, variance: 0 }, effects: [{ code: 21, dataId: 2, value1: 1, value2: 0 }], hitType: 0, scope: 11, speed: 2000, animationId: 0, message1: "%1 se defiende." }), ...fichasDe(p, "habilidades").map(f => habilidad(f.id + 2, f.nombre, f, {}))];
    const objetos = fichasDe(p, "objetos").map(f => ({ id: f.id, animationId: 0, consumable: f.consumible !== false, damage: dano(f, cad(f.formula, "0")), description: cad(f.descripcion), effects: efectos(f), hitType: 0, iconIndex: iconoRm(f, "objeto"), itypeId: f.consumible === false ? 2 : 1, name: f.nombre, note: "", occasion: f.tipo === "curacion" ? 0 : f.consumible === false ? 3 : 1, price: Math.max(0, num(f.precio)), repeats: 1, scope: alcance(cad(f.objetivo, "aliado")), speed: 0, successRate: 100, tpGain: 0 }));
    const armas = fichasDe(p, "equipo").filter(f => f.tipo === "arma").map(f => ({ id: arma.get(f.id), animationId: 0, description: cad(f.descripcion), etypeId: 1, traits: [{ code: 31, dataId: 1, value: 0 }, { code: 22, dataId: 0, value: 0 }], iconIndex: ICONO_RM.espada, name: f.nombre, note: "", params: params(comoObj(f.bonos) as Partial<Atributos>), price: Math.max(0, num(f.precio)), wtypeId: tiposDeArma.indexOf(cad(f.tipoArma, "espada")) + 1 }));
    const armaduras = fichasDe(p, "equipo").filter(f => f.tipo !== "arma").map(f => ({ id: armadura.get(f.id), atypeId: 1, description: cad(f.descripcion), etypeId: 4, traits: [{ code: 22, dataId: 1, value: 0 }], iconIndex: ICONO_RM.escudo, name: f.nombre, note: "", params: params(comoObj(f.bonos) as Partial<Atributos>), price: Math.max(0, num(f.precio)) }));
    const enemigos = fichasDe(p, "enemigos").map(f => {
      const pj = p.personajes.find(x => x.id === f.personaje), botin = (Array.isArray(f.botin) ? f.botin as Obj[] : []).slice(0, 3).map(b => b.lista === "equipo" ? (arma.has(num(b.id)) ? { kind: 2, dataId: arma.get(num(b.id)) } : { kind: 3, dataId: armadura.get(num(b.id)) ?? 1 }) : { kind: 1, dataId: num(b.id, 1) }).map((b, i) => ({ ...b, denominator: Math.max(1, Math.round(100 / Math.max(1, num(((f.botin as Obj[])[i]).probabilidad, 100)))) }));
      while (botin.length < 3) botin.push({ kind: 0, dataId: 1, denominator: 1 });
      if (pj) { const fr = fotogramasConArma(pj, "reposo", pj.arma).mapas[0], caja = fr ? calcularCaja(fr) : null; if (fr && caja) { let m = recortar(fr, caja.x, caja.y, caja.w, caja.h); if (pj.mira === "izquierda") m = espejoH(m); m = escalar(m, m.w * 3, m.h * 3); const bytes = codificarPng(m); for (const carpeta of ["sv_enemies", "enemies"]) if (!archivos.some(a => a.ruta === `img/${carpeta}/${aId(pj.id)}.png`)) archivos.push({ ruta: `img/${carpeta}/${aId(pj.id)}.png`, bytes }); } }
      const hs = (Array.isArray(f.habilidades) ? f.habilidades : []).filter(id => fichaDe(p, "habilidades", id));
      return { id: f.id, actions: [{ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 }, ...hs.map(id => ({ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: cx.habilidad(id) }))], battlerHue: 0, battlerName: pj ? aId(pj.id) : "", dropItems: botin, exp: Math.max(0, num(f.exp)), traits: [...rasgosBase.slice(0, 2), { code: 31, dataId: 1, value: 0 }], gold: Math.max(0, num(f.oro)), name: f.nombre, note: "", params: params(comoObj(f.atributos) as Partial<Atributos>) };
    });
    const paginaDeTropa = { conditions: { actorHp: 50, actorId: 1, actorValid: false, enemyHp: 50, enemyIndex: 0, enemyValid: false, switchId: 1, switchValid: false, turnA: 0, turnB: 0, turnEnding: false, turnValid: false }, list: [{ code: 0, indent: 0, parameters: [] }], span: 0 };
    // Grupos: sus miembros (ocho como mucho) y sus páginas de evento, con sus condiciones, su alcance y sus comandos.
    // Cada enemigo invocado desde una página entra como miembro oculto que aparece (código 335), si queda hueco.
    const tropas = fichasDe(p, "grupos").map(f => {
      const orig = Array.isArray(f.miembros) ? f.miembros as Obj[] : [], indice: number[] = [], members: Obj[] = [];
      orig.forEach((m, i) => { if (fichaDe(p, "enemigos", m.enemigo) && members.length < 8) { indice[i] = members.length; members.push({ enemyId: num(m.enemigo), x: Math.round(limitar(num(m.x), 0, 480) * 816 / 480), y: Math.round(limitar(num(m.y), 0, 270) * 444 / 270), hidden: false }); } else indice[i] = -1; });
      const ocultos = new Map<number, number>(), pgs = paginasDeTropa(f).map(x => normalizarPaginaDeTropa(clonar(x)));
      const tropa = { miembro: (n: number): number => indice[n - 1] ?? -1, invocar: (enemigo: number): number => { if (!fichaDe(p, "enemigos", enemigo)) return -1; const ya = ocultos.get(enemigo); if (ya !== undefined) return ya; if (members.length >= 8) return -1; ocultos.set(enemigo, members.length); members.push({ enemyId: enemigo, x: Math.round(120 + members.length * 60), y: 300, hidden: true }); return members.length - 1; } };
      const pages = pgs.map(pg => { const i = pg.enemigo ? tropa.miembro(pg.enemigo) : -1; return { conditions: { actorHp: pg.vidaActor, actorId: Math.max(1, pg.actor), actorValid: pg.actor > 0, enemyHp: pg.vidaEnemigo, enemyIndex: Math.max(0, i), enemyValid: pg.enemigo > 0 && i >= 0, switchId: Math.max(1, pg.interruptor), switchValid: pg.interruptor > 0, turnA: pg.turnoA, turnB: pg.turnoB, turnEnding: pg.alFinal, turnValid: pg.turno }, list: comandosARpgMaker({ ...cx, tropa }, pg.comandos), span: pg.alcance === "turno" ? 1 : pg.alcance === "momento" ? 2 : 0 }; });
      if (pgs.some(pg => pg.enemigo && tropa.miembro(pg.enemigo) < 0)) avisos.add(`Una página del grupo «${f.nombre}» mira la vida de un enemigo que no se exporta: esa condición se quita.`);
      return { id: f.id, members, name: f.nombre, pages: pages.length ? pages : [clonar(paginaDeTropa)] };
    });
    const estado = (id: number, name: string, f: Ficha | null, extra: Obj): Obj => ({ id, autoRemovalTiming: f ? 2 : 0, chanceByDamage: 100, iconIndex: f ? ICONO_RM.hoja : 0, maxTurns: Math.max(1, num(f?.duracion, 1)), message1: "", message2: "", message3: "", message4: "", minTurns: Math.max(1, num(f?.duracion, 1)), motion: 0, name, note: "", overlay: 0, priority: 50, releaseByDamage: false, removeAtBattleEnd: true, removeByDamage: false, removeByRestriction: false, removeByWalking: false, restriction: f?.impideActuar === true ? 4 : 0, stepsToRemove: 100,
      traits: f ? [...((ATRIBUTOS as readonly string[]).includes(cad(f.atributo)) ? PARAMS.map((k, i) => ({ k, i })).filter(x => x.k === f.atributo).map(x => ({ code: 21, dataId: x.i, value: num(f.porcentaje, 100) / 100 })) : []), ...(num(f.danoPorTurno) > 0 ? [{ code: 22, dataId: 7, value: -num(f.danoPorTurno) / 100 }] : [])] : [], ...extra });
    const estados = [estado(1, "Fuera de combate", null, { restriction: 4, priority: 100, motion: 3, removeAtBattleEnd: false, message1: "%1 cae.", message2: "%1 cae.", message4: "%1 se levanta.", traits: [{ code: 23, dataId: 9, value: 0 }] }), estado(2, "En guardia", null, { autoRemovalTiming: 2, removeAtBattleEnd: true, traits: [{ code: 62, dataId: 1, value: 0 }] }), ...fichasDe(p, "estados").map(f => estado(f.id + 2, f.nombre, f, {}))];
    // Las listas de RPG Maker van por posición: el identificador es el índice. Los huecos se rellenan con null.
    const tabla = (filas: { id?: number }[]): unknown[] => { const t: unknown[] = [null]; for (const f of filas) t[num(f.id)] = f; for (let i = 0; i < t.length; i++) if (t[i] === undefined) t[i] = null; return t; };
    const comunes = eventosComunesDe(p).map(e => ({ id: e.id, list: comandosARpgMaker(cx, e.comandos), name: e.nombre, switchId: Math.max(1, e.interruptor), trigger: e.disparador === "automatico" ? 1 : e.disparador === "paralelo" ? 2 : 0 }));
    for (const e of eventosComunesDe(p)) if (e.disparador !== "ninguno" && e.interruptor === 0) avisos.add(`El evento común «${e.nombre}» se ejecuta siempre: en RPG Maker necesita un interruptor; se le ha puesto el 1.`);

    // ---- Mapas ----
    const hojasRm: Obj[] = [], infos: unknown[] = [null];
    mapas.forEach((m, indice) => {
      const id = indice + 1, n = m.ancho * m.alto, jt: JuegoDeTeselas = { ids: new Map(), dibujos: [], flags: new Array(8192).fill(0x10) }, tw = m.tesela.w, th = m.tesela.h;
      if (tw !== th || TESELA_RM % tw !== 0) avisos.add(`${m.nombre}: las teselas de ${tw} × ${th} px se escalan a 48 × 48 sin proporción entera.`);
      // Como mucho cuatro capas: si hay más, las de abajo se funden en una.
      let capas: { imagen: () => Mapa; leer: LectorDeCasillas; estrella: boolean; capa?: CapaMapa }[] = m.capas.filter(c => c.visible).map(c => ({ imagen: () => imagenDeCapa(p, m, c), leer: lectorDeCapa(p, m, c), estrella: esEncimaRm(c), capa: c }));
      while (capas.length > 4) { const [a, b] = capas, fundida = clonarMapa(a.imagen()); pegar(fundida, b.imagen()); capas = [{ imagen: () => fundida, leer: lectorDeImagen(m, fundida), estrella: a.estrella && b.estrella }, ...capas.slice(2)]; avisos.add(`${m.nombre}: RPG Maker admite cuatro capas de teselas; las de abajo se han fundido.`); }
      const data = new Array<number>(n * 6).fill(0); let lleno = false;
      // Autoteselas que RPG Maker sabe pintar solo: el suelo quieto va a A2, el suelo animado y la cascada a A1
      // (el motor turna tres cuadros) y la pared quieta a A3. Cada una, por si corta el paso o va encima, ocupa un hueco.
      const tiposA2 = new Map<string, number>(), bloquesA2: { h: Hoja; a: Autotesela }[] = [];
      const agua = new Map<string, number>(), cascadas = new Map<string, number>(), bloquesA1: { h: Hoja; a: Autotesela; hueco: number; cascada: boolean }[] = [];
      const tiposA3 = new Map<string, number>(), bloquesA3: { h: Hoja; a: Autotesela }[] = [];
      const autoDe = (c: CapaMapa | undefined, x: number, y: number): { h: Hoja; a: Autotesela; d: CeldaDescifrada } | null => {
        if (!c?.celdas) return null; const codigo = c.celdas[y * m.ancho + x], d = descifrar(m, codigo); if (!d?.auto) return null;
        const h = hojasDe(p)[d.hoja], a = esHoja(h) ? h.autoteselas[d.t] : undefined; if (!esHoja(h) || !a || h.tesela.w !== tw || h.tesela.h !== th) return null;
        return { h, a, d };
      };
      const marcar = (base: number, tipo: number, n: number, estrella: boolean, corta: boolean): void => { for (let f = 0; f < n; f++) jt.flags[base + tipo * 48 + f] = estrella ? 0x10 : corta ? 0x0f : 0; };
      const idAuto = (c: CapaMapa | undefined, x: number, y: number, estrella: boolean, corta: boolean): number => {
        const e = autoDe(c, x, y); if (!e || !c) return 0;
        const tipo = tipoDeAuto(e.a), animada = num(e.a.cuadros) > 1, k = `${e.d.hoja}|${e.d.t}|${estrella ? "e" : corta ? "c" : "p"}`, cuartos = cuartosDeCelda(m, c, x, y, p);
        if (tipo === "suelo" && !animada) {
          const forma = formaA2(cuartos); if (forma < 0) return 0;
          let n = tiposA2.get(k); if (n === undefined) { if (tiposA2.size >= 32) return 0; n = tiposA2.size; tiposA2.set(k, n); bloquesA2.push(e); marcar(ID_A2, n, 48, estrella, corta); }
          return ID_A2 + n * 48 + forma;
        }
        if ((tipo === "suelo" && animada) || tipo === "cascada") {
          const esCascada = tipo === "cascada", forma = esCascada ? formaCascada(cuartos) : formaA2(cuartos); if (forma < 0) return 0;
          const lista = esCascada ? cascadas : agua, huecos = esCascada ? HUECOS_CASCADA : HUECOS_AGUA;
          let n = lista.get(k); if (n === undefined) { if (lista.size >= huecos.length) { avisos.add(`${m.nombre}: hay más ${esCascada ? "cascadas" : "suelos animados"} de los que caben en A1; el resto se queda como teselas sueltas.`); return 0; } n = lista.size; lista.set(k, n); bloquesA1.push({ h: e.h, a: e.a, hueco: huecos[n], cascada: esCascada }); marcar(ID_A1, huecos[n], 48, estrella, corta); }
          return ID_A1 + huecos[n] * 48 + forma;
        }
        if (tipo === "pared" && !animada) {
          const forma = formaPared(cuartos); if (forma < 0) return 0;
          let n = tiposA3.get(k); if (n === undefined) { if (tiposA3.size >= 32) { avisos.add(`${m.nombre}: hay más de 32 paredes; el resto se queda como teselas sueltas.`); return 0; } n = tiposA3.size; tiposA3.set(k, n); bloquesA3.push(e); marcar(ID_A3, n, 48, estrella, corta); }
          return ID_A3 + n * 48 + forma;
        }
        return 0;
      };
      for (let y = 0; y < m.alto; y++) for (let x = 0; x < m.ancho; x++) {
        const i = y * m.ancho + x, corta = m.colision[i] > 0, bloques = capas.map(c => c.leer(x, y));
        let decide = -1; for (let z = capas.length - 1; z >= 0; z--) if (!capas[z].estrella && bloques[z]) { decide = z; break; }
        capas.forEach((c, z) => { const b = bloques[z]; if (!b) return; const auto = idAuto(c.capa, x, y, c.estrella, z === decide && corta); if (auto) { data[z * n + i] = auto; return; } const t = teselaDe(jt, b.k, b.bloque, c.estrella, z === decide && corta); if (t < 0) lleno = true; else data[z * n + i] = t; });
        // Sin ninguna tesela que decida, RPG Maker no deja pasar: se pone una transparente que sí deja.
        if (decide < 0 && !corta) { const hueco = capas.findIndex((c, z) => data[z * n + i] === 0 && !c.estrella), z = hueco >= 0 ? hueco : capas.length < 4 ? capas.length : -1; if (z >= 0) { const t = teselaDe(jt, "", crearMapa(tw, th), false, false); if (t > 0) data[z * n + i] = t; } }
        data[5 * n + i] = limitar(num(m.regiones[i]), 0, 255);
      }
      if (lleno) avisos.add(`${m.nombre}: tiene más de 1023 teselas distintas; las que no caben quedan vacías.`);
      // Eventos.
      const teselaDeEvento = (g: Grafico): number => { const h = hojasDe(p)[cad(g.hoja)]; if (!esHoja(h)) return 0; const r = rectDeTesela(h, num(g.tesela)), b = escalar(recortar(h.imagen, r.x, r.y, r.w, r.h), tw, th); if (estaVacio(b)) return 0; const t = teselaDe(jt, aBase64(new Uint8Array(b.d.buffer, b.d.byteOffset, b.d.byteLength)), b, false, false); return Math.max(0, t); };
      const eventos: unknown[] = [null];
      for (const e of m.eventos) {
        const paginas = paginasDe(e).map(pg => {
          const co = pg.condiciones, pj = p.personajes.find(x => x.id === pg.grafico.personaje), tipo = pg.movimiento.tipo;
          return { conditions: { actorId: num(co.actor, 1) || 1, actorValid: num(co.actor) > 0, itemId: num(co.objeto, 1) || 1, itemValid: num(co.objeto) > 0, selfSwitchCh: cad(co.local, "A") || "A", selfSwitchValid: !!co.local, switch1Id: num(co.interruptor1, 1) || 1, switch1Valid: num(co.interruptor1) > 0, switch2Id: num(co.interruptor2, 1) || 1, switch2Valid: num(co.interruptor2) > 0, variableId: num(co.variable, 1) || 1, variableValid: num(co.variable) > 0, variableValue: num(co.valor) },
            directionFix: false, image: { characterIndex: 0, characterName: pg.grafico.tipo === "personaje" && pj && pj.animaciones.length ? `$${aId(pj.id)}` : "", direction: DIR_RM[pg.direccion] ?? 2, pattern: 1, tileId: pg.grafico.tipo === "tesela" ? teselaDeEvento(pg.grafico) : 0 },
            list: comandosARpgMaker(cx, pg.comandos), moveFrequency: 3, moveRoute: rutaRm(tipo === "ruta" ? pg.movimiento.ruta : [], true, false), moveSpeed: limitar(pg.movimiento.velocidad, 1, 6), moveType: tipo === "aleatorio" ? 1 : tipo === "acercarse" ? 2 : tipo === "ruta" ? 3 : 0, priorityType: pg.prioridad === "debajo" ? 0 : pg.prioridad === "encima" ? 2 : 1, stepAnime: false, through: false,
            trigger: ["accion", "contacto_jugador", "contacto_evento", "automatico", "paralelo"].indexOf(pg.disparador), walkAnime: true };
        });
        eventos[e.id] = { id: e.id, name: e.nombre, note: "", pages: paginas, x: e.x, y: e.y };
      }
      for (let i = 0; i < eventos.length; i++) if (eventos[i] === undefined) eventos[i] = null;
      // Hojas B, C, D y E de 16 × 16 teselas de 48 px. La tesela 0 de B queda vacía.
      const nombres = ["", "", "", "", "", "", "", "", ""];
      for (let hoja = 0; hoja * 256 < jt.dibujos.length + 1; hoja++) {
        const img = crearMapa(768, 768);
        for (let t = hoja * 256; t < Math.min(jt.dibujos.length + 1, hoja * 256 + 256); t++) { if (t === 0) continue; const b = jt.dibujos[t - 1], k = t - hoja * 256, col = k % 8 + (k >= 128 ? 8 : 0), fila = Math.floor(k / 8) % 16; pegar(img, tw === TESELA_RM && th === TESELA_RM ? b : escalar(b, TESELA_RM, TESELA_RM), col * TESELA_RM, fila * TESELA_RM); }
        nombres[5 + hoja] = `${nombre}_${aId(m.id)}_${"BCDE"[hoja]}`; archivos.push({ ruta: `img/tilesets/${nombres[5 + hoja]}.png`, bytes: codificarPng(img) });
      }
      const pegarBloque = (dst: Mapa, h: Hoja, a: Autotesela, cuadro: number, ox: number, oy: number, twb: number, thb: number): void => {
        const o = origenDeAuto(h, a, cuadro * num(a.ms, 250));
        for (let ty = 0; ty < thb; ty++) for (let tx = 0; tx < twb; tx++) { const t = recortar(h.imagen, o.x + tx * (h.tesela.w + h.separacion), o.y + ty * (h.tesela.h + h.separacion), h.tesela.w, h.tesela.h); pegar(dst, h.tesela.w === TESELA_RM && h.tesela.h === TESELA_RM ? t : escalar(t, TESELA_RM, TESELA_RM), ox + tx * TESELA_RM, oy + ty * TESELA_RM); }
      };
      if (bloquesA1.length) {
        // Hoja A1: 16 × 12 teselas. El motor turna los tres cuadros (0, 1, 2, 1); si hay menos, se repite el último.
        const a1 = crearMapa(768, 576);
        bloquesA1.forEach(({ h, a, hueco }) => {
          const n = Math.max(1, Math.min(3, num(a.cuadros, 1)));
          for (let f = 0; f < 3; f++) { const o = origenA1(hueco, f); pegarBloque(a1, h, a, Math.min(f, n - 1), o.x * TESELA_RM, o.y * TESELA_RM, 2, o.alto); }
        });
        nombres[0] = `${nombre}_${aId(m.id)}_A1`; archivos.push({ ruta: `img/tilesets/${nombres[0]}.png`, bytes: codificarPng(a1) });
      }
      if (bloquesA2.length) {
        // Hoja A2: 8 × 4 autoteselas de 2 × 3 teselas de 48 px (768 × 576).
        const a2 = crearMapa(768, 576);
        bloquesA2.forEach(({ h, a }, k) => pegarBloque(a2, h, a, 0, (k % 8) * 96, Math.floor(k / 8) * 144, 2, 3));
        nombres[1] = `${nombre}_${aId(m.id)}_A2`; archivos.push({ ruta: `img/tilesets/${nombres[1]}.png`, bytes: codificarPng(a2) });
      }
      if (bloquesA3.length) {
        // Hoja A3: 8 × 4 paredes de 2 × 2 teselas (768 × 384).
        const a3 = crearMapa(768, 384);
        bloquesA3.forEach(({ h, a }, k) => { const o = origenA3(k); pegarBloque(a3, h, a, 0, o.x * TESELA_RM, o.y * TESELA_RM, 2, 2); });
        nombres[2] = `${nombre}_${aId(m.id)}_A3`; archivos.push({ ruta: `img/tilesets/${nombres[2]}.png`, bytes: codificarPng(a3) });
      }
      hojasRm.push({ id, flags: jt.flags, mode: 1, name: m.nombre, note: "", tilesetNames: nombres });
      const padre = mapas.findIndex(x => x.id === m.padre) + 1;
      infos.push({ id, expanded: true, name: m.nombre, order: id, parentId: padre, scrollX: 0, scrollY: 0 });
      archivos.push({ ruta: `data/Map${String(id).padStart(3, "0")}.json`, bytes: json({ autoplayBgm: false, autoplayBgs: false, battleback1Name: "", battleback2Name: "", bgm: sonido(), bgs: sonido(), disableDashing: false, displayName: "", encounterList: [], encounterStep: 30, height: m.alto, note: "", parallaxLoopX: false, parallaxLoopY: false, parallaxName: "", parallaxShow: true, parallaxSx: 0, parallaxSy: 0, scrollType: 0, specifyBattleback: false, tilesetId: id, width: m.ancho, data, events: eventos }) });
    });

    // ---- Sistema ----
    const ini = inicioDe(p), mapaInicial = Math.max(1, cx.mapaId(ini.mapa)), vehiculo = { bgm: sonido(), characterIndex: 0, characterName: "", startMapId: 0, startX: 0, startY: 0 };
    const nombres = (lista: string[], minimo: number): string[] => ["", ...Array.from({ length: Math.max(minimo, lista.length) }, (_v, i) => lista[i] ?? "")];
    const grupoInicial = (Array.isArray(p.sistema.grupoInicial) ? p.sistema.grupoInicial as number[] : []).filter(id => fichaDe(p, "actores", id));
    // Sonidos del combate de RETABLO en los sitios de RPG Maker: música de combate, victoria, derrota y efectos del sistema.
    const sc = comoObj(p.sistema.combate), deSistema = (k: string, tipo: "bgm" | "se" | "me"): Obj => sonido(cad(sc[k]) ? cx.audio(cad(sc[k]), tipo) : "");
    const SE_RM: Record<number, string> = { 8: "huida", 10: "golpe", 14: "golpe", 16: "curar" };
    const sistema = {
      advanced: { gameId: Math.abs(Array.from(p.nombre).reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) | 0, 7)) % 100000000, screenWidth: 816, screenHeight: 624, uiAreaWidth: 816, uiAreaHeight: 624, numberFontFilename: "mplus-2p-bold-sub.woff", fallbackFonts: "Verdana, sans-serif", fontSize: 26, mainFontFilename: "mplus-1m-regular.woff", windowOpacity: 192 },
      airship: vehiculo, armorTypes: ["", "General"], attackMotions: [{ type: 0, weaponImageId: 0 }, ...tiposDeArma.map(a => ({ type: a === "rifle" || a === "pistola" || a === "canon" || a === "lanzar" ? 2 : a === "espada" || a === "katana" ? 1 : 0, weaponImageId: 0 }))],
      battleBgm: deSistema("musica", "bgm"), battleback1Name: "", battleback2Name: "", battlerHue: 0, battlerName: "", battleSystem: 0, boat: vehiculo, currencyUnit: "G", defeatMe: deSistema("derrota", "me"), editMapId: mapaInicial, elements: ["", "Físico"], equipTypes: ["", "Arma", "Escudo", "Cabeza", "Cuerpo", "Accesorio"],
      gameTitle: cad(p.sistema.titulo) || p.nombre, gameoverMe: sonido(), itemCategories: [true, true, true, true], locale: "es_ES", magicSkills: [1], menuCommands: [true, true, true, true, true, true], optAutosave: true, optDisplayTp: false, optDrawTitle: true, optExtraExp: false, optFloorDeath: false, optFollowers: false, optKeyItemsNumber: false, optSideView: true, optSlipDeath: false, optTransparent: false,
      partyMembers: grupoInicial.length ? grupoInicial : fichasDe(p, "actores").slice(0, 1).map(a => a.id), ship: vehiculo, skillTypes: ["", "Habilidad"], sounds: Array.from({ length: 24 }, (_x, i) => (SE_RM[i] ? deSistema(SE_RM[i], "se") : sonido())), startMapId: mapaInicial, startX: cx.mapaId(ini.mapa) ? ini.x : 0, startY: cx.mapaId(ini.mapa) ? ini.y : 0,
      switches: nombres(p.interruptores, 20), terms: TERMINOS, testBattlers: [], testTroopId: fichasDe(p, "grupos")[0]?.id ?? 1, title1Name: "", title2Name: "", titleBgm: sonido(), titleCommandWindow: { background: 0, offsetX: 0, offsetY: 0 }, variables: nombres(p.variables, 20), versionId: 1, victoryMe: deSistema("victoria", "me"),
      weaponTypes: ["", ...tiposDeArma.map(a => NOMBRES_ARMA[a] ?? a)], windowTone: [0, 0, 0, 0], tileSize: TESELA_RM, hasEncryptedImages: false, hasEncryptedAudio: false, encryptionKey: ""
    };
    const datos: [string, unknown][] = [["Actors", tabla(actores)], ["Classes", tabla(clases)], ["Skills", tabla(habilidades as { id: number }[])], ["Items", tabla(objetos)], ["Weapons", tabla(armas as { id: number }[])], ["Armors", tabla(armaduras as { id: number }[])], ["Enemies", tabla(enemigos)], ["Troops", tabla(tropas)], ["States", tabla(estados as { id: number }[])], ["CommonEvents", tabla(comunes)], ["Tilesets", [null, ...hojasRm]], ["MapInfos", infos], ["System", sistema], ["Animations", [null]]];
    for (const [archivo, v] of datos) archivos.push({ ruta: `data/${archivo}.json`, bytes: json(v) });
    if (!mapas.length) avisos.add("El proyecto no tiene mapas.");
    avisos.add("Los combates de RPG Maker usan su propio sistema: se exportan los datos y las fórmulas, no el combate de RETABLO.");
    archivos.push({ ruta: "img/system/IconSet.png", bytes: codificarPng(iconSet()) });
    archivos.push({ ruta: "LEEME_RPGMAKER.txt", bytes: textoABytes(`${p.nombre} · exportado desde RETABLO para RPG Maker MZ (y MV)\n\n1. Crea un proyecto nuevo en RPG Maker y ciérralo.\n2. Copia las carpetas data, img y audio de este paquete encima de las del proyecto.\n3. Ábrelo de nuevo. Los mapas, la base de datos y los eventos ya están dentro.\n\nLas teselas van en hojas B a E propias de cada mapa (img/tilesets), a 48 px. El suelo quieto va en A2, el suelo animado y la cascada en A1 (el motor turna tres cuadros) y la pared quieta en A3. A4 es el muro con techo, un tipo que RETABLO no tiene. Una pared animada se queda como teselas sueltas para no perder sus cuadros.\nimg/system/IconSet.png lleva los iconos de los objetos, las armas y las habilidades; si prefieres los de RPG Maker, no lo copies (los iconos quedarán cambiados). Los personajes usan img/characters, img/sv_actors y img/faces.\nEn MV, revisa los cuadros de texto: el nombre de quien habla es propio de MZ.\n\n${[...avisos].map(a => `- ${a}`).join("\n")}\n`) });
    return { archivos, avisos: [...avisos] };
  };
}
