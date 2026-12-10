// Exportadores de personajes: Phaser (atlas + JSON), RPG Maker MZ/MV y Godot 4.
// Cada exportador devuelve una lista de archivos (ruta y bytes); guardarlos es cosa de la interfaz.
namespace Retablo {
  export interface Atlas {
    imagen: Mapa;
    celdas: { x: number; y: number; w: number; h: number; ms: number }[];
    etiquetas: { nombre: string; de: number; a: number; bucle: boolean }[];
    puntos: Record<string, Record<string, { x: number; y: number; a: number }>>;
  }
  const json = (v: unknown): Uint8Array => textoABytes(JSON.stringify(v, null, 1) + "\n");
  const png = (m: Mapa): Uint8Array => codificarPng(m);
  const redondo = (n: number): number => Math.round(n * 100) / 100;

  /** Todos los fotogramas del personaje en una hoja de celdas iguales con 1 px de separación. */
  export const construirAtlas = (pj: Personaje, variante?: Variante): Atlas => {
    const w = pj.lienzo.w, h = pj.lienzo.h, v = variante ?? varianteDe(pj);
    const fotos: { m: Mapa; ms: number }[] = [], etiquetas: Atlas["etiquetas"] = [], puntos: Atlas["puntos"] = {};
    const usadas: string[] = [];
    for (const anim of pj.animaciones) {
      const de = fotos.length;
      anim.fotogramas.forEach((f, i) => {
        const p = puntosDeFotograma(pj, anim, i);
        if (Object.keys(p).length) { const r: Record<string, { x: number; y: number; a: number }> = {}; for (const [k, q] of Object.entries(p)) r[k] = { x: redondo(q.x), y: redondo(q.y), a: redondo(q.a) }; puntos[String(fotos.length)] = r; }
        fotos.push({ m: componerFotograma(pj, anim, i, { variante: v }), ms: f.ms });
      });
      const nombre = idLibre(anim.etiqueta || anim.id, usadas); usadas.push(nombre);
      etiquetas.push({ nombre, de, a: fotos.length - 1, bucle: anim.bucle });
    }
    const n = Math.max(1, fotos.length), cols = Math.max(1, Math.ceil(Math.sqrt(n * h / w))), filas = Math.ceil(n / cols);
    const imagen = crearMapa(cols * (w + 1) + 1, filas * (h + 1) + 1), celdas: Atlas["celdas"] = [];
    fotos.forEach((f, i) => {
      const x = 1 + (i % cols) * (w + 1), y = 1 + Math.floor(i / cols) * (h + 1);
      pegarCopia(imagen, f.m, x, y); celdas.push({ x, y, w, h, ms: f.ms });
    });
    return { imagen, celdas, etiquetas, puntos };
  };

  const sufijo = (pj: Personaje, v: Variante): string => v.id === pj.variantes[0].id ? "" : `_${aId(v.id)}`;
  const extras = (pj: Personaje, v: Variante, base: string): Archivo[] => {
    const r: Archivo[] = [];
    const retrato = componerEstampa(pj, pj.retrato, v), icono = componerEstampa(pj, pj.icono, v);
    if (!estaVacio(retrato)) r.push({ ruta: `${base}_retrato.png`, bytes: png(retrato) });
    if (!estaVacio(icono)) r.push({ ruta: `${base}_icono.png`, bytes: png(icono) });
    return r;
  };

  // ---- Phaser ----
  /** Atlas PNG + JSON «hash» con `frameTags`, compatible con `load.atlas` y `load.aseprite` de Phaser 3. */
  export const exportarPhaser = (pj: Personaje, variante?: Variante): Archivo[] => {
    const v = variante ?? varianteDe(pj), atlas = construirAtlas(pj, v), base = `${aId(pj.id)}${sufijo(pj, v)}`;
    const frames: Obj = {};
    atlas.celdas.forEach((c, i) => {
      frames[String(i)] = { frame: { x: c.x, y: c.y, w: c.w, h: c.h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: c.w, h: c.h }, sourceSize: { w: c.w, h: c.h }, duration: c.ms };
    });
    const datos = {
      frames,
      meta: {
        app: "RETABLO", version: String(VERSION_FORMATO), image: `${base}.png`, format: "RGBA8888", size: { w: atlas.imagen.w, h: atlas.imagen.h }, scale: "1",
        frameTags: atlas.etiquetas.map(e => ({ name: e.nombre, from: e.de, to: e.a, direction: "forward", loop: e.bucle })),
        retablo: {
          id: pj.id, nombre: pj.nombre, variante: v.id, arma: pj.arma, mira: pj.mira,
          celda: { w: pj.lienzo.w, h: pj.lienzo.h },
          ancla: { x: pj.ancla.x, y: pj.ancla.y, origen_x: redondo(pj.ancla.x / pj.lienzo.w), origen_y: redondo(pj.ancla.y / pj.lienzo.h) },
          puntos: atlas.puntos
        }
      } as Obj
    };
    // Si la hoja se importó con un bloque propio de otra herramienta, se devuelve con la celda, el ancla y la orientación de ahora.
    for (const [k, v] of Object.entries(comoObj(pj.metaImportada))) {
      if (k === "porCapas" || k in datos.meta || !esObj(v)) continue;
      const an = comoObj(v.ancla);
      datos.meta[k] = { ...v, ...(esObj(v.celda) ? { celda: { ...v.celda, w: pj.lienzo.w, h: pj.lienzo.h } } : {}), ...(esObj(v.ancla) ? { ancla: { ...an, x: pj.ancla.x, y: pj.ancla.y, ...("origen_x" in an ? { origen_x: Math.round(pj.ancla.x / pj.lienzo.w * 10000) / 10000 } : {}), ...("origen_y" in an ? { origen_y: Math.round(pj.ancla.y / pj.lienzo.h * 10000) / 10000 } : {}) } } : {}), ...(typeof v.mira === "string" ? { mira: pj.mira } : {}) };
    }
    return [{ ruta: `${base}.png`, bytes: png(atlas.imagen) }, { ruta: `${base}.json`, bytes: json(datos) }, ...extras(pj, v, base)];
  };

  // ---- Godot 4 ----
  /** SpriteFrames (.tres) con una AtlasTexture por fotograma + el PNG del atlas. */
  export const exportarGodot = (pj: Personaje, variante?: Variante, carpeta = "res://personajes/"): Archivo[] => {
    const v = variante ?? varianteDe(pj), atlas = construirAtlas(pj, v), base = `${aId(pj.id)}${sufijo(pj, v)}`;
    const dir = carpeta.endsWith("/") ? carpeta : carpeta + "/";
    const l: string[] = [];
    l.push(`[gd_resource type="SpriteFrames" load_steps=${atlas.celdas.length + 2} format=3]`, "");
    l.push(`[ext_resource type="Texture2D" path="${dir}${base}.png" id="1_atlas"]`, "");
    atlas.celdas.forEach((c, i) => { l.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_${i}"]`, `atlas = ExtResource("1_atlas")`, `region = Rect2(${c.x}, ${c.y}, ${c.w}, ${c.h})`, ""); });
    l.push("[resource]");
    const decimal = (n: number): string => { const s = String(Math.round(n * 1000) / 1000); return s.includes(".") ? s : s + ".0"; };
    const anims = atlas.etiquetas.map(e => {
      const indices = Array.from({ length: e.a - e.de + 1 }, (_x, i) => e.de + i);
      const media = indices.reduce((s, i) => s + atlas.celdas[i].ms, 0) / Math.max(1, indices.length) || 100;
      const frames = indices.map(i => `{\n"duration": ${decimal(atlas.celdas[i].ms / media)},\n"texture": SubResource("AtlasTexture_${i}")\n}`).join(", ");
      return `{\n"frames": [${frames}],\n"loop": ${e.bucle ? "true" : "false"},\n"name": &"${e.nombre.replace(/["\\]/g, "_")}",\n"speed": ${decimal(1000 / media)}\n}`;
    });
    l.push(`animations = [${anims.join(", ")}]`, "");
    return [{ ruta: `${base}.png`, bytes: png(atlas.imagen) }, { ruta: `${base}.tres`, bytes: textoABytes(l.join("\n")) }, ...extras(pj, v, base)];
  };

  // ---- RPG Maker MZ / MV ----
  /** Coloca un fotograma en una celda con el ancla abajo en el centro; opcionalmente en espejo. */
  const enCelda = (pj: Personaje, foto: Mapa, w: number, h: number, espejo: boolean, margenBajo = 0): Mapa => {
    const m = crearMapa(w, h), ox = Math.floor(w / 2) - pj.ancla.x, oy = h - margenBajo - pj.ancla.y;
    if (!espejo) { pegarCopia(m, foto, ox, oy); return m; }
    // En espejo: la columna x del lienzo cae a la misma distancia del ancla, al otro lado.
    for (let y = 0; y < foto.h; y++) for (let x = 0; x < foto.w; x++) { const c = foto.u[y * foto.w + x]; if (c >>> 24) poner(m, Math.floor(w / 2) + (pj.ancla.x - 1 - x), y + oy, c); }
    return m;
  };
  const muestras = (n: number, cuantas: number): number[] => n <= 1 ? Array(cuantas).fill(0) : Array.from({ length: cuantas }, (_x, i) => Math.min(n - 1, Math.round(i * (n - 1) / (cuantas - 1))));
  export interface OpcionesRpgMaker { celdaBatalla?: number | "auto"; variante?: Variante }
  export interface ResultadoRpgMaker { archivos: Archivo[]; avisos: string[] }
  /** Orden de los 18 movimientos del batallero lateral de RPG Maker y la animación de RETABLO que usa cada uno. */
  export const MOVIMIENTOS_SV: [string, string, "todo" | "inicio" | "fin" | "ultimo"][] = [
    ["walk", "andar", "todo"], ["wait", "reposo", "todo"], ["chant", "habilidad", "inicio"], ["guard", "guardia", "fin"], ["damage", "golpe", "todo"], ["evade", "guardia", "todo"],
    ["thrust", "ataque", "todo"], ["swing", "ataque", "todo"], ["missile", "ataque", "todo"], ["skill", "habilidad", "todo"], ["spell", "habilidad", "fin"], ["item", "habilidad", "inicio"],
    ["escape", "correr", "todo"], ["victory", "victoria", "todo"], ["dying", "golpe", "ultimo"], ["abnormal", "golpe", "inicio"], ["sleep", "muerte", "ultimo"], ["dead", "muerte", "ultimo"]
  ];
  /**
   * Hojas para RPG Maker MZ/MV de un personaje:
   *  - img/characters/$nombre.png: caminar, 3 columnas × 4 filas (abajo, izquierda, derecha, arriba).
   *  - img/sv_actors/nombre.png: batallero lateral, 9 × 6 celdas (64 × 64 por defecto), mirando a la izquierda.
   * Si el personaje no tiene animaciones «andar_abajo» y «andar_arriba», esas filas usan la vista lateral.
   */
  export const exportarRpgMaker = (pj: Personaje, opciones: OpcionesRpgMaker = {}): ResultadoRpgMaker => {
    const v = opciones.variante ?? varianteDe(pj), base = `${aId(pj.id)}${sufijo(pj, v)}`, avisos: string[] = [], archivos: Archivo[] = [];
    const mem = new Map<string, Mapa>();
    const foto = (a: Animacion, i: number): Mapa => { const k = `${a.id}:${i}`; if (!mem.has(k)) mem.set(k, componerFotograma(pj, a, i, { variante: v })); return mem.get(k) as Mapa; };
    const cualquiera = pj.animaciones[0];
    if (!cualquiera) return { archivos, avisos: [`${pj.nombre}: sin animaciones.`] };
    const rol = (r: string): Animacion => animacionDeRol(pj, r) ?? animacionDeRol(pj, "reposo") ?? cualquiera;
    const derecha = pj.mira === "derecha";

    // Caminar 3 × 4.
    const lateral = rol("andar"), quieto = animacionDeRol(pj, "reposo");
    const trio = (a: Animacion): Mapa[] => {
      const n = a.fotogramas.length;
      if (n >= 3) return [foto(a, 0), a === lateral && quieto ? foto(quieto, 0) : foto(a, Math.round(n / 4)), foto(a, Math.floor(n / 2))];
      return [foto(a, 0), foto(a, Math.min(1, n - 1)), foto(a, n - 1)];
    };
    const filas: { fotos: Mapa[]; espejo: boolean }[] = [];
    const abajo = animacionDeRol(pj, "andar_abajo"), arriba = animacionDeRol(pj, "andar_arriba"), izq = animacionDeRol(pj, "andar_izquierda"), der = animacionDeRol(pj, "andar_derecha");
    filas.push(abajo ? { fotos: trio(abajo), espejo: false } : { fotos: trio(lateral), espejo: !derecha });
    filas.push(izq ? { fotos: trio(izq), espejo: false } : { fotos: trio(der ?? lateral), espejo: der ? true : derecha });
    filas.push(der ? { fotos: trio(der), espejo: false } : { fotos: trio(izq ?? lateral), espejo: izq ? true : !derecha });
    filas.push(arriba ? { fotos: trio(arriba), espejo: false } : { fotos: trio(lateral), espejo: derecha });
    if (!abajo || !arriba) avisos.push(`${pj.nombre}: sin «andar_abajo» o «andar_arriba»; esas filas de caminar usan la vista lateral.`);
    let caja: Caja | null = null;
    for (const f of filas) for (const m of f.fotos) caja = unirCajas(caja, calcularCaja(m));
    if (caja) {
      const medio = Math.max(pj.ancla.x - caja.x, caja.x + caja.w - pj.ancla.x, 4);
      const cw = Math.max(16, Math.ceil(medio) * 2 + 2), ch = Math.max(16, pj.ancla.y - caja.y + 1);
      const hoja = crearMapa(cw * 3, ch * 4);
      filas.forEach((f, y) => f.fotos.forEach((m, x) => pegarCopia(hoja, enCelda(pj, m, cw, ch, f.espejo), x * cw, y * ch)));
      archivos.push({ ruta: `img/characters/$${base}.png`, bytes: png(hoja) });
    }

    // Batallero lateral 9 × 6.
    const usadas: { fotos: Mapa[]; espejo: boolean }[] = MOVIMIENTOS_SV.map(([nombre, r, modo]) => {
      const a = rol(r), n = a.fotogramas.length;
      const indices = modo === "ultimo" ? [n - 1, n - 1, n - 1] : modo === "inicio" ? muestras(Math.max(1, Math.ceil(n / 2)), 3) : modo === "fin" ? [Math.max(0, n - 3), Math.max(0, n - 2), n - 1] : muestras(n, 3);
      // «escape» se dibuja huyendo: mira al lado contrario que el resto.
      return { fotos: indices.map(i => foto(a, i)), espejo: nombre === "escape" ? !derecha : derecha };
    });
    let cajaSv: Caja | null = null;
    for (const u of usadas) for (const m of u.fotos) cajaSv = unirCajas(cajaSv, calcularCaja(m));
    let celda = typeof opciones.celdaBatalla === "number" ? Math.max(8, Math.round(opciones.celdaBatalla)) : 64;
    if (cajaSv) {
      const medio = Math.max(pj.ancla.x - cajaSv.x, cajaSv.x + cajaSv.w - pj.ancla.x), necesario = Math.max(Math.ceil(medio) * 2, pj.ancla.y - cajaSv.y + 2);
      if (opciones.celdaBatalla === "auto") celda = Math.max(64, Math.ceil(necesario / 8) * 8);
      else if (necesario > celda) avisos.push(`${pj.nombre}: algún fotograma del batallero no cabe en ${celda} × ${celda} px y queda recortado (hacen falta ${necesario} px). Usa el tamaño de celda automático.`);
    }
    const sv = crearMapa(celda * 9, celda * 6);
    usadas.forEach((u, m) => u.fotos.forEach((f, i) => pegarCopia(sv, enCelda(pj, f, celda, celda, u.espejo, 2), (Math.floor(m / 6) * 3 + i) * celda, (m % 6) * celda)));
    archivos.push({ ruta: `img/sv_actors/${base}.png`, bytes: png(sv) });
    return { archivos, avisos };
  };
  /** Hoja de caras de RPG Maker: 4 × 2 celdas de 144 × 144 con el retrato de hasta ocho personajes. */
  export const exportarCarasRpgMaker = (personajes: Personaje[], nombre: string): Archivo[] => {
    const conRetrato = personajes.map(pj => ({ pj, m: componerEstampa(pj, pj.retrato) })).filter(x => !estaVacio(x.m));
    const archivos: Archivo[] = [];
    for (let hoja = 0; hoja * 8 < conRetrato.length; hoja++) {
      const m = crearMapa(576, 288);
      conRetrato.slice(hoja * 8, hoja * 8 + 8).forEach((x, i) => {
        const escala = Math.max(1, Math.floor(144 / Math.max(x.m.w, x.m.h)));
        const cara = x.m.w > 144 || x.m.h > 144 ? escalar(x.m, Math.round(x.m.w * 144 / Math.max(x.m.w, x.m.h)), Math.round(x.m.h * 144 / Math.max(x.m.w, x.m.h))) : escalar(x.m, x.m.w * escala, x.m.h * escala);
        pegarCopia(m, cara, (i % 4) * 144 + Math.floor((144 - cara.w) / 2), Math.floor(i / 4) * 144 + (144 - cara.h));
      });
      archivos.push({ ruta: `img/faces/${aId(nombre, "caras")}${hoja ? `_${hoja + 1}` : ""}.png`, bytes: png(m) });
    }
    return archivos;
  };

  // ---- Por capas: una tira PNG por capa y un manifiesto JSON ----
  /** Tira horizontal con todos los fotogramas de una capa, en el orden de las animaciones. */
  const tiraDeCapa = (pj: Personaje, capa: string): Mapa => {
    const fotos = pj.animaciones.flatMap(a => a.fotogramas), tira = crearMapa(Math.max(1, fotos.length) * pj.lienzo.w, pj.lienzo.h);
    fotos.forEach((f, i) => { const m = f.capas?.[capa]; if (m) pegarCopia(tira, m, i * pj.lienzo.w, 0); });
    return tira;
  };
  /**
   * Personajes por capas: `capas/…png` (una tira por capa) y un manifiesto JSON con la plantilla de fotogramas, las etiquetas,
   * el orden de las capas y los colores clave. Los personajes importados de un manifiesto vuelven a sus mismos archivos.
   */
  export const exportarPorCapas = (personajes: Personaje[]): ResultadoRpgMaker => {
    const archivos: Archivo[] = [], avisos: string[] = [], manifiestos = new Map<string, Obj>(), poner = (ruta: string, m: Mapa): void => { if (ruta && !archivos.some(a => a.ruta === ruta)) archivos.push({ ruta, bytes: png(m) }); };
    for (const pj of personajes) {
      if (!pj.animaciones.length) { avisos.push(`${pj.nombre}: sin animaciones.`); continue; }
      if (pj.animaciones.some(a => a.origen !== "libre")) {
        // Con esqueleto, las capas se cruzan hueso a hueso y no se pueden separar en tiras: va una sola capa con el fotograma ya compuesto.
        const base = aId(pj.id), fotos = pj.animaciones.flatMap(a => a.fotogramas.map((f, i) => ({ m: componerFotograma(pj, a, i), ms: f.ms }))), tira = crearMapa(Math.max(1, fotos.length) * pj.lienzo.w, pj.lienzo.h); let de = 0;
        fotos.forEach((f, i) => pegarCopia(tira, f.m, i * pj.lienzo.w, 0)); poner(`capas/${base}/compuesto.png`, tira);
        manifiestos.set(pj.id, { id: pj.id, version: 1, plantilla: { fotograma: { w: pj.lienzo.w, h: pj.lienzo.h }, fotogramas: fotos.length, hoja: { w: tira.w, h: tira.h }, disposicion: "tira horizontal", ancla: { x: pj.ancla.x, y: pj.ancla.y, origen_x: Math.round(pj.ancla.x / pj.lienzo.w * 10000) / 10000, origen_y: Math.round(pj.ancla.y / pj.lienzo.h * 10000) / 10000 }, mira: pj.mira, duraciones_ms: fotos.map(f => f.ms) },
          frameTags: pj.animaciones.map(a => { const e = { name: a.etiqueta || a.id, from: de, to: de + a.fotogramas.length - 1, direction: "forward", loop: a.bucle }; de += a.fotogramas.length; return e; }), orden_capas: ["compuesto"], contorno: pj.contorno, claves: Object.fromEntries(pj.paleta.rampas.map(r => [r.id, r.colores.slice()])), opciones: [{ id: "compuesto", nombre: pj.nombre, archivos: { capas: { compuesto: `capas/${base}/compuesto.png` } } }], generos: {} });
        avisos.push(`${pj.nombre}: tiene esqueleto. Se exporta en una sola capa con cada fotograma ya compuesto, porque sus capas se cruzan hueso a hueso.`); continue;
      }
      const origen = comoObj(comoObj(pj.metaImportada).porCapas), info = comoObj(origen.capas), fotos = pj.animaciones.flatMap(a => a.fotogramas); let desde = 0;
      const plantilla = { fotograma: { w: pj.lienzo.w, h: pj.lienzo.h }, fotogramas: fotos.length, hoja: { w: fotos.length * pj.lienzo.w, h: pj.lienzo.h }, disposicion: "tira horizontal", ancla: { x: pj.ancla.x, y: pj.ancla.y, origen_x: Math.round(pj.ancla.x / pj.lienzo.w * 10000) / 10000, origen_y: Math.round(pj.ancla.y / pj.lienzo.h * 10000) / 10000 }, mira: pj.mira, duraciones_ms: fotos.map(f => f.ms) };
      const etiquetas = pj.animaciones.map(a => { const e = { name: a.etiqueta || a.id, from: desde, to: desde + a.fotogramas.length - 1, direction: "forward", loop: a.bucle }; desde += a.fotogramas.length; return e; });
      const claves = Object.fromEntries(pj.paleta.rampas.map(r => [r.id, r.colores.slice()]));
      // Retoque aparte (personaje importado): va en una capa «retoque» más, encima; lo borrado con la goma no se puede separar en capas.
      const conRetoque = fotos.some(f => f.retoque && !estaVacio(f.retoque)), rutaRetoque = `capas/${aId(pj.id)}/retoque.png`;
      if (fotos.some(f => f.borrado && !estaVacio(f.borrado))) avisos.push(`${pj.nombre}: lo borrado con la goma sobre lo importado no se puede separar en capas; pasa el retoque a la capa antes de exportar.`);
      if (conRetoque) { const t = crearMapa(Math.max(1, fotos.length) * pj.lienzo.w, pj.lienzo.h); fotos.forEach((f, i) => { if (f.retoque) pegarCopia(t, f.retoque, i * pj.lienzo.w, 0); }); poner(rutaRetoque, t); }
      if (esObj(origen.manifiesto)) {
        const idM = cad(origen.manifiesto.id, pj.id); let m = manifiestos.get(idM);
        if (!m) { m = clonar(origen.manifiesto) as Obj; m.plantilla = { ...comoObj(m.plantilla), ...plantilla, ancla: { ...comoObj(comoObj(m.plantilla).ancla), ...plantilla.ancla } }; m.frameTags = etiquetas; m.contorno = pj.contorno; m.claves = { ...comoObj(m.claves), ...claves }; manifiestos.set(idM, m); }
        for (const c of pj.capas) { const d = comoObj(info[c.id]); if (!d.archivo) { avisos.push(`${pj.nombre}: la capa «${c.nombre}» no venía en el manifiesto y no se exporta.`); continue; } poner(cad(d.archivo), tiraDeCapa(pj, c.id)); if (d.retrato && pj.retrato.capas[c.id]) poner(cad(d.retrato), pj.retrato.capas[c.id]); if (d.icono && pj.icono.capas[c.id]) poner(cad(d.icono), pj.icono.capas[c.id]); }
        if (conRetoque) { const orden = (Array.isArray(m.orden_capas) ? m.orden_capas : (m.orden_capas = [])) as string[]; if (!orden.includes("retoque")) orden.push("retoque"); ((m.retoque = Array.isArray(m.retoque) ? m.retoque : []) as Obj[]).push({ id: aId(pj.id), nombre: `Retoque ${pj.nombre}`, archivos: { capas: { retoque: rutaRetoque } } }); }
      } else {
        const base = aId(pj.id), capas: Obj = {};
        for (const c of pj.capas) { capas[c.id] = `capas/${base}/${aId(c.id)}.png`; poner(cad(capas[c.id]), tiraDeCapa(pj, c.id)); }
        manifiestos.set(pj.id, { id: pj.id, version: 1, plantilla, frameTags: etiquetas, orden_capas: [...pj.capas.map(c => c.id), ...(conRetoque ? ["retoque"] : [])], contorno: pj.contorno, claves, paletas: Object.fromEntries(pj.paleta.rampas.map(r => [r.id, pj.variantes.filter(v => Array.isArray(v.rampas[r.id])).map(v => ({ id: v.id, nombre: v.nombre, colores: v.rampas[r.id] }))])), opciones: [...pj.capas.map(c => ({ id: c.id, nombre: c.nombre, archivos: { capas: { [c.id]: capas[c.id] } } })), ...(conRetoque ? [{ id: "retoque", nombre: "Retoque", archivos: { capas: { retoque: rutaRetoque } } }] : [])], generos: {} });
      }
    }
    for (const [id, m] of manifiestos) archivos.push({ ruta: `${aId(id)}_capas.json`, bytes: json(m) });
    return { archivos, avisos };
  };

  export type FormatoExportacion = "phaser" | "rpgmaker" | "godot" | "capas";
  export interface OpcionesExportacion { formato: FormatoExportacion; personajes: Personaje[]; todasLasVariantes?: boolean; celdaBatalla?: number | "auto"; carpetaGodot?: string; nombreProyecto?: string }
  /** Punto de entrada común: exporta varios personajes a un formato. */
  export const exportarPersonajes = (o: OpcionesExportacion): ResultadoRpgMaker => {
    const archivos: Archivo[] = [], avisos: string[] = [];
    if (o.formato === "capas") return exportarPorCapas(o.personajes);
    for (const pj of o.personajes) {
      if (!pj.animaciones.length) { avisos.push(`${pj.nombre}: sin animaciones.`); continue; }
      const variantes = o.todasLasVariantes ? pj.variantes : [varianteDe(pj)];
      for (const v of variantes) {
        if (o.formato === "phaser") archivos.push(...exportarPhaser(pj, v));
        else if (o.formato === "godot") archivos.push(...exportarGodot(pj, v, o.carpetaGodot));
        else { const r = exportarRpgMaker(pj, { variante: v, celdaBatalla: o.celdaBatalla }); archivos.push(...r.archivos); avisos.push(...r.avisos); }
      }
    }
    if (o.formato === "rpgmaker") archivos.push(...exportarCarasRpgMaker(o.personajes, o.nombreProyecto ?? "caras"));
    return { archivos, avisos };
  };
}
