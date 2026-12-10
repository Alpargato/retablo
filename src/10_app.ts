// Estado de la aplicación, historial de deshacer, utilidades de interfaz y archivos.
namespace Retablo {
  export type Modulo = "personajes" | "mapas" | "datos" | "eventos" | "combate" | "prueba" | "exportar";
  export type Modo = "piezas" | "animacion" | "retrato" | "icono";
  export type Herramienta = "lapiz" | "goma" | "relleno" | "linea" | "rect" | "cuentagotas" | "seleccion" | "varita" | "lazo" | "mover" | "transformar" | "hueso";
  /** Trozo levantado. Con la transformación libre guarda el `original`, su esquina (`ox`, `oy`), la escala y el giro. */
  export interface Flotante { mapa: Mapa; x: number; y: number; original?: Mapa; ox?: number; oy?: number; sx?: number; sy?: number; giro?: number }
  export interface Estado {
    proyecto: Proyecto;
    archivo: string; manejador: unknown; sucio: boolean;
    modulo: Modulo; modo: Modo;
    pj: number; anim: number; foto: number;
    hueso: string; capa: string;
    herramienta: Herramienta;
    color: number; color2: number; pincel: number;
    zoom: number; rejilla: boolean; simetria: boolean; verHuesos: boolean; aislar: boolean;
    cebollaAntes: boolean; cebollaDespues: boolean;
    seleccion: Caja | null; mascara: Mascara | null; tolerancia: number; contigua: boolean; flotante: Flotante | null; portapapeles: Flotante | null;
    reproduciendo: boolean; fondo: string; fondoImagen: HTMLImageElement | null;
  }
  export const app: Estado = {
    proyecto: crearProyecto(), archivo: "", manejador: null, sucio: false,
    modulo: "personajes", modo: "animacion", pj: 0, anim: 0, foto: 0, hueso: "", capa: "",
    herramienta: "lapiz", color: hexAColor("#0c0d16"), color2: hexAColor("#ffffff"), pincel: 1,
    zoom: 8, rejilla: true, simetria: false, verHuesos: true, aislar: false,
    cebollaAntes: false, cebollaDespues: false,
    seleccion: null, mascara: null, tolerancia: 0, contigua: true, flotante: null, portapapeles: null,
    reproduciendo: true, fondo: "cuadros", fondoImagen: null
  };

  // ---- DOM ----
  export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => { const e = document.getElementById(id); if (!e) throw new Error(`Falta el elemento #${id}`); return e as T; };
  type Hijo = Node | string | null | undefined | false;
  /** Crea un elemento. Las propiedades que empiezan por «data-» o «aria-» y «for», «role» o «list» van como atributos. */
  export const el = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, props: Obj | null = null, ...hijos: Hijo[]): HTMLElementTagNameMap[K] => {
    const e = document.createElement(etiqueta);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("data-") || k.startsWith("aria-") || k === "for" || k === "role" || k === "list") e.setAttribute(k, String(v));
      else (e as unknown as Obj)[k] = v;
    }
    for (const h of hijos) if (h !== null && h !== undefined && h !== false) e.append(h);
    return e;
  };
  export const vaciar = (e: HTMLElement): HTMLElement => { e.replaceChildren(); return e; };
  export const estado = (mensaje: string): void => { for (const id of ["estado", "estadoMapa", "estadoDatos"]) { const e = document.getElementById(id); if (e) e.textContent = mensaje; } };
  /** Miniatura con zoom entero y píxeles nítidos. */
  export const miniatura = (m: Mapa, maxW: number, maxH: number, recorte?: Caja | null): HTMLCanvasElement => {
    const src = recorte ? recortar(m, recorte.x, recorte.y, recorte.w, recorte.h) : m;
    const escala = Math.max(1, Math.floor(Math.min(maxW / src.w, maxH / src.h)));
    const c = document.createElement("canvas");
    if (escala * src.w > maxW || escala * src.h > maxH) { const f = Math.min(maxW / src.w, maxH / src.h); c.width = Math.max(1, Math.round(src.w * f)); c.height = Math.max(1, Math.round(src.h * f)); }
    else { c.width = src.w * escala; c.height = src.h * escala; }
    const ctx = c.getContext("2d") as CanvasRenderingContext2D; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mapaACanvas(src), 0, 0, c.width, c.height);
    c.className = "mini";
    return c;
  };

  // ---- Acceso a lo que se está editando ----
  export const pjActual = (): Personaje | undefined => app.proyecto.personajes[app.pj];
  export const animActual = (): Animacion | undefined => pjActual()?.animaciones[app.anim];
  export const fotoActual = (): Fotograma | undefined => animActual()?.fotogramas[app.foto];
  export const estampaActual = (): Estampa | undefined => { const pj = pjActual(); return !pj ? undefined : app.modo === "retrato" ? pj.retrato : app.modo === "icono" ? pj.icono : undefined; };
  /** ¿El fotograma actual es de una animación de esqueleto (se edita el retoque)? */
  export const enRetoque = (): boolean => app.modo === "animacion" && (animActual()?.origen === "esqueleto" || retocaAparte(pjActual(), animActual()));
  export interface Objetivo { w: number; h: number; leer(): Mapa | undefined; escribir(m: Mapa): void; borrado?: { leer(): Mapa | undefined; escribir(m: Mapa): void } }
  /** Mapa de píxeles que editan las herramientas ahora mismo, o null si no hay dónde pintar. */
  export const objetivo = (): Objetivo | null => {
    const pj = pjActual(); if (!pj) return null;
    const capa = app.capa;
    if (app.modo === "piezas") {
      if (!huesoDe(pj.esqueleto, app.hueso) || !pj.capas.some(c => c.id === capa)) return null;
      return { w: pj.lienzo.w, h: pj.lienzo.h, leer: () => pj.piezas[app.hueso]?.capas[capa], escribir: m => { (pj.piezas[app.hueso] ??= { capas: {} }).capas[capa] = m; } };
    }
    if (app.modo === "animacion") {
      const f = fotoActual(), a = animActual(); if (!f || !a) return null;
      if (a.origen === "esqueleto" || retocaAparte(pj, a)) return { w: pj.lienzo.w, h: pj.lienzo.h, leer: () => f.retoque, escribir: m => { f.retoque = m; }, borrado: { leer: () => f.borrado, escribir: m => { f.borrado = m; } } };
      if (!pj.capas.some(c => c.id === capa)) return null;
      return { w: pj.lienzo.w, h: pj.lienzo.h, leer: () => f.capas?.[capa], escribir: m => { (f.capas ??= {})[capa] = m; } };
    }
    const e = estampaActual(); if (!e || !pj.capas.some(c => c.id === capa)) return null;
    return { w: e.w, h: e.h, leer: () => e.capas[capa], escribir: m => { e.capas[capa] = m; } };
  };
  /** Ajusta los índices de selección para que apunten a algo que exista. */
  export const sanear = (): void => {
    const p = app.proyecto;
    app.pj = limitar(app.pj, 0, Math.max(0, p.personajes.length - 1));
    const pj = pjActual();
    if (!pj) { app.anim = 0; app.foto = 0; app.seleccion = null; app.mascara = null; app.flotante = null; return; }
    app.anim = limitar(app.anim, 0, Math.max(0, pj.animaciones.length - 1));
    app.foto = limitar(app.foto, 0, Math.max(0, (animActual()?.fotogramas.length ?? 1) - 1));
    if (!pj.capas.some(c => c.id === app.capa)) app.capa = pj.capas[0].id;
    if (!huesoDe(pj.esqueleto, app.hueso)) app.hueso = pj.esqueleto.huesos[0]?.id ?? "";
    if (app.modo === "piezas" && !pj.esqueleto.huesos.length) app.modo = "animacion";
  };

  // ---- Memoria de fotogramas compuestos ----
  const memoria = new Map<string, Mapa>();
  let numeroRevision = 0;
  /** Cambia cada vez que se invalida lo compuesto: sirve para saber si un cálculo guardado sigue valiendo. */
  export const revision = (): number => numeroRevision;
  export const invalidar = (): void => { memoria.clear(); numeroRevision++; };
  export const compuesto = (pj: Personaje, anim: Animacion, i: number): Mapa => {
    const k = `${pj.id}|${anim.id}|${i}`;
    let m = memoria.get(k);
    if (!m) { m = componerFotograma(pj, anim, i); memoria.set(k, m); }
    return m;
  };

  // ---- Historial ----
  interface Instantanea { proyecto: Proyecto; pj: number; anim: number; foto: number; modo: Modo; hueso: string; capa: string }
  const pasado: Instantanea[] = [], futuro: Instantanea[] = [];
  const LIMITE_HISTORIAL = 120;
  /**
   * Copia del proyecto para el historial que comparte con la copia anterior todo lo que no ha cambiado
   * (capas de mapa, personajes, fichas…): un paso de deshacer solo ocupa lo que de verdad cambió.
   * Las copias del historial no se modifican nunca; al restaurar se saca de ellas una copia de trabajo.
   */
  const copiaCompartida = (v: unknown, previo: unknown): unknown => {
    if (v === null || typeof v !== "object" || v instanceof Mapa) return v;
    if (Array.isArray(v)) {
      const n = v.length, pa = Array.isArray(previo) && previo.length === n ? previo as unknown[] : null;
      if (n >= 32 && typeof v[0] === "number") {
        // Lista larga de números (celdas, colisión, regiones): se compara de un tirón y se copia sin recorrerla con funciones.
        let numeros = true; for (let i = 0; i < n; i++) if (typeof v[i] !== "number") { numeros = false; break; }
        if (numeros) { if (pa) { let igual = true; for (let i = 0; i < n; i++) if (v[i] !== pa[i]) { igual = false; break; } if (igual) return pa; } return v.slice(); }
      }
      const r = new Array<unknown>(n); let igual = pa !== null;
      for (let i = 0; i < n; i++) { r[i] = copiaCompartida(v[i], pa ? pa[i] : undefined); if (igual && r[i] !== (pa as unknown[])[i]) igual = false; }
      return igual ? pa : r;
    }
    const po = previo !== null && typeof previo === "object" && !Array.isArray(previo) && !(previo instanceof Mapa) ? previo as Obj : null, o: Obj = {}, claves = Object.keys(v as Obj);
    let igual = po !== null && Object.keys(po).length === claves.length;
    for (const k of claves) { o[k] = copiaCompartida((v as Obj)[k], po ? po[k] : undefined); if (igual && (o[k] !== (po as Obj)[k] || !(k in (po as Obj)))) igual = false; }
    return igual ? po : o;
  };
  let ultimaCopia: Proyecto | null = null;
  const instantanea = (): Instantanea => { ultimaCopia = copiaCompartida(app.proyecto, ultimaCopia) as Proyecto; return { proyecto: ultimaCopia, pj: app.pj, anim: app.anim, foto: app.foto, modo: app.modo, hueso: app.hueso, capa: app.capa }; };
  /** Guarda el estado actual para poder deshacer. Hay que llamarla ANTES de modificar el proyecto. */
  export const recordar = (): void => {
    pasado.push(instantanea()); if (pasado.length > LIMITE_HISTORIAL) pasado.shift();
    futuro.length = 0; app.sucio = true;
  };
  const restaurar = (s: Instantanea): void => {
    app.proyecto = clonar(s.proyecto); app.pj = s.pj; app.anim = s.anim; app.foto = s.foto; app.modo = s.modo; app.hueso = s.hueso; app.capa = s.capa;
    app.flotante = null; app.seleccion = null; app.mascara = null; app.sucio = true;
    sanear(); invalidar(); pintarTodo();
  };
  export const deshacer = (): void => { const s = pasado.pop(); if (!s) { estado(tr("No hay nada que deshacer.")); return; } futuro.push(instantanea()); restaurar(s); estado(tr("Deshecho.")); };
  export const rehacer = (): void => { const s = futuro.pop(); if (!s) { estado(tr("No hay nada que rehacer.")); return; } pasado.push(instantanea()); restaurar(s); estado(tr("Rehecho.")); };
  export const vaciarHistorial = (): void => { pasado.length = 0; futuro.length = 0; ultimaCopia = null; };
  export const pasosDeshacer = (): number => pasado.length;
  /** Ejecuta un cambio del proyecto con su paso de deshacer y repinta. */
  export const cambiar = (f: () => void): void => { soltarFlotante(); recordar(); f(); sanear(); invalidar(); pintarTodo(); };

  // ---- Archivos ----
  export const descargar = (nombre: string, contenido: Uint8Array | string, tipo = "application/octet-stream"): void => {
    const blob = new Blob([contenido as BlobPart], { type: tipo }), url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: nombre }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  export const leerArchivo = (f: Blob): Promise<Uint8Array> => f.arrayBuffer().then(b => new Uint8Array(b));
  /** Decodifica una imagen de cualquier formato que entienda el navegador. Los PNG se leen con el códec propio (exacto). */
  export const leerImagen = async (f: Blob): Promise<Mapa> => {
    const bytes = await leerArchivo(f);
    try { return decodificarPng(bytes); } catch { /* No es un PNG sencillo: lo decodifica el navegador. */ }
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise<HTMLImageElement>((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error(tr("No se pudo leer la imagen."))); i.src = url; });
      const c = el("canvas", { width: img.naturalWidth, height: img.naturalHeight }), ctx = c.getContext("2d") as CanvasRenderingContext2D;
      ctx.drawImage(img, 0, 0);
      return new Mapa(c.width, c.height, new Uint8ClampedArray(ctx.getImageData(0, 0, c.width, c.height).data));
    } finally { URL.revokeObjectURL(url); }
  };
  /** Sustituye el proyecto abierto. */
  export const ponerProyecto = (p: Proyecto, archivo = "", manejador: unknown = null): void => {
    app.proyecto = p; app.archivo = archivo; app.manejador = manejador; app.sucio = false;
    app.pj = 0; app.anim = 0; app.foto = 0; app.seleccion = null; app.mascara = null; app.flotante = null;
    app.modo = "animacion"; app.modulo = "personajes";
    // Los módulos de mapas y datos vuelven a su primera entrada.
    Object.assign(am, { mapa: 0, capa: "", hoja: "", copiada: null, seleccion: null, evento: 0, camara: 0, sel: { x: 0, y: 0, w: 1, h: 1, auto: -1 } }); Object.assign(ad, { cat: "actores", id: 0, buscar: "", actorPrevia: 0 });
    vaciarHistorial(); sanear(); invalidar();
    $("bienvenida").classList.add("oculto");
    pintarTodo();
  };
  type VentanaArchivos = Window & {
    showOpenFilePicker?: (o?: Obj) => Promise<{ name: string; getFile(): Promise<File> }[]>;
    showSaveFilePicker?: (o?: Obj) => Promise<{ name: string; createWritable(): Promise<{ write(d: BlobPart): Promise<void>; close(): Promise<void> }> }>;
    showDirectoryPicker?: (o?: Obj) => Promise<DirManejador>;
  };
  export interface DirManejador { name: string; getDirectoryHandle(n: string, o?: Obj): Promise<DirManejador>; getFileHandle(n: string, o?: Obj): Promise<{ createWritable(): Promise<{ write(d: BlobPart): Promise<void>; close(): Promise<void> }> }> }
  export const ventana = (): VentanaArchivos => window as VentanaArchivos;
  const TIPOS_PROYECTO = [{ description: "RETABLO", accept: { "application/json": [".json"] } }];
  export const abrirTexto = (texto: string, nombre: string, manejador: unknown = null): boolean => {
    try { ponerProyecto(leerProyecto(texto), nombre, manejador); estado(`${tr("Proyecto abierto:")} ${nombre}`); return true; }
    catch (e) { alert(`${tr("No se pudo abrir el proyecto.")}\n${tr((e as Error).message)}`); return false; }
  };
  export const confirmarDescartar = (): boolean => !app.sucio || confirm(tr("Hay cambios sin guardar. ¿Continuar y perderlos?"));
  export const abrirProyecto = async (): Promise<void> => {
    if (!confirmarDescartar()) return;
    const w = ventana();
    if (w.showOpenFilePicker) {
      try { const [h] = await w.showOpenFilePicker({ types: TIPOS_PROYECTO }); const f = await h.getFile(); abrirTexto(await f.text(), f.name, h); }
      catch (e) { if ((e as Error).name !== "AbortError") alert(tr("No se pudo abrir el proyecto.")); }
      return;
    }
    $<HTMLInputElement>("archivoProyecto").click();
  };
  export const guardarProyecto = async (comoNuevo = false): Promise<void> => {
    soltarFlotante();
    const nombre = app.archivo || `${aId(app.proyecto.nombre, "proyecto")}.retablo.json`;
    const w = ventana();
    try {
      if (w.showSaveFilePicker) {
        let h = app.manejador as { name: string; createWritable?: () => Promise<{ write(d: BlobPart): Promise<void>; close(): Promise<void> }> } | null;
        if (comoNuevo || !h || !h.createWritable) h = await w.showSaveFilePicker({ suggestedName: nombre, types: TIPOS_PROYECTO });
        // «Guardar como» crea otro proyecto: lleva su propio identificador para que su autoguardado no pise al del original.
        if (comoNuevo && app.manejador && h !== app.manejador) app.proyecto.id = nuevoIdDeProyecto();
        const escritor = await (h.createWritable as () => Promise<{ write(d: BlobPart): Promise<void>; close(): Promise<void> }>)();
        await escritor.write(escribirProyecto(app.proyecto)); await escritor.close();
        app.manejador = h; app.archivo = h.name;
      } else descargar(nombre, escribirProyecto(app.proyecto), "application/json");
      app.sucio = false; estado(`${tr("Proyecto guardado:")} ${app.archivo || nombre}`); pintarCabecera();
    } catch (e) { if ((e as Error).name !== "AbortError") { alert(tr("No se pudo guardar el proyecto.")); } }
  };
}
