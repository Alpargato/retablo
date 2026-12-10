// Importación de hojas existentes: atlas JSON de Phaser o Aseprite, o corte por rejilla.
namespace Retablo {
  export interface CeldaImportada { nombre: string; x: number; y: number; w: number; h: number; dx: number; dy: number; sw: number; sh: number; ms: number; girada: boolean }
  export interface EtiquetaImportada { nombre: string; indices: number[]; bucle: boolean }
  export interface HojaImportada { celdas: CeldaImportada[]; etiquetas: EtiquetaImportada[]; ancla?: { x: number; y: number }; mira?: "derecha" | "izquierda"; metaExtra?: Obj }

  const SIN_BUCLE = /(attack|atk|hit|hurt|damage|death|die|dead|skill|cast|ataque|golpe|muerte|habilidad|lanzar|guard)/i;
  const rect = (v: unknown): { x: number; y: number; w: number; h: number } => { const o = comoObj(v); return { x: num(o.x), y: num(o.y), w: num(o.w), h: num(o.h) }; };

  /** Lee un atlas JSON (Phaser «hash» o «array», Aseprite, o TexturePacker con `textures`). */
  export const analizarAtlas = (json: unknown): HojaImportada => {
    let raiz = comoObj(json);
    if (Array.isArray(raiz.textures) && raiz.textures.length) raiz = { ...comoObj(raiz.textures[0]), meta: raiz.meta };
    const bruto = raiz.frames, entradas: [string, Obj][] = [];
    if (Array.isArray(bruto)) bruto.forEach((f, i) => { if (esObj(f)) entradas.push([cad(f.filename, String(i)), f]); });
    else for (const [k, f] of Object.entries(comoObj(bruto))) if (esObj(f)) entradas.push([k, f]);
    if (!entradas.length) throw new Error("El JSON no contiene fotogramas.");
    const celdas: CeldaImportada[] = entradas.map(([nombre, f]) => {
      const fr = rect(f.frame), girada = f.rotated === true;
      const sss = f.spriteSourceSize ? rect(f.spriteSourceSize) : { x: 0, y: 0, w: fr.w, h: fr.h };
      const ss = f.sourceSize ? rect(f.sourceSize) : { x: 0, y: 0, w: sss.x + fr.w, h: sss.y + fr.h };
      return { nombre, x: fr.x, y: fr.y, w: fr.w, h: fr.h, dx: sss.x, dy: sss.y, sw: Math.max(1, ss.w), sh: Math.max(1, ss.h), ms: Math.max(10, Math.round(num(f.duration, 100))), girada };
    });
    if (celdas.some(c => c.w <= 0 || c.h <= 0)) throw new Error("El JSON tiene fotogramas sin tamaño.");
    const meta = comoObj(raiz.meta), etiquetas: EtiquetaImportada[] = [];
    if (Array.isArray(meta.frameTags)) for (const t of meta.frameTags) {
      if (!esObj(t)) continue;
      const de = limitar(Math.round(num(t.from)), 0, celdas.length - 1), a = limitar(Math.round(num(t.to, de)), de, celdas.length - 1);
      let indices = Array.from({ length: a - de + 1 }, (_v, i) => de + i);
      if (t.direction === "reverse") indices.reverse();
      else if (t.direction === "pingpong" && indices.length > 2) indices = indices.concat(indices.slice(1, -1).reverse());
      const nombre = cad(t.name, `anim_${etiquetas.length + 1}`);
      etiquetas.push({ nombre, indices, bucle: typeof t.loop === "boolean" ? t.loop : !SIN_BUCLE.test(nombre) });
    }
    if (!etiquetas.length) {
      // Sin etiquetas: se agrupa por el nombre del fotograma sin su número final.
      const grupos = new Map<string, number[]>();
      celdas.forEach((c, i) => {
        const base = c.nombre.replace(/\.[a-z0-9]+$/i, "").replace(/[\s_\-.#]*\(?\d+\)?$/, "") || "animacion";
        if (!grupos.has(base)) grupos.set(base, []);
        (grupos.get(base) as number[]).push(i);
      });
      for (const [nombre, indices] of grupos) etiquetas.push({ nombre, indices, bucle: !SIN_BUCLE.test(nombre) });
    }
    const hoja: HojaImportada = { celdas, etiquetas };
    // Ancla y orientación si el atlas las trae en algún bloque de `meta`.
    for (const v of Object.values(meta)) {
      const o = comoObj(v), an = comoObj(o.ancla);
      if (typeof an.x === "number" && typeof an.y === "number") hoja.ancla = { x: an.x, y: an.y };
      if (o.mira === "izquierda" || o.mira === "derecha") hoja.mira = o.mira;
    }
    // Los bloques propios de la herramienta de origen se guardan para devolverlos al exportar.
    const propios = Object.entries(meta).filter(([k, v]) => esObj(v) && !["size", "retablo"].includes(k) && (esObj(v.ancla) || esObj(v.celda) || typeof v.mira === "string"));
    if (propios.length) hoja.metaExtra = clonar(Object.fromEntries(propios)) as Obj;
    return hoja;
  };

  /** Corta una hoja en celdas iguales. Las celdas vacías se descartan si se indica una imagen. */
  export const cortarRejilla = (w: number, h: number, celdaW: number, celdaH: number, margen = 0, separacion = 0, imagen?: Mapa, ms = 120): HojaImportada => {
    celdaW = Math.max(1, Math.round(celdaW)); celdaH = Math.max(1, Math.round(celdaH));
    const celdas: CeldaImportada[] = [], etiquetas: EtiquetaImportada[] = [];
    let fila = 0;
    for (let y = margen; y + celdaH <= h; y += celdaH + separacion, fila++) {
      const indices: number[] = [];
      for (let x = margen; x + celdaW <= w; x += celdaW + separacion) {
        if (imagen && !calcularCaja(recortar(imagen, x, y, celdaW, celdaH))) continue;
        indices.push(celdas.length);
        celdas.push({ nombre: `${fila}_${indices.length - 1}`, x, y, w: celdaW, h: celdaH, dx: 0, dy: 0, sw: celdaW, sh: celdaH, ms, girada: false });
      }
      if (indices.length) etiquetas.push({ nombre: `fila_${fila + 1}`, indices, bucle: true });
    }
    if (!celdas.length) throw new Error("La rejilla no produce ninguna celda con contenido.");
    return { celdas, etiquetas };
  };

  /** Extrae el fotograma de una celda con su tamaño original. */
  export const extraerCelda = (imagen: Mapa, c: CeldaImportada, w = c.sw, h = c.sh): Mapa => {
    const m = crearMapa(w, h);
    if (!c.girada) { for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) poner(m, c.dx + x, c.dy + y, leer(imagen, c.x + x, c.y + y)); return m; }
    // Fotograma guardado girado 90° en el sentido de las agujas del reloj: se deshace el giro.
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) poner(m, c.dx + x, c.dy + y, leer(imagen, c.x + (c.h - 1 - y), c.y + x));
    return m;
  };

  /** Crea un personaje de fotogramas libres a partir de una hoja. */
  export const importarPersonaje = (imagen: Mapa, hoja: HojaImportada, id: string, nombre: string): Personaje => {
    const w = Math.max(...hoja.celdas.map(c => c.sw)), h = Math.max(...hoja.celdas.map(c => c.sh));
    const pj = crearPersonajeVacio(id, nombre, w, h);
    const fotos = hoja.celdas.map(c => extraerCelda(imagen, c, w, h));
    const usados: string[] = [];
    for (const e of hoja.etiquetas) {
      const idAnim = idLibre(aId(e.nombre, "animacion"), usados); usados.push(idAnim);
      pj.animaciones.push({ id: idAnim, nombre: e.nombre, etiqueta: idLibre(e.nombre, pj.animaciones.map(a => a.etiqueta)), bucle: e.bucle, origen: "libre", claves: [], fotogramas: e.indices.map(i => ({ ms: hoja.celdas[i].ms, capas: { base: fotos[i] } })) });
    }
    if (hoja.ancla) pj.ancla = { x: limitar(Math.round(hoja.ancla.x), 0, w), y: limitar(Math.round(hoja.ancla.y), 0, h) };
    else {
      let caja: Caja | null = null; for (const f of fotos) caja = unirCajas(caja, calcularCaja(f));
      const primera = calcularCaja(fotos[hoja.etiquetas[0]?.indices[0] ?? 0]) ?? caja;
      if (caja && primera) pj.ancla = { x: Math.round(primera.x + primera.w / 2), y: caja.y + caja.h };
    }
    if (hoja.mira) pj.mira = hoja.mira;
    if (hoja.metaExtra) pj.metaImportada = hoja.metaExtra;
    // Lo que se pinte encima va al retoque de cada fotograma: se conserva al volver a importar la hoja.
    pj.retoqueAparte = true;
    // Paleta propia: los colores más usados de la hoja.
    const cuenta = new Map<number, number>(); for (const f of fotos) contarColores(f, cuenta);
    const colores = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 48).map(([c]) => colorAHex((c | 0xff000000) >>> 0));
    if (colores.length) pj.paleta.colores = colores;
    return pj;
  };

  // ---- Personaje por capas: un manifiesto JSON y una tira PNG por capa ----
  /** ¿Es un manifiesto de personaje por capas (plantilla de fotogramas, orden de capas y opciones con sus archivos)? */
  export const esManifiestoPorCapas = (v: unknown): v is Obj => esObj(v) && esObj(v.plantilla) && Array.isArray(v.orden_capas) && esObj(comoObj(v.plantilla).fotograma);
  interface OpcionDeCapas { categoria: string; genero: string; id: string; nombre: string; archivos: Obj }
  /** Opciones de un manifiesto: las comunes (listas en la raíz) y las de cada género. */
  const opcionesDeManifiesto = (m: Obj, genero: string): OpcionDeCapas[] => {
    const r: OpcionDeCapas[] = [], de = (categoria: string, lista: unknown, g: string): void => { if (Array.isArray(lista)) for (const o of lista) if (esObj(o) && esObj(o.archivos)) r.push({ categoria, genero: g, id: cad(o.id, categoria), nombre: cad(o.nombre, cad(o.id, categoria)), archivos: o.archivos }); };
    for (const [k, v] of Object.entries(comoObj(comoObj(m.generos)[genero]))) de(k, v, genero);
    for (const [k, v] of Object.entries(m)) if (k !== "frameTags" && k !== "orden_capas") de(k, v, "");
    return r;
  };
  /**
   * Crea un personaje por cada género del manifiesto. Cada opción (un peinado, una ropa…) pasa a ser una capa;
   * la variante base muestra la primera de cada categoría y hay una variante por cada paleta de color clave.
   * `imagen` devuelve la tira PNG de una ruta del manifiesto, o nada si no está.
   */
  export const importarPorCapas = (m: Obj, imagen: (ruta: string) => Mapa | undefined): { personajes: Personaje[]; avisos: string[] } => {
    const pl = comoObj(m.plantilla), fw = Math.max(1, num(comoObj(pl.fotograma).w, 32)), fh = Math.max(1, num(comoObj(pl.fotograma).h, 32)), orden = (m.orden_capas as unknown[]).map(x => cad(x)), avisos: string[] = [], personajes: Personaje[] = [];
    const total = Math.max(1, Math.round(num(pl.fotogramas, 1))), ms = (Array.isArray(pl.duraciones_ms) ? pl.duraciones_ms : []).map(x => Math.max(10, num(x, 100)));
    const etiquetas = (Array.isArray(m.frameTags) ? m.frameTags : []).filter(esObj), generos = Object.keys(comoObj(m.generos)), base = cad(m.id, "personaje");
    for (const g of generos.length ? generos : [""]) {
      const dg = comoObj(comoObj(m.generos)[g]), pj = crearPersonajeVacio(aId(g ? `${base}_${g}` : base, "personaje"), g ? `${base} · ${cad(dg.nombre, g)}` : base, fw, fh), ops = opcionesDeManifiesto(m, g), ocultas: string[] = [], vistas = new Set<string>(), info: Obj = {};
      pj.capas = []; const tiras = new Map<string, Mapa>();
      for (const ranura of orden) for (const o of ops) {
        const ruta = cad(comoObj(o.archivos.capas)[ranura]); if (!ruta) continue;
        const tira = imagen(ruta); if (!tira) { avisos.push(`Falta la imagen «${ruta}».`); continue; }
        const id = aId(`${ranura}__${o.id}`, "capa"); if (pj.capas.some(c => c.id === id)) continue;
        pj.capas.push({ id, nombre: `${ranura}: ${o.nombre}` }); tiras.set(id, tira);
        info[id] = { ranura, categoria: o.categoria, genero: o.genero, opcion: o.id, archivo: ruta, retrato: cad(comoObj(o.archivos.retrato)[ranura]), icono: cad(comoObj(o.archivos.icono)[ranura]) };
        // Se ve la primera opción de cada categoría; las demás quedan ocultas en la variante base.
        const clave = `${o.genero}|${o.categoria}`, primera = ops.find(x => `${x.genero}|${x.categoria}` === clave); if (primera !== o) ocultas.push(id); else vistas.add(id);
        for (const [donde, estampa] of [["retrato", pj.retrato], ["icono", pj.icono]] as [string, Estampa][]) { const r = cad(comoObj(o.archivos[donde])[ranura]), im = r ? imagen(r) : undefined; if (im) { estampa.w = im.w; estampa.h = im.h; estampa.capas[id] = im; } }
      }
      if (!pj.capas.length) { avisos.push(`${pj.nombre}: no se encontró ninguna capa.`); continue; }
      const cuadro = (id: string, i: number): Mapa | undefined => { const t = tiras.get(id) as Mapa, c = recortar(t, i * fw, 0, fw, fh); return estaVacio(c) ? undefined : c; };
      const usados: string[] = [];
      for (const e of etiquetas.length ? etiquetas : [{ name: "animacion", from: 0, to: total - 1, loop: true } as Obj]) {
        const de = limitar(Math.round(num(e.from)), 0, total - 1), a = limitar(Math.round(num(e.to, de)), de, total - 1), nombre = cad(e.name, "animacion"), idAnim = idLibre(aId(nombre, "animacion"), usados); usados.push(idAnim);
        pj.animaciones.push({ id: idAnim, nombre, etiqueta: nombre, bucle: e.loop !== false, origen: "libre", claves: [], fotogramas: Array.from({ length: a - de + 1 }, (_v, k) => { const capas: Record<string, Mapa> = {}; for (const c of pj.capas) { const im = cuadro(c.id, de + k); if (im) capas[c.id] = im; } return { ms: ms[de + k] ?? 120, capas }; }) });
      }
      const an = comoObj(pl.ancla); pj.ancla = { x: limitar(Math.round(num(an.x, fw / 2)), 0, fw), y: limitar(Math.round(num(an.y, fh)), 0, fh) }; if (pl.mira === "izquierda") pj.mira = "izquierda";
      if (typeof m.contorno === "string") pj.contorno = m.contorno;
      // Colores clave y sus paletas.
      const claves = comoObj(m.claves), paletas = comoObj(m.paletas), porDefecto = comoObj(m.paleta_por_defecto);
      pj.paleta.rampas = Object.entries(claves).filter(([, v]) => Array.isArray(v)).map(([k, v]) => ({ id: k, nombre: k, colores: (v as unknown[]).map(x => cad(x)) }));
      pj.variantes[0].capasOcultas = ocultas.slice();
      void paletas; void porDefecto; // Las paletas se eligen después, clave a clave, con `elegirPaletaPorCapas`.
      pj.metaImportada = { porCapas: { manifiesto: clonar(m), genero: g, capas: info } }; pj.retoqueAparte = true;
      personajes.push(pj);
    }
    return { personajes, avisos };
  };

  // ---- Opciones y paletas de un personaje por capas ----
  export interface CategoriaPorCapas { id: string; nombre: string; opciones: { id: string; nombre: string; capas: string[] }[]; elegida: string }
  const origenPorCapas = (pj: Personaje): Obj | null => { const o = comoObj(comoObj(pj.metaImportada).porCapas); return esObj(o.manifiesto) && esObj(o.capas) ? o : null; };
  /** Categorías de un personaje importado por capas (cuerpo, pelo, ropa…), con sus opciones y la que muestra una variante. */
  export const categoriasPorCapas = (pj: Personaje, v: Variante = varianteDe(pj)): CategoriaPorCapas[] => {
    const o = origenPorCapas(pj); if (!o) return [];
    const cats: CategoriaPorCapas[] = [], info = o.capas as Obj;
    // En el orden del manifiesto, que es el que ve quien lo escribió.
    for (const x of opcionesDeManifiesto(o.manifiesto as Obj, cad(o.genero))) {
      const capas = pj.capas.filter(c => { const d = comoObj(info[c.id]); return d.categoria === x.categoria && d.opcion === x.id; }).map(c => c.id); if (!capas.length) continue;
      let cat = cats.find(c => c.id === x.categoria); if (!cat) { cat = { id: x.categoria, nombre: x.categoria, opciones: [], elegida: "" }; cats.push(cat); }
      if (!cat.opciones.some(op => op.id === x.id)) cat.opciones.push({ id: x.id, nombre: x.nombre, capas });
    }
    for (const cat of cats) cat.elegida = cat.opciones.find(op => op.capas.some(id => !v.capasOcultas.includes(id)))?.id ?? "";
    return cats;
  };
  /** Muestra una opción de una categoría (o ninguna, con "") y oculta las demás, en una variante. */
  export const elegirOpcionPorCapas = (pj: Personaje, v: Variante, categoria: string, opcion: string): void => {
    const cat = categoriasPorCapas(pj, v).find(c => c.id === categoria); if (!cat) return;
    const todas = cat.opciones.flatMap(o => o.capas), ver = cat.opciones.find(o => o.id === opcion)?.capas ?? [];
    v.capasOcultas = [...v.capasOcultas.filter(id => !todas.includes(id)), ...todas.filter(id => !ver.includes(id))];
  };
  export interface PaletaPorCapas { clave: string; opciones: { id: string; nombre: string; colores: string[] }[]; elegida: string }
  /** Paletas de cada color clave, con la que usa una variante. Se combinan: una por clave. */
  export const paletasPorCapas = (pj: Personaje, v: Variante = varianteDe(pj)): PaletaPorCapas[] => {
    const o = origenPorCapas(pj); if (!o) return [];
    const m = o.manifiesto as Obj, paletas = comoObj(m.paletas);
    return pj.paleta.rampas.filter(r => Array.isArray(paletas[r.id])).map(r => {
      const opciones = (paletas[r.id] as unknown[]).filter(esObj).filter(p => Array.isArray(p.colores)).map(p => ({ id: cad(p.id), nombre: cad(p.nombre, cad(p.id)), colores: (p.colores as unknown[]).map(x => cad(x)) }));
      const actual = (v.rampas[r.id] ?? r.colores).join().toLowerCase();
      return { clave: r.id, opciones, elegida: opciones.find(p => p.colores.join().toLowerCase() === actual)?.id ?? "" };
    });
  };
  export const elegirPaletaPorCapas = (pj: Personaje, v: Variante, clave: string, paleta: string): void => {
    const p = paletasPorCapas(pj, v).find(x => x.clave === clave)?.opciones.find(x => x.id === paleta), base = pj.paleta.rampas.find(r => r.id === clave); if (!p || !base) return;
    if (p.colores.join().toLowerCase() === base.colores.join().toLowerCase()) delete v.rampas[clave]; else v.rampas[clave] = p.colores.slice();
  };
}
