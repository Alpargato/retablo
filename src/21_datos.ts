// Base de datos del juego: actores, clases, habilidades, objetos, equipo, enemigos, grupos y estados.
// Incluye el evaluador de fórmulas (sin `eval`) y la búsqueda de usos antes de borrar.
namespace Retablo {
  export type ListaDatos = "actores" | "clases" | "habilidades" | "objetos" | "equipo" | "enemigos" | "grupos" | "estados";
  export const LISTAS_DATOS: ListaDatos[] = ["actores", "clases", "habilidades", "objetos", "equipo", "enemigos", "grupos", "estados"];
  export const ATRIBUTOS = ["pv", "pm", "atq", "def", "mag", "vel"] as const;
  export type Atributo = typeof ATRIBUTOS[number];
  export const NOMBRES_ATRIBUTO: Record<string, string> = { pv: "Vida", pm: "Magia", atq: "Ataque", def: "Defensa", mag: "Poder mágico", vel: "Velocidad" };
  export const NIVEL_MAXIMO = 99;
  export interface Ficha extends Obj { id: number; nombre: string }
  export interface CurvaAtributo { inicio: number; fin: number; forma: "lineal" | "rapida" | "lenta" }
  export type Atributos = Record<Atributo, number>;

  const fichas = (p: Proyecto, lista: ListaDatos): Ficha[] => p.datos[lista] as Ficha[];
  export const fichasDe = fichas;
  export const fichaDe = (p: Proyecto, lista: ListaDatos, id: unknown): Ficha | undefined => typeof id === "number" && id > 0 ? fichas(p, lista).find(f => f.id === id) : undefined;
  const idNuevo = (p: Proyecto, lista: ListaDatos): number => fichas(p, lista).reduce((s, f) => Math.max(s, f.id), 0) + 1;
  const curva = (inicio: number, fin: number, forma: CurvaAtributo["forma"] = "lineal"): CurvaAtributo => ({ inicio, fin, forma });
  const ceros = (): Atributos => ({ pv: 0, pm: 0, atq: 0, def: 0, mag: 0, vel: 0 });

  /** Ficha nueva con valores razonables. `tipo` solo se usa en «equipo» (arma o armadura). */
  export const crearFicha = (p: Proyecto, lista: ListaDatos, nombre: string, tipo = "arma"): Ficha => {
    const id = idNuevo(p, lista), base: Ficha = { id, nombre };
    const extra: Record<ListaDatos, Obj> = {
      actores: { personaje: p.personajes[0]?.id ?? "", clase: fichas(p, "clases")[0]?.id ?? 0, nivel: 1, arma: 0, armadura: 0, descripcion: "" },
      clases: { curvas: { pv: curva(60, 900), pm: curva(20, 400), atq: curva(12, 180), def: curva(10, 160), mag: curva(10, 170), vel: curva(10, 150) }, habilidades: [], expBase: 30, expExtra: 20 },
      habilidades: { descripcion: "", coste: 5, objetivo: "enemigo", tipo: "fisico", formula: "a.atq * 4 - b.def * 2", movimiento: "habilidad", efecto: "", estado: 0, probabilidad: 100 },
      objetos: { descripcion: "", precio: 10, consumible: true, objetivo: "aliado", tipo: "curacion", formula: "50", estado: 0, probabilidad: 100 },
      equipo: tipo === "armadura" ? { tipo: "armadura", descripcion: "", precio: 50, bonos: { ...ceros(), def: 5 } } : { tipo: "arma", tipoArma: "espada", descripcion: "", precio: 50, bonos: { ...ceros(), atq: 5 } },
      enemigos: { personaje: p.personajes[0]?.id ?? "", atributos: { pv: 80, pm: 10, atq: 14, def: 8, mag: 6, vel: 9 }, exp: 10, oro: 5, botin: [], habilidades: [] },
      grupos: { miembros: [] },
      estados: { descripcion: "", duracion: 3, atributo: "", porcentaje: 100, danoPorTurno: 0, impideActuar: false }
    };
    const f = { ...base, ...extra[lista] } as Ficha;
    fichas(p, lista).push(f);
    return f;
  };
  export const duplicarFicha = (p: Proyecto, lista: ListaDatos, f: Ficha): Ficha => { const c = { ...clonar(f), id: idNuevo(p, lista), nombre: `${f.nombre} 2` }; fichas(p, lista).push(c); return c; };

  /** Completa las fichas leídas: identificadores únicos y nombre. Lo demás se conserva tal cual. */
  export const normalizarDatos = (p: Proyecto): void => {
    for (const lista of LISTAS_DATOS) {
      const usados = new Set<number>();
      p.datos[lista] = (p.datos[lista] as unknown[]).filter(esObj).map(v => {
        const f = v as Ficha; let id = Math.round(num(f.id));
        if (id < 1 || usados.has(id)) { id = 1; while (usados.has(id)) id++; }
        usados.add(id); f.id = id; f.nombre = cad(f.nombre, `${lista} ${id}`);
        return f;
      });
    }
  };

  // ---- Curvas de atributos ----
  /** Valor de una curva en un nivel (1..99). */
  export const valorDeCurva = (c: unknown, nivel: number): number => {
    const o = comoObj(c), u = limitar((nivel - 1) / (NIVEL_MAXIMO - 1), 0, 1);
    const f = o.forma === "rapida" ? 1 - (1 - u) * (1 - u) : o.forma === "lenta" ? u * u : u;
    return Math.round(num(o.inicio) + (num(o.fin) - num(o.inicio)) * f);
  };
  export const atributosDeClase = (clase: Ficha | undefined, nivel: number): Atributos => {
    const r = ceros(), curvas = comoObj(clase?.curvas);
    for (const a of ATRIBUTOS) r[a] = valorDeCurva(curvas[a], nivel);
    return r;
  };
  /** Experiencia total necesaria para alcanzar un nivel. */
  export const experienciaPara = (clase: Ficha | undefined, nivel: number): number => { const n = Math.max(0, nivel - 1); return Math.round(num(clase?.expBase, 30) * n + num(clase?.expExtra, 20) * n * (n - 1) / 2); };
  /** Atributos finales de un actor: los de su clase a su nivel más los bonos del equipo. */
  export const atributosDeActor = (p: Proyecto, actor: Ficha, nivel = num(actor.nivel, 1)): Atributos => {
    const r = atributosDeClase(fichaDe(p, "clases", actor.clase), nivel);
    for (const hueco of ["arma", "armadura"]) { const bonos = comoObj(fichaDe(p, "equipo", actor[hueco])?.bonos); for (const a of ATRIBUTOS) r[a] += num(bonos[a]); }
    return r;
  };
  /** Habilidades que conoce un actor a un nivel, según su clase. */
  export const habilidadesDeActor = (p: Proyecto, actor: Ficha, nivel = num(actor.nivel, 1)): Ficha[] => {
    const lista = Array.isArray(fichaDe(p, "clases", actor.clase)?.habilidades) ? fichaDe(p, "clases", actor.clase)?.habilidades as Obj[] : [];
    return lista.filter(h => num(h.nivel, 1) <= nivel).map(h => fichaDe(p, "habilidades", h.habilidad)).filter(h => h !== undefined) as Ficha[];
  };
  /** Tipo de arma con el que pelea un actor: el del arma equipada o, sin arma, el de su personaje. */
  export const tipoDeArmaDeActor = (p: Proyecto, actor: Ficha): string => {
    const arma = fichaDe(p, "equipo", actor.arma);
    if (arma && arma.tipo === "arma" && typeof arma.tipoArma === "string") return arma.tipoArma;
    return p.personajes.find(pj => pj.id === actor.personaje)?.arma ?? "punos";
  };
  /**
   * Fotogramas de un movimiento de un personaje con un tipo de arma. Si el personaje ya tiene esa animación
   * para esa arma se usa tal cual (con su retoque); si no, se genera al vuelo desde su esqueleto con el arte del arma.
   */
  export const fotogramasConArma = (pj: Personaje, movimiento: string, tipoArma: string): { mapas: Mapa[]; ms: number[]; bucle: boolean; puntos: Record<string, { x: number; y: number; a: number }>[] } => {
    const propia = pj.animaciones.find(a => a.plantilla?.movimiento === movimiento && (a.plantilla.arma === tipoArma || !pj.esqueleto.huesos.length)) ?? (pj.esqueleto.huesos.length ? undefined : animacionDeRol(pj, movimiento) ?? pj.animaciones[0]);
    if (propia) return { mapas: propia.fotogramas.map((_f, i) => componerFotograma(pj, propia, i)), ms: propia.fotogramas.map(f => f.ms), bucle: propia.bucle, puntos: propia.fotogramas.map((_f, i) => puntosDeFotograma(pj, propia, i)) };
    if (!pj.esqueleto.huesos.length) return { mapas: [], ms: [], bucle: true, puntos: [] };
    const copia: Personaje = { ...pj, esqueleto: clonar(pj.esqueleto), piezas: { ...pj.piezas, arma: { capas: { ...(pj.piezas["arma"]?.capas ?? {}) } } }, paleta: clonar(pj.paleta), capas: clonar(pj.capas), animaciones: [] };
    if (pj.arma !== tipoArma) generarArma(copia, tipoArma);
    // Se parte de la animación propia de ese movimiento (con otra arma): su retoque se reubica con cada hueso.
    const base = pj.animaciones.find(x => x.origen === "esqueleto" && x.plantilla?.movimiento === movimiento), clon: Animacion | undefined = base ? { ...base, claves: base.claves, fotogramas: base.fotogramas.map(f => ({ ...f })) } : undefined;
    if (clon) copia.animaciones.push(clon);
    const a = aplicarPlantilla(copia, movimiento, tipoArma, clon);
    return { mapas: a.fotogramas.map((_f, i) => componerFotograma(copia, a, i)), ms: a.fotogramas.map(f => f.ms), bucle: a.bucle, puntos: a.fotogramas.map((_f, i) => puntosDeFotograma(copia, a, i)) };
  };

  // ---- Fórmulas ----
  export type Entorno = Record<string, number | Record<string, number>>;
  const FUNCIONES: Record<string, (...a: number[]) => number> = {
    min: Math.min, max: Math.max, abs: Math.abs, suelo: Math.floor, techo: Math.ceil, redondear: Math.round, raiz: x => Math.sqrt(Math.max(0, x)),
    floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: x => Math.sqrt(Math.max(0, x)), limitar: (x, a, b) => Math.min(Math.max(x, a), b), clamp: (x, a, b) => Math.min(Math.max(x, a), b)
  };
  /**
   * Evalúa una fórmula aritmética. Admite números, + - * / % ^, paréntesis, comparaciones (dan 1 o 0),
   * variables (`nivel`), campos (`a.atq`, `b.def`) y las funciones min, max, abs, suelo, techo, redondear, raiz, limitar y azar(a, b).
   * No ejecuta código: es un analizador propio. Lanza un Error con el motivo si la fórmula no es válida.
   */
  export const evaluarFormula = (formula: string, entorno: Entorno = {}, azar: () => number = Math.random): number => {
    const fichas = formula.match(/\s*(\d+\.?\d*|\.\d+|[A-Za-z_áéíóúñÁÉÍÓÚÑ][\wáéíóúñÁÉÍÓÚÑ]*|<=|>=|==|!=|[-+*/%^().,<>])/gy)?.map(t => t.trim()) ?? [];
    if (fichas.join("").length !== formula.replace(/\s+/g, "").length) throw new Error("La fórmula tiene un símbolo que no se entiende.");
    if (!fichas.length) throw new Error("La fórmula está vacía.");
    let i = 0;
    const ver = (): string | undefined => fichas[i], tomar = (): string => fichas[i++];
    const exigir = (t: string): void => { if (tomar() !== t) throw new Error(`Falta «${t}» en la fórmula.`); };
    const primario = (): number => {
      const t = tomar();
      if (t === undefined) throw new Error("La fórmula está incompleta.");
      if (/^[\d.]/.test(t)) return Number(t);
      if (t === "(") { const v = comparacion(); exigir(")"); return v; }
      if (t === "-") return -potencia();
      if (t === "+") return potencia();
      if (/^[A-Za-z_áéíóúñÁÉÍÓÚÑ]/.test(t)) {
        if (ver() === "(") {
          tomar(); const args: number[] = [];
          if (ver() !== ")") { args.push(comparacion()); while (ver() === ",") { tomar(); args.push(comparacion()); } }
          exigir(")");
          if (t === "azar" || t === "rand") { const [a, b] = args.length >= 2 ? args : [0, args[0] ?? 1]; return a + azar() * (b - a); }
          const f = Object.prototype.hasOwnProperty.call(FUNCIONES, t) ? FUNCIONES[t] : undefined;
          if (!f) throw new Error(`No existe la función «${t}».`);
          return f(...args);
        }
        const v = Object.prototype.hasOwnProperty.call(entorno, t) ? entorno[t] : undefined;
        if (ver() === ".") {
          tomar(); const campo = tomar();
          if (typeof v !== "object" || !campo || !Object.prototype.hasOwnProperty.call(v, campo)) throw new Error(`No existe «${t}.${campo ?? ""}».`);
          return num(v[campo]);
        }
        if (typeof v !== "number") throw new Error(`No existe la variable «${t}».`);
        return v;
      }
      throw new Error(`No se esperaba «${t}» en la fórmula.`);
    };
    const potencia = (): number => { const b = primario(); if (ver() === "^") { tomar(); return Math.pow(b, potencia()); } return b; };
    const producto = (): number => { let v = potencia(); for (;;) { const t = ver(); if (t === "*") { tomar(); v *= potencia(); } else if (t === "/") { tomar(); const d = potencia(); v = d === 0 ? 0 : v / d; } else if (t === "%") { tomar(); const d = potencia(); v = d === 0 ? 0 : v % d; } else return v; } };
    const suma = (): number => { let v = producto(); for (;;) { const t = ver(); if (t === "+") { tomar(); v += producto(); } else if (t === "-") { tomar(); v -= producto(); } else return v; } };
    const comparacion = (): number => {
      const v = suma(), t = ver();
      if (t === "<" || t === ">" || t === "<=" || t === ">=" || t === "==" || t === "!=") { tomar(); const w = suma(); return (t === "<" ? v < w : t === ">" ? v > w : t === "<=" ? v <= w : t === ">=" ? v >= w : t === "==" ? v === w : v !== w) ? 1 : 0; }
      return v;
    };
    const r = comparacion();
    if (i < fichas.length) throw new Error(`Sobra «${fichas[i]}» en la fórmula.`);
    if (!Number.isFinite(r)) throw new Error("La fórmula no da un número.");
    return r;
  };
  /** Comprueba una fórmula con valores de muestra. Devuelve "" si es válida, o el motivo si no. */
  export const errorDeFormula = (formula: string): string => {
    const muestra = { pv: 100, pm: 50, atq: 20, def: 10, mag: 15, vel: 12, nivel: 5, pvmax: 100, pmmax: 50 };
    try { evaluarFormula(formula, { a: muestra, b: muestra, nivel: 5 }, () => 0.5); return ""; } catch (e) { return (e as Error).message; }
  };
  /** Resultado de una habilidad u objeto entre dos combatientes (daño o curación, nunca negativo). */
  export const calcularEfecto = (formula: string, a: Atributos & { nivel?: number }, b: Atributos & { nivel?: number }, azar: () => number = Math.random): number =>
    Math.max(0, Math.round(evaluarFormula(formula, { a: a as unknown as Record<string, number>, b: b as unknown as Record<string, number>, nivel: num(a.nivel, 1) }, azar)));

  // ---- Usos ----
  /** Dónde se usa una ficha (para avisar antes de borrarla). */
  export const usosDeFicha = (p: Proyecto, lista: ListaDatos, id: number): string[] => {
    const r: string[] = [], d = p.datos, en = (l: ListaDatos, f: Ficha): void => { r.push(`${l}: ${f.nombre}`); };
    const tiene = (v: unknown, campo: string): boolean => Array.isArray(v) && v.some(x => comoObj(x)[campo] === id);
    if (lista === "clases") for (const a of d.actores as Ficha[]) if (a.clase === id) en("actores", a);
    if (lista === "habilidades") { for (const c of d.clases as Ficha[]) if (tiene(c.habilidades, "habilidad")) en("clases", c); for (const e of d.enemigos as Ficha[]) if (Array.isArray(e.habilidades) && e.habilidades.includes(id)) en("enemigos", e); }
    if (lista === "equipo") { for (const a of d.actores as Ficha[]) if (a.arma === id || a.armadura === id) en("actores", a); for (const e of d.enemigos as Ficha[]) if (Array.isArray(e.botin) && e.botin.some(b => comoObj(b).lista === "equipo" && comoObj(b).id === id)) en("enemigos", e); }
    if (lista === "objetos") for (const e of d.enemigos as Ficha[]) if (Array.isArray(e.botin) && e.botin.some(b => comoObj(b).lista === "objetos" && comoObj(b).id === id)) en("enemigos", e);
    if (lista === "enemigos") for (const g of d.grupos as Ficha[]) if (tiene(g.miembros, "enemigo")) en("grupos", g);
    if (lista === "estados") for (const l of ["habilidades", "objetos"] as ListaDatos[]) for (const f of d[l] as Ficha[]) if (f.estado === id) en(l, f);
    if (lista === "actores" && Array.isArray(p.sistema.grupoInicial) && p.sistema.grupoInicial.includes(id)) r.push("sistema: grupo inicial");
    if (lista === "estados") for (const l of ["habilidades", "objetos"] as ListaDatos[]) for (const f of d[l] as Ficha[]) if (f.quitaEstado === id) en(l, f);
    if (lista === "habilidades") for (const e of d.enemigos as Ficha[]) if (tiene(e.acciones, "habilidad")) en("enemigos", e);
    // Y los eventos que la citan (comandos, condiciones de página, tiendas…).
    return [...r, ...usosEnEventos(p, { tipo: "ficha", lista, id })];
  };
  /** Fichas y eventos que usan a un personaje del Taller. */
  export const usosDePersonaje = (p: Proyecto, id: string): string[] => [...usosEnEventos(p, { tipo: "personaje", id }), ...(p.datos.actores as Ficha[]).filter(a => a.personaje === id).map(a => `actores: ${a.nombre}`), ...(p.datos.enemigos as Ficha[]).filter(e => e.personaje === id).map(e => `enemigos: ${e.nombre}`)];
  export const borrarFicha = (p: Proyecto, lista: ListaDatos, id: number): void => { p.datos[lista] = fichas(p, lista).filter(f => f.id !== id); };
  /** Colores de las líneas de la gráfica de clases. */
  export const COLORES_GRAFICA = ["#e8664f", "#62c4ec", "#fbd480", "#84cf6a", "#a665cc", "#f4f6f8", "#f6a15c", "#3c9a5c", "#2f86c8", "#b83a48"];
  /**
   * Series de la gráfica de clases. «propia»: cada atributo de la clase respecto a su máximo (compara formas);
   * «comun»: todos con el mismo máximo (compara magnitudes); «clases»: un atributo de todas las clases, superpuestas y con el mismo máximo.
   */
  export const seriesDeGrafica = (p: Proyecto, clase: Ficha, modo: "propia" | "comun" | "clases", atributo = "pv"): { series: { nombre: string; color: string; valores: number[]; max: number }[]; max: number } => {
    const curva = (f: Ficha, a: string): number[] => Array.from({ length: NIVEL_MAXIMO }, (_x, i) => valorDeCurva(comoObj(f.curvas)[a], i + 1));
    const series = modo === "clases"
      ? fichasDe(p, "clases").map((f, k) => ({ nombre: f.nombre, color: COLORES_GRAFICA[k % COLORES_GRAFICA.length], valores: curva(f, atributo), max: 0 }))
      : ATRIBUTOS.map((a, k) => ({ nombre: NOMBRES_ATRIBUTO[a], color: COLORES_GRAFICA[k], valores: curva(clase, a), max: 0 }));
    const comun = Math.max(1, ...series.map(x => Math.max(...x.valores)));
    for (const x of series) x.max = modo === "propia" ? Math.max(1, ...x.valores) : comun;
    return { series, max: comun };
  };
}
