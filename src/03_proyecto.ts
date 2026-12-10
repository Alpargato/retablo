// Formato de proyecto «retablo-proyecto»: tipos, valores por defecto, lectura y escritura.
// El proyecto es un JSON normal; las imágenes viajan dentro como URL de datos PNG.
// Al leer se convierten en mapas de píxeles y al guardar vuelven a ser PNG.
// Las propiedades que RETABLO no conoce se conservan tal cual.
namespace Retablo {
  export const FORMATO = "retablo-proyecto";
  export const VERSION_FORMATO = 1;

  export interface Capa extends Obj { id: string; nombre: string }
  export interface Rampa extends Obj { id: string; nombre: string; colores: string[] }
  export interface Hueso extends Obj { id: string; padre: string | null; x: number; y: number; z: number; grupo: string }
  export interface Punto extends Obj { id: string; hueso: string; x: number; y: number }
  export interface Esqueleto extends Obj { huesos: Hueso[]; puntos: Punto[] }
  export interface Pieza extends Obj { capas: Record<string, Mapa> }
  export interface PoseHueso { a?: number; dx?: number; dy?: number; oculto?: boolean }
  export type Pose = Record<string, PoseHueso>;
  export type Curva = "lineal" | "suave" | "entrada" | "salida" | "escalon";
  export interface Clave extends Obj { t: number; pose: Pose; curva?: Curva }
  export interface Fotograma extends Obj { ms: number; capas?: Record<string, Mapa>; retoque?: Mapa; borrado?: Mapa }
  export interface Animacion extends Obj {
    id: string; nombre: string; etiqueta: string; bucle: boolean;
    origen: "esqueleto" | "libre";
    plantilla?: { movimiento: string; arma: string };
    claves: Clave[]; fotogramas: Fotograma[];
  }
  export interface Estampa extends Obj { w: number; h: number; capas: Record<string, Mapa> }
  export interface Variante extends Obj { id: string; nombre: string; rampas: Record<string, string[]>; capasOcultas: string[] }
  export interface Personaje extends Obj {
    id: string; nombre: string;
    lienzo: { w: number; h: number };
    ancla: { x: number; y: number };
    mira: "derecha" | "izquierda";
    arma: string;
    contorno: string; contornoAuto: boolean;
    capas: Capa[];
    paleta: { colores: string[]; rampas: Rampa[] };
    esqueleto: Esqueleto;
    piezas: Record<string, Pieza>;
    animaciones: Animacion[];
    retrato: Estampa; icono: Estampa;
    variantes: Variante[]; varianteActiva: string;
  }
  export interface Proyecto extends Obj {
    formato: string; version: number; nombre: string;
    /** Identificador estable del proyecto: no cambia al renombrarlo. Lo usan el autoguardado y las partidas guardadas. */
    id: string;
    ajustes: Obj;
    personajes: Personaje[];
    // Reservado para las fases siguientes: se guarda y se conserva desde ya.
    hojas: Obj; mapas: Obj[];
    datos: { actores: Obj[]; clases: Obj[]; habilidades: Obj[]; objetos: Obj[]; equipo: Obj[]; enemigos: Obj[]; grupos: Obj[]; estados: Obj[] } & Obj;
    eventosComunes: Obj[]; interruptores: string[]; variables: string[];
    combate: Obj; sistema: Obj; audio: Obj;
    /** Imágenes para «Mostrar imagen»: `nombre` e `imagen` (PNG). */
    imagenes: Obj;
  }

  /** Paleta general de partida: 32 colores pensados para sprites de 16 bits con contorno oscuro. */
  export const PALETA_BASE = [
    "#0c0d16", "#1d1f30", "#343a52", "#56607c", "#8a94ab", "#c2cad6", "#f4f6f8", "#ffffff",
    "#3a1522", "#73263a", "#b83a48", "#e8664f", "#f6a15c", "#fbd480", "#fdf1c4", "#5a3020",
    "#8c5236", "#c0825a", "#e6b48c", "#f8dcc0", "#16352e", "#22604a", "#3c9a5c", "#84cf6a",
    "#122a4a", "#1d5088", "#2f86c8", "#62c4ec", "#b6ecf6", "#33204e", "#63388c", "#a665cc"
  ];

  /** Identificador nuevo y único de proyecto. */
  export const nuevoIdDeProyecto = (): string => `p${Date.now().toString(36)}${Math.floor(Math.random() * 0x7fffffff).toString(36)}`;
  export const crearProyecto = (nombre = "mi_juego"): Proyecto => ({
    formato: FORMATO, version: VERSION_FORMATO, nombre, id: nuevoIdDeProyecto(),
    ajustes: { tesela: 16, pantalla: { w: 480, h: 270 } },
    personajes: [],
    hojas: {}, mapas: [],
    datos: { actores: [], clases: [], habilidades: [], objetos: [], equipo: [], enemigos: [], grupos: [], estados: [] },
    eventosComunes: [], interruptores: [], variables: [],
    combate: { modo: "turnos", vista: "lateral" },
    sistema: { inicio: { mapa: "", x: 0, y: 0 }, grupoInicial: [], dialogo: { ...ESTILO_DIALOGO } },
    audio: {}, imagenes: {}
  });

  export const crearVariante = (id = "base", nombre = "Base"): Variante => ({ id, nombre, rampas: {}, capasOcultas: [] });
  export const CAPAS_BASE: Capa[] = [
    { id: "cuerpo", nombre: "Cuerpo" }, { id: "ropa", nombre: "Ropa" }, { id: "cara", nombre: "Cara" },
    { id: "pelo", nombre: "Pelo" }, { id: "accesorio", nombre: "Accesorio" }, { id: "arma", nombre: "Arma" }, { id: "efecto", nombre: "Efecto" }
  ];
  /** Personaje vacío, sin esqueleto, con una sola capa: sirve para dibujar o importar hojas. */
  export const crearPersonajeVacio = (id: string, nombre: string, w: number, h: number): Personaje => ({
    id, nombre, lienzo: { w, h }, ancla: { x: Math.round(w / 2), y: h - 2 }, mira: "derecha", arma: "punos",
    contorno: "#0c0d16", contornoAuto: false,
    capas: [{ id: "base", nombre: "Base" }],
    paleta: { colores: PALETA_BASE.slice(), rampas: [] },
    esqueleto: { huesos: [], puntos: [] }, piezas: {}, animaciones: [],
    retrato: { w: 48, h: 48, capas: {} }, icono: { w: 16, h: 16, capas: {} },
    variantes: [crearVariante()], varianteActiva: "base"
  });
  export const crearFotograma = (ms = 120): Fotograma => ({ ms });
  export const crearAnimacionLibre = (id: string, nombre: string, fotogramas = 1, ms = 120): Animacion => ({
    id, nombre, etiqueta: id, bucle: true, origen: "libre", claves: [], fotogramas: Array.from({ length: Math.max(1, fotogramas) }, () => crearFotograma(ms))
  });

  // ---- Normalización: rellena lo que falte sin tirar lo que sobre ----
  const lista = <T>(v: unknown): T[] => Array.isArray(v) ? v as T[] : [];
  const mapasDe = (v: unknown, w: number, h: number): Record<string, Mapa> => {
    const r: Record<string, Mapa> = {};
    for (const [k, m] of Object.entries(comoObj(v))) if (m instanceof Mapa) r[k] = m.w === w && m.h === h ? m : redimensionarLienzo(m, w, h);
    return r;
  };
  const normalizarEstampa = (v: unknown, w: number, h: number): Estampa => {
    const e = comoObj(v) as Estampa;
    e.w = limitar(Math.round(num(e.w, w)), 1, 1024); e.h = limitar(Math.round(num(e.h, h)), 1, 1024);
    e.capas = mapasDe(e.capas, e.w, e.h);
    return e;
  };
  export const normalizarPersonaje = (v: unknown, indice = 0): Personaje => {
    const p = comoObj(v) as Personaje;
    p.id = aId(cad(p.id, `personaje_${indice + 1}`)); p.nombre = cad(p.nombre, p.id);
    const lz = comoObj(p.lienzo); p.lienzo = { ...lz, w: limitar(Math.round(num(lz.w, 64)), 1, 1024), h: limitar(Math.round(num(lz.h, 64)), 1, 1024) };
    const an = comoObj(p.ancla); p.ancla = { ...an, x: num(an.x, Math.round(p.lienzo.w / 2)), y: num(an.y, p.lienzo.h - 2) };
    p.mira = p.mira === "izquierda" ? "izquierda" : "derecha";
    p.arma = cad(p.arma, "punos");
    p.contorno = colorAHex(hexAColor(p.contorno, hexAColor("#0c0d16"))); p.contornoAuto = bool(p.contornoAuto, false);
    p.capas = lista<Capa>(p.capas).filter(esObj).map((c, i) => { c.id = cad(c.id, `capa_${i + 1}`); c.nombre = cad(c.nombre, c.id); return c; });
    if (!p.capas.length) p.capas = [{ id: "base", nombre: "Base" }];
    const pal = comoObj(p.paleta);
    p.paleta = { ...pal, colores: lista<string>(pal.colores).filter(c => typeof c === "string"), rampas: lista<Rampa>(pal.rampas).filter(esObj).map((r, i) => { r.id = cad(r.id, `rampa_${i + 1}`); r.nombre = cad(r.nombre, r.id); r.colores = lista<string>(r.colores).filter(c => typeof c === "string"); return r; }) };
    if (!p.paleta.colores.length) p.paleta.colores = PALETA_BASE.slice();
    const esq = comoObj(p.esqueleto);
    const huesos = lista<Hueso>(esq.huesos).filter(esObj).map((h, i) => { h.id = cad(h.id, `hueso_${i + 1}`); h.padre = typeof h.padre === "string" && h.padre ? h.padre : null; h.x = num(h.x); h.y = num(h.y); h.z = num(h.z, i); h.grupo = cad(h.grupo, h.id); return h; });
    const ids = new Set(huesos.map(h => h.id));
    for (const h of huesos) if (h.padre && (!ids.has(h.padre) || h.padre === h.id)) h.padre = null;
    p.esqueleto = { ...esq, huesos, puntos: lista<Punto>(esq.puntos).filter(esObj).map((q, i) => { q.id = cad(q.id, `punto_${i + 1}`); q.hueso = cad(q.hueso); q.x = num(q.x); q.y = num(q.y); return q; }).filter(q => ids.has(q.hueso)) };
    const piezas: Record<string, Pieza> = {};
    for (const [k, pz] of Object.entries(comoObj(p.piezas))) if (esObj(pz)) { (pz as Pieza).capas = mapasDe(pz.capas, p.lienzo.w, p.lienzo.h); piezas[k] = pz as Pieza; }
    p.piezas = piezas;
    p.animaciones = lista<Animacion>(p.animaciones).filter(esObj).map((a, i) => {
      a.id = cad(a.id, `anim_${i + 1}`); a.nombre = cad(a.nombre, a.id); a.etiqueta = cad(a.etiqueta, a.id); a.bucle = bool(a.bucle, true);
      a.origen = a.origen === "esqueleto" ? "esqueleto" : "libre";
      a.claves = lista<Clave>(a.claves).filter(esObj).map(c => { c.t = limitar(num(c.t), 0, 1); c.pose = comoObj(c.pose) as Pose; return c; }).sort((x, y) => x.t - y.t);
      a.fotogramas = lista<Fotograma>(a.fotogramas).filter(esObj).map(f => {
        f.ms = limitar(Math.round(num(f.ms, 120)), 10, 60000);
        if (f.capas !== undefined) f.capas = mapasDe(f.capas, p.lienzo.w, p.lienzo.h);
        for (const k of ["retoque", "borrado"] as const) { const m = f[k]; if (m instanceof Mapa) { if (m.w !== p.lienzo.w || m.h !== p.lienzo.h) f[k] = redimensionarLienzo(m, p.lienzo.w, p.lienzo.h); } else delete f[k]; }
        return f;
      });
      if (!a.fotogramas.length) a.fotogramas = [crearFotograma()];
      return a;
    });
    p.retrato = normalizarEstampa(p.retrato, 48, 48); p.icono = normalizarEstampa(p.icono, 16, 16);
    p.variantes = lista<Variante>(p.variantes).filter(esObj).map((vr, i) => {
      vr.id = cad(vr.id, `variante_${i + 1}`); vr.nombre = cad(vr.nombre, vr.id);
      const r: Record<string, string[]> = {}; for (const [k, cs] of Object.entries(comoObj(vr.rampas))) if (Array.isArray(cs)) r[k] = cs.filter(c => typeof c === "string") as string[];
      vr.rampas = r; vr.capasOcultas = lista<string>(vr.capasOcultas).filter(c => typeof c === "string"); return vr;
    });
    if (!p.variantes.length) p.variantes = [crearVariante()];
    if (!p.variantes.some(vr => vr.id === p.varianteActiva)) p.varianteActiva = p.variantes[0].id;
    return p;
  };
  /** Comprueba y completa un proyecto ya convertido a objetos. Lanza un error si no es un proyecto de RETABLO. */
  export const normalizarProyecto = (v: unknown): Proyecto => {
    if (!esObj(v)) throw new Error("El archivo debe ser un objeto JSON.");
    if (v.formato !== FORMATO) throw new Error("El archivo no es un proyecto de RETABLO.");
    const base = crearProyecto(), p = v as Proyecto;
    p.version = num(p.version, VERSION_FORMATO); p.nombre = cad(p.nombre, base.nombre);
    // Los proyectos de antes no tenían identificador: se toma uno estable sacado del nombre, que se guarda con el proyecto.
    p.id = /^[a-z0-9_]{3,64}$/i.test(cad(p.id)) ? cad(p.id) : `n_${aId(p.nombre, "proyecto")}`;
    p.ajustes = { ...base.ajustes, ...comoObj(p.ajustes) };
    p.personajes = lista<unknown>(p.personajes).filter(esObj).map(normalizarPersonaje);
    const usados = new Set<string>();
    for (const pj of p.personajes) { pj.id = idLibre(pj.id, usados); usados.add(pj.id); }
    p.hojas = comoObj(p.hojas); p.mapas = lista<Obj>(p.mapas);
    normalizarMapas(p);
    const d = comoObj(p.datos);
    for (const k of Object.keys(base.datos)) d[k] = lista<Obj>(d[k]);
    p.datos = d as Proyecto["datos"];
    p.eventosComunes = lista<Obj>(p.eventosComunes); p.interruptores = lista<string>(p.interruptores); p.variables = lista<string>(p.variables);
    p.combate = { ...base.combate, ...comoObj(p.combate) }; p.sistema = { ...base.sistema, ...comoObj(p.sistema) };
    normalizarDatos(p);
    normalizarEventos(p);
    return p;
  };

  // ---- Texto ⇄ proyecto ----
  /** Convierte en mapas todas las URL de datos PNG del árbol. Lo que no se pueda leer se deja como estaba. */
  const revivir = (v: unknown): unknown => {
    if (typeof v === "string") return v.startsWith(PREFIJO_PNG) ? urlAMapa(v) ?? v : v;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = revivir(v[i]); return v; }
    if (esObj(v)) for (const k of Object.keys(v)) v[k] = revivir(v[k]);
    return v;
  };
  export const leerProyecto = (texto: string): Proyecto => {
    let bruto: unknown;
    try { bruto = JSON.parse(texto); } catch { throw new Error("El archivo no es un JSON válido."); }
    if (!esObj(bruto) || bruto.formato !== FORMATO) throw new Error("El archivo no es un proyecto de RETABLO.");
    return normalizarProyecto(revivir(bruto));
  };
  /** Escribe el proyecto como JSON. Los mapas vacíos no se guardan. */
  export const escribirProyecto = (p: Proyecto, sangria = 1): string => {
    const urls = new Map<Mapa, string | undefined>();
    return JSON.stringify(p, (_k, v) => {
      if (!(v instanceof Mapa)) return v as unknown;
      if (!urls.has(v)) urls.set(v, estaVacio(v) ? undefined : mapaAUrl(v));
      return urls.get(v);
    }, sangria);
  };

  // ---- Consultas habituales ----
  export const varianteDe = (pj: Personaje, id?: string): Variante => pj.variantes.find(v => v.id === (id ?? pj.varianteActiva)) ?? pj.variantes[0];
  export const animacionDe = (pj: Personaje, id: string): Animacion | undefined => pj.animaciones.find(a => a.id === id);
  /** Tabla de sustitución de colores de una variante: cada color de rampa base → su color en la variante. */
  export const remapaDe = (pj: Personaje, variante: Variante): Remapa => {
    let r: Map<number, number> | null = null;
    for (const rampa of pj.paleta.rampas) {
      const nuevos = variante.rampas[rampa.id]; if (!nuevos) continue;
      rampa.colores.forEach((c, i) => {
        const de = hexAColor(c, 0), a = hexAColor(nuevos[i], 0);
        if (de && a && (de & 0xffffff) !== (a & 0xffffff)) (r ??= new Map()).set(de & 0xffffff, a & 0xffffff);
      });
    }
    return r;
  };
}
