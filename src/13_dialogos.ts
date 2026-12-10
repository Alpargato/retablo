// Diálogos (personaje nuevo, plantillas, importación, propiedades, ejemplos) y módulos fuera del Taller.
namespace Retablo {
  export const cerrarDialogo = (): void => { vaciar($("dialogo")).classList.add("oculto"); };
  export const abrirDialogo = (tituloTexto: string, cuerpo: HTMLElement, acciones: HTMLElement[], clase = ""): void => {
    const velo = vaciar($("dialogo"));
    velo.append(el("section", { className: `ventana ${clase}`, role: "dialog", "aria-modal": "true" },
      el("header", null, (() => { const s = el("strong", null, tr(tituloTexto)); const f = fuenteDe(tituloTexto); if (f) s.dataset.i18n = f; return s; })(), boton("Cerrar", cerrarDialogo, { id: "cerrarDialogo" })), cuerpo, el("footer", null, ...acciones)));
    velo.classList.remove("oculto");
  };

  // ---- Personaje nuevo ----
  const TAMANOS: [string, string, number, number, number][] = [
    ["chibi48", "Chibi de 48 px (lienzo 112 × 80)", 112, 80, 48], ["chico32", "Pequeño de 32 px (lienzo 80 × 56)", 80, 56, 32],
    ["grande64", "Grande de 64 px (lienzo 144 × 104)", 144, 104, 64], ["medida", "A medida", 112, 80, 48]
  ];
  export const dialogoNuevoPersonaje = (): void => {
    const o = { nombre: "Personaje", tipo: "maniqui", tam: "chibi48", w: 112, h: 80, alto: 48, proporcion: "chibi", peinado: "corto", mangas: "cortas", pantalon: "largo", arma: "espada", plantillas: true };
    const cuerpo = el("div", { className: "campos ancho" });
    const pintar = (): void => {
      vaciar(cuerpo);
      cuerpo.append(campoTexto("Nombre", o.nombre, v => { o.nombre = v || o.nombre; }, { id: "npNombre" }),
        campoLista("Punto de partida", o.tipo, [["maniqui", tr("Maniquí con esqueleto y capas")], ["vacio", tr("Lienzo vacío (dibujo libre)")]], v => { o.tipo = v; pintar(); }, { id: "npTipo" }),
        campoLista("Tamaño", o.tam, TAMANOS.map(t => [t[0], tr(t[1])]), v => { o.tam = v; const t = TAMANOS.find(x => x[0] === v); if (t && v !== "medida") { o.w = t[2]; o.h = t[3]; o.alto = t[4]; } pintar(); }, { id: "npTam" }));
      if (o.tam === "medida") cuerpo.append(campoNumero("Ancho del lienzo", o.w, v => { o.w = limitar(Math.round(v), 8, 512); }, { id: "npW", min: 8, max: 512 }), campoNumero("Alto del lienzo", o.h, v => { o.h = limitar(Math.round(v), 8, 512); }, { id: "npH", min: 8, max: 512 }),
        campoNumero("Altura del personaje", o.alto, v => { o.alto = limitar(Math.round(v), 12, 480); }, { id: "npAlto", min: 12, max: 480 }));
      if (o.tipo === "maniqui") cuerpo.append(
        campoLista("Proporción", o.proporcion, [["chibi", tr("Chibi (cabeza grande)")], ["media", tr("Media")], ["alta", tr("Alta (realista)")]], v => { o.proporcion = v; }, { id: "npProporcion" }),
        campoLista("Peinado", o.peinado, [["corto", tr("Corto")], ["melena", tr("Melena")], ["coleta", tr("Coleta")], ["cresta", tr("Cresta")], ["calvo", tr("Sin pelo")]], v => { o.peinado = v; }, { id: "npPeinado" }),
        campoLista("Mangas", o.mangas, [["sin", tr("Sin mangas")], ["cortas", tr("Cortas")], ["largas", tr("Largas")]], v => { o.mangas = v; }, { id: "npMangas" }),
        campoLista("Pantalón", o.pantalon, [["largo", tr("Largo")], ["corto", tr("Corto")]], v => { o.pantalon = v; }, { id: "npPantalon" }),
        campoLista("Arma", o.arma, ARMAS.map(a => [a, tr(NOMBRES_ARMA[a])]), v => { o.arma = v; }, { id: "npArma" }),
        campoCasilla("Crear las nueve animaciones de plantilla para esa arma", o.plantillas, v => { o.plantillas = v; }, { id: "npPlantillas" }));
    };
    pintar();
    abrirDialogo("Personaje nuevo", cuerpo, [boton("Crear", () => {
      cerrarDialogo();
      cambiar(() => {
        const id = idLibre(aId(o.nombre, "personaje"), app.proyecto.personajes.map(p => p.id));
        let pj: Personaje;
        if (o.tipo === "maniqui") {
          pj = crearManiqui({ id, nombre: o.nombre, w: o.w, h: Math.max(o.h, o.alto + 6), alto: Math.min(o.alto, o.h - 4), proporcion: o.proporcion as Proporcion, peinado: o.peinado as Peinado, mangas: o.mangas as "sin", pantalon: o.pantalon as "largo", arma: o.arma });
          // El retrato y el icono los dibuja ya el maniquí, a su tamaño.
          if (o.plantillas) aplicarTodasLasPlantillas(pj, o.arma); else aplicarPlantilla(pj, "reposo", o.arma);
        } else { pj = crearPersonajeVacio(id, o.nombre, o.w, o.h); pj.animaciones.push(crearAnimacionLibre("reposo", tr("Reposo"), 1)); pj.animaciones[0].etiqueta = "idle"; }
        app.proyecto.personajes.push(pj); app.pj = app.proyecto.personajes.length - 1; app.anim = 0; app.foto = 0; app.modo = "animacion"; app.seleccion = null;
      });
      ajustarZoom(); pintarTodo(); estado(`${tr("Personaje creado:")} ${o.nombre}`);
    }, { id: "npCrear", className: "principal" })]);
  };

  // ---- Plantillas ----
  export const dialogoPlantilla = (): void => {
    const pj = pjActual(); if (!pj) return;
    const o = { mov: "todos", arma: pj.arma, arte: true };
    const cuerpo = el("div", { className: "campos ancho" },
      campoLista("Movimiento", o.mov, [["todos", tr("Todos (los nueve)")], ...MOVIMIENTOS.map(m => [m, tr(NOMBRES_MOVIMIENTO[m])] as [string, string])], v => { o.mov = v; }, { id: "plMovimiento" }),
      campoLista("Arma", o.arma, ARMAS.map(a => [a, tr(NOMBRES_ARMA[a])]), v => { o.arma = v; }, { id: "plArma" }),
      campoCasilla("Dibujar también el arte de esa arma en la pieza «arma»", o.arte, v => { o.arte = v; }, { id: "plArte" }),
      el("p", { className: "nota" }, tr("Las animaciones que ya vengan de una plantilla se regeneran y conservan su retoque. Las demás no se tocan.")));
    abrirDialogo("Plantillas de animación", cuerpo, [boton("Aplicar", () => {
      cerrarDialogo();
      cambiar(() => {
        if (o.arte && o.arma !== pj.arma) generarArma(pj, o.arma); else pj.arma = o.arma;
        const movs = o.mov === "todos" ? MOVIMIENTOS.slice() : [o.mov];
        let ultima: Animacion | undefined;
        for (const m of movs) ultima = aplicarPlantilla(pj, m, o.arma, pj.animaciones.find(a => a.origen === "esqueleto" && a.plantilla?.movimiento === m));
        if (ultima && movs.length === 1) { app.anim = pj.animaciones.indexOf(ultima); app.foto = 0; }
        app.modo = "animacion";
      });
      estado(tr("Plantilla aplicada."));
    }, { id: "plAplicar", className: "principal" })]);
  };

  // ---- Importar hoja ----
  export const dialogoImportar = (pngInicial?: File, jsonInicial?: File): void => {
    const o = { png: pngInicial ?? null as File | null, json: jsonInicial ?? null as File | null, modo: "json", celdaW: 32, celdaH: 32, margen: 0, separacion: 0, ms: 120, nombre: "", destino: "nuevo" };
    let imagen: Mapa | null = null, hoja: HojaImportada | null = null, error = "";
    const cuerpo = el("div", { className: "campos ancho" });
    const analizar = async (): Promise<void> => {
      hoja = null; error = "";
      try {
        if (o.png && !imagen) imagen = await leerImagen(o.png);
        if (!imagen) return;
        if (o.modo === "json") { if (!o.json) return; hoja = analizarAtlas(JSON.parse(await o.json.text())); }
        else hoja = cortarRejilla(imagen.w, imagen.h, o.celdaW, o.celdaH, o.margen, o.separacion, o.destino === "capa" ? undefined : imagen, o.ms); // Como capa se conservan las celdas vacías para no descolocar los fotogramas.
        const fuera = hoja.celdas.find(c => c.x + (c.girada ? c.h : c.w) > (imagen as Mapa).w || c.y + (c.girada ? c.w : c.h) > (imagen as Mapa).h);
        if (fuera) { hoja = null; error = tr("El JSON no corresponde a esta imagen: hay fotogramas fuera de ella."); }
      } catch (e) { hoja = null; error = e instanceof SyntaxError ? tr("El archivo no es un JSON válido.") : tr((e as Error).message); }
    };
    const pintar = (): void => {
      vaciar(cuerpo);
      const png = el("input", { type: "file", accept: "image/png,image/webp,image/jpeg,image/gif", id: "impPng" });
      png.onchange = () => { o.png = png.files?.[0] ?? null; imagen = null; if (o.png && !o.nombre) o.nombre = o.png.name.replace(/\.[^.]+$/, ""); void analizar().then(pintar); };
      cuerpo.append(el("label", { className: "campo" }, el("span", null, tr("Imagen de la hoja (PNG)")), png, o.png ? el("small", null, o.png.name) : null));
      cuerpo.append(campoLista("Cómo se corta", o.modo, [["json", tr("Con un JSON de Phaser o Aseprite")], ["rejilla", tr("Por rejilla de celdas iguales")]], v => { o.modo = v; void analizar().then(pintar); }, { id: "impModo" }));
      if (o.modo === "json") {
        const json = el("input", { type: "file", accept: ".json,application/json", id: "impJson" });
        json.onchange = () => { o.json = json.files?.[0] ?? null; void analizar().then(pintar); };
        cuerpo.append(el("label", { className: "campo" }, el("span", null, tr("JSON del atlas")), json, o.json ? el("small", null, o.json.name) : null));
      } else {
        const re = (): void => { void analizar().then(pintar); };
        cuerpo.append(campoNumero("Ancho de celda", o.celdaW, v => { o.celdaW = Math.max(1, Math.round(v)); re(); }, { id: "impCeldaW", min: 1 }), campoNumero("Alto de celda", o.celdaH, v => { o.celdaH = Math.max(1, Math.round(v)); re(); }, { id: "impCeldaH", min: 1 }),
          campoNumero("Margen", o.margen, v => { o.margen = Math.max(0, Math.round(v)); re(); }, { id: "impMargen", min: 0 }), campoNumero("Separación", o.separacion, v => { o.separacion = Math.max(0, Math.round(v)); re(); }, { id: "impSeparacion", min: 0 }),
          campoNumero("Duración (ms)", o.ms, v => { o.ms = limitar(Math.round(v), 10, 60000); re(); }, { id: "impMs", min: 10 }));
      }
      cuerpo.append(campoTexto("Nombre del personaje", o.nombre, v => { o.nombre = v; }, { id: "impNombre" }));
      if (pjActual()) cuerpo.append(campoLista("Destino", o.destino, [["nuevo", tr("Personaje nuevo")], ["actual", tr("Añadir las animaciones al personaje actual")], ["sustituir", tr("Volver a importar sobre el personaje actual (conserva el retoque)")], ["capa", tr("Capa nueva sobre los fotogramas del personaje actual")]], v => { o.destino = v; void analizar().then(pintar); }, { id: "impDestino" }));
      const resumen = el("div", { className: "resumen", id: "impResumen" });
      if (error) resumen.append(el("p", { className: "error" }, error));
      else if (hoja && imagen) {
        resumen.append(el("p", null, `${hoja.celdas.length} ${tr("fotogramas")} · ${hoja.etiquetas.length} ${tr("animaciones")}: ${hoja.etiquetas.map(e => `${e.nombre} (${e.indices.length})`).join(", ")}`));
        const fila = el("div", { className: "tira" });
        for (const e of hoja.etiquetas.slice(0, 12)) fila.append(miniatura(extraerCelda(imagen, hoja.celdas[e.indices[0]]), 64, 64));
        resumen.append(fila);
      } else resumen.append(el("p", { className: "nota" }, tr(o.modo === "json" ? "Elige la imagen y su JSON." : "Elige la imagen y el tamaño de celda.")));
      cuerpo.append(resumen);
      (document.getElementById("impImportar") as HTMLButtonElement | null)?.toggleAttribute("disabled", !hoja);
    };
    abrirDialogo("Importar hoja", cuerpo, [boton("Importar", () => {
      if (!hoja || !imagen) return;
      const h = hoja, img = imagen, nombre = o.nombre || tr("Importado");
      let colocados = -1;
      cerrarDialogo();
      cambiar(() => {
        const actual = pjActual();
        if (o.destino === "capa" && actual) {
          const id = idLibre(aId(nombre, "capa"), actual.capas.map(c => c.id)); actual.capas.push({ id, nombre });
          colocados = anadirHojaComoCapa(actual, img, h, id); app.capa = id;
        } else if (o.destino === "actual" && actual) { const antes = actual.animaciones.length; anadirHoja(actual, img, h, actual.capas.some(c => c.id === app.capa) ? app.capa : actual.capas[0].id); app.anim = antes; }
        else if (o.destino === "sustituir" && actual) { const r = reemplazarHoja(actual, img, h, actual.capas.some(c => c.id === "base") ? "base" : actual.capas.some(c => c.id === app.capa) ? app.capa : actual.capas[0].id); colocados = -2; estado(`${tr("Hoja importada de nuevo:")} ${r.sustituidas} ${tr("sustituidas")}, ${r.nuevas} ${tr("nuevas")}`); }
        else { app.proyecto.personajes.push(importarPersonaje(img, h, idLibre(aId(nombre, "importado"), app.proyecto.personajes.map(p => p.id)), nombre)); app.pj = app.proyecto.personajes.length - 1; app.anim = 0; }
        app.foto = 0; app.modo = "animacion"; app.seleccion = null;
      });
      ajustarZoom(); pintarTodo(); if (colocados !== -2) estado(colocados >= 0 ? `${tr("Capa importada:")} ${colocados} / ${h.celdas.length} ${tr("fotogramas")}` : `${tr("Hoja importada:")} ${h.celdas.length} ${tr("fotogramas")}`);
    }, { id: "impImportar", className: "principal", disabled: true })], "ancha");
    void analizar().then(pintar);
  };

  // ---- Propiedades del personaje ----
  export const dialogoPropiedades = (): void => {
    const pj = pjActual(); if (!pj) return;
    const o = { nombre: pj.nombre, w: pj.lienzo.w, h: pj.lienzo.h, dx: 0, dy: 0, ax: pj.ancla.x, ay: pj.ancla.y, mira: pj.mira as string, contorno: pj.contorno, auto: pj.contornoAuto, arma: pj.arma };
    const cuerpo = el("div", { className: "campos ancho" },
      campoTexto("Nombre", o.nombre, v => { o.nombre = v || o.nombre; }, { id: "ppNombre" }),
      campoLista("Mira hacia", o.mira, [["derecha", tr("La derecha")], ["izquierda", tr("La izquierda")]], v => { o.mira = v; }, { id: "ppMira" }),
      campoNumero("Ancho del lienzo", o.w, v => { o.w = limitar(Math.round(v), 8, 512); }, { id: "ppW", min: 8, max: 512 }), campoNumero("Alto del lienzo", o.h, v => { o.h = limitar(Math.round(v), 8, 512); }, { id: "ppH", min: 8, max: 512 }),
      campoNumero("Desplazar el contenido en X", o.dx, v => { o.dx = Math.round(v); }, { id: "ppDx" }), campoNumero("Desplazar el contenido en Y", o.dy, v => { o.dy = Math.round(v); }, { id: "ppDy" }),
      campoNumero("Ancla X (centro de los pies)", o.ax, v => { o.ax = Math.round(v); }, { id: "ppAnclaX" }), campoNumero("Ancla Y (línea del suelo)", o.ay, v => { o.ay = Math.round(v); }, { id: "ppAnclaY" }),
      (() => { const c = el("input", { type: "color", value: colorAHex(hexAColor(o.contorno)), id: "ppContorno" }); c.onchange = () => { o.contorno = c.value; }; return el("label", { className: "campo" }, el("span", null, tr("Color del contorno")), c); })(),
      campoCasilla("Contorno automático de 1 px al hornear", o.auto, v => { o.auto = v; }, { id: "ppAuto" }),
      campoLista("Arma", o.arma, ARMAS.map(a => [a, tr(NOMBRES_ARMA[a])]), v => { o.arma = v; }, { id: "ppArma" }));
    const extra: HTMLElement[] = [];
    if (pj.esqueleto.huesos.length) extra.push(boton("Dibujar el arte del arma", () => { cerrarDialogo(); cambiar(() => generarArma(pj, o.arma)); estado(tr("Arma dibujada en la pieza «arma».")); }, { id: "ppGenerarArma", title: tr("Sustituye el dibujo de la pieza «arma» por el del arma elegida") }));
    else extra.push(boton("Añadir esqueleto", () => { cerrarDialogo(); let r: ReturnType<typeof ajustarEsqueletoAHoja> = null; cambiar(() => { r = ajustarEsqueletoAHoja(pj); if (!r) anadirEsqueleto(pj); app.modo = "piezas"; }); estado(tr(r ? "Esqueleto ajustado a la silueta, con sus piezas propuestas: repásalas en Piezas." : "Esqueleto añadido: recorta las piezas desde un fotograma con «Selección → pieza».")); }, { id: "ppEsqueleto", title: tr("Mide la silueta del primer fotograma, de pie o tumbado, coloca los huesos estándar y reparte el dibujo en piezas") }));
    extra.push(boton("Ajustar el lienzo al contenido", () => { cerrarDialogo(); let r: ReturnType<typeof ajustarLienzoAlContenido> = null; cambiar(() => { r = ajustarLienzoAlContenido(pj); }); ajustarZoom(); pintarTodo(); const q = r as { w: number; h: number } | null; estado(q ? `${tr("Lienzo ajustado:")} ${q.w} × ${q.h} px` : tr("No hay nada dibujado.")); }, { id: "ppAjustarLienzo", title: tr("Agranda o encoge el lienzo para que quepa lo que dibujan todas las animaciones, sin mover el ancla respecto al dibujo") }));
    abrirDialogo("Propiedades del personaje", cuerpo, [...extra, boton("Aceptar", () => {
      cerrarDialogo();
      cambiar(() => {
        pj.nombre = o.nombre; pj.mira = o.mira === "izquierda" ? "izquierda" : "derecha"; pj.contornoAuto = o.auto; pj.arma = o.arma;
        const nuevo = colorAHex(hexAColor(o.contorno, hexAColor(pj.contorno)));
        if (nuevo !== pj.contorno) pj.contorno = nuevo;
        pj.ancla = { ...pj.ancla, x: limitar(o.ax, 0, pj.lienzo.w), y: limitar(o.ay, 0, pj.lienzo.h) };
        if (o.w !== pj.lienzo.w || o.h !== pj.lienzo.h || o.dx || o.dy) redimensionarPersonaje(pj, o.w, o.h, o.dx, o.dy);
      });
      ajustarZoom(); pintarTodo();
    }, { id: "ppAceptar", className: "principal" })]);
  };

  /** Lleva lo que se ve en la selección a la pieza del hueso actual (para recortar piezas de una hoja importada). */
  export const seleccionAPieza = (): void => {
    const pj = pjActual(); if (!pj) return;
    if (!pj.esqueleto.huesos.length) { estado(tr("Este personaje no tiene esqueleto. Añádelo en «Propiedades».")); return; }
    if (!copiarVisible()) return;
    ir({ modo: "piezas" });
    pegarPortapapeles();
    estado(`${tr("Pegado en la pieza del hueso")} «${app.hueso}». ${tr("Elige otro hueso antes de fijarlo si no es el correcto.")}`);
  };

  // ---- Ejemplos ----
  export const EJEMPLOS: { id: string; nombre: string; detalle: string }[] = [
    { id: "vela", nombre: "Vela, espadachina", detalle: "Katana · personaje, mapa y base de datos" },
    { id: "corcho", nombre: "Corcho, artillero", detalle: "Rifle · personaje, mapa y base de datos" }
  ];
  const ejemplosCargados: Record<string, string> = {};
  /** Los archivos de ejemplos/ llaman a esta función al cargarse. */
  export const registrarEjemplo = (id: string, texto: string): void => { ejemplosCargados[id] = texto; };
  export const abrirEjemplo = (id: string): Promise<boolean> => new Promise(resolver => {
    const abrir = (): void => {
      const t = ejemplosCargados[id], hecho = t ? abrirTexto(t, "") : false;
      if (hecho) { ajustarZoom(); pintarTodo(); estado(`${tr("Ejemplo abierto:")} ${tr(EJEMPLOS.find(e => e.id === id)?.nombre ?? id)}`); }
      resolver(hecho);
    };
    if (ejemplosCargados[id]) { abrir(); return; }
    const s = el("script", { src: `ejemplos/${id}.js` });
    s.onload = abrir; s.onerror = () => { alert(tr("No se pudo cargar el ejemplo.")); resolver(false); };
    document.head.append(s);
  });
  export const dialogoEjemplos = (): void => {
    const lista = el("div", { className: "ejemplos" });
    for (const e of EJEMPLOS) lista.append(el("button", { type: "button", "data-ejemplo": e.id, onclick: () => { if (!confirmarDescartar()) return; cerrarDialogo(); void abrirEjemplo(e.id); } }, el("strong", null, tr(e.nombre)), el("small", null, tr(e.detalle))));
    abrirDialogo("Ejemplos", el("div", null, lista, el("p", { className: "nota" }, tr("Personajes originales hechos con RETABLO. Puedes usarlos y modificarlos libremente."))), []);
  };

  // ---- Exportación ----
  const exp = { formato: "phaser" as FormatoExportacion, elegidos: null as Set<string> | null, variantes: false, celda: "auto", carpeta: "res://personajes/" };
  let ultimoExportado: ResultadoRpgMaker | null = null, ultimoJuego: ResultadoRpgMaker | null = null;
  export const prepararExportacion = (): ResultadoRpgMaker => {
    soltarFlotante();
    const pjs = app.proyecto.personajes.filter(p => !exp.elegidos || exp.elegidos.has(p.id));
    return exportarPersonajes({ formato: exp.formato, personajes: pjs, todasLasVariantes: exp.variantes, celdaBatalla: exp.celda === "auto" ? "auto" : 64, carpetaGodot: exp.carpeta, nombreProyecto: app.proyecto.nombre });
  };
  const guardarEnCarpeta = async (archivos: Archivo[]): Promise<void> => {
    const elegir = ventana().showDirectoryPicker; if (!elegir) return;
    const raiz = await elegir({ mode: "readwrite" });
    for (const a of archivos) {
      const partes = a.ruta.split("/"); let dir = raiz;
      for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
      const h = await dir.getFileHandle(partes[partes.length - 1], { create: true }), w = await h.createWritable();
      await w.write(a.bytes as BlobPart); await w.close();
    }
  };
  /** Importa un personaje por capas desde los archivos de una carpeta: el manifiesto JSON y las tiras PNG que nombra. */
  export const importarCarpetaPorCapas = async (archivos: File[]): Promise<void> => {
    const ruta = (f: File): string => ((f as unknown as { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(/\\/g, "/");
    let manifiesto: Obj | null = null, base = "";
    for (const f of archivos.filter(x => /\.json$/i.test(x.name))) { try { const v = JSON.parse(await f.text()) as unknown; if (esManifiestoPorCapas(v)) { manifiesto = v; base = ruta(f).replace(/[^/]*$/, ""); break; } } catch { /* No es JSON: se sigue buscando. */ } }
    if (!manifiesto) { alert(tr("En esa carpeta no hay un manifiesto de personaje por capas (un JSON con plantilla y orden de capas).")); return; }
    const imagenes = new Map<string, Mapa>();
    for (const f of archivos.filter(x => /\.(png|webp|gif)$/i.test(x.name))) { const r = ruta(f); if (!r.startsWith(base)) continue; try { imagenes.set(r.slice(base.length), await leerImagen(f)); } catch { /* Una imagen ilegible se avisa como ausente. */ } }
    const r = importarPorCapas(manifiesto, x => imagenes.get(x));
    if (!r.personajes.length) { alert(`${tr("No se pudo importar ningún personaje.")}\n${r.avisos.slice(0, 6).join("\n")}`); return; }
    $("bienvenida").classList.add("oculto");
    cambiar(() => { for (const pj of r.personajes) { pj.id = idLibre(pj.id, app.proyecto.personajes.map(x => x.id)); app.proyecto.personajes.push(pj); } app.pj = app.proyecto.personajes.indexOf(r.personajes[0]); app.modulo = "personajes"; app.modo = "animacion"; app.anim = 0; app.foto = 0; });
    estado(`${tr("Importado por capas:")} ${r.personajes.map(x => x.nombre).join(", ")}${r.avisos.length ? ` · ${r.avisos.length} ${tr("avisos")}` : ""}`);
  };
  const FORMATOS: [FormatoExportacion, string, string][] = [
    ["phaser", "Phaser 3", "Atlas PNG + JSON con frameTags, duración por fotograma, ancla y puntos de efecto. Sirve para load.atlas y load.aseprite."],
    ["rpgmaker", "RPG Maker MZ / MV", "Caminar 3 × 4 (img/characters), batallero lateral 9 × 6 (img/sv_actors) y hoja de caras 4 × 2 de 144 px (img/faces)."],
    ["godot", "Godot 4", "SpriteFrames (.tres) con una región por fotograma + el PNG del atlas, listo para AnimatedSprite2D."],
    ["capas", "Por capas", "Una tira PNG por capa y un manifiesto JSON con la plantilla de fotogramas, las etiquetas, el ancla y los colores clave."]
  ];
  const pintarExportar = (c: HTMLElement): void => {
    const pjs = app.proyecto.personajes;
    const tarjeta = el("section", { className: "tarjeta" }, el("h2", null, tr("Exportar personajes")));
    const formatos = el("div", { className: "formatos" });
    for (const [id, nombre, detalle] of FORMATOS) formatos.append(el("button", { type: "button", className: exp.formato === id ? "activo" : "", "data-formato": id, onclick: () => { exp.formato = id; ultimoExportado = null; pintarOtroModulo(); } }, el("strong", null, id === "capas" ? tr(nombre) : nombre), el("small", null, tr(detalle))));
    tarjeta.append(formatos);
    if (!pjs.length) tarjeta.append(el("p", { className: "nota" }, tr("El proyecto no tiene personajes todavía.")));
    else {
      const lista = el("div", { className: "elegir" });
      for (const pj of pjs) lista.append(campoCasilla(pj.nombre, !exp.elegidos || exp.elegidos.has(pj.id), v => { const s = exp.elegidos ?? new Set(pjs.map(p => p.id)); if (v) s.add(pj.id); else s.delete(pj.id); exp.elegidos = s; ultimoExportado = null; pintarOtroModulo(); }, { "data-exportar": pj.id }));
      lista.querySelectorAll("label").forEach((l, i) => l.append(el("small", null, ` ${pjs[i].animaciones.length} ${tr("animaciones")}`)));
      tarjeta.append(el("h3", null, tr("Personajes")), lista);
      const opciones = el("div", { className: "campos ancho" }, campoCasilla("Exportar todas las variantes de cada personaje", exp.variantes, v => { exp.variantes = v; ultimoExportado = null; }, { id: "expVariantes" }));
      if (exp.formato === "rpgmaker") opciones.append(campoLista("Celda del batallero lateral", exp.celda, [["64", tr("64 × 64 px (estándar)")], ["auto", tr("Automática: la menor en la que cabe todo")]], v => { exp.celda = v; ultimoExportado = null; }, { id: "expCelda" }));
      if (exp.formato === "godot") opciones.append(campoTexto("Carpeta del proyecto de Godot", exp.carpeta, v => { exp.carpeta = v.startsWith("res://") ? v : "res://" + v.replace(/^\/+/, ""); pintarOtroModulo(); }, { id: "expCarpeta" }));
      tarjeta.append(el("h3", null, tr("Opciones")), opciones);
      const nombreZip = (): string => `${aId(app.proyecto.nombre, "retablo")}_${exp.formato}.zip`;
      const acciones = el("div", { className: "fila" },
        boton("Descargar ZIP", () => { const r = prepararExportacion(); ultimoExportado = r; if (r.archivos.length) descargar(nombreZip(), crearZip(r.archivos), "application/zip"); pintarOtroModulo(); estado(`${tr("Exportado:")} ${r.archivos.length} ${tr("archivos")}`); }, { id: "expZip", className: "principal" }));
      if (ventana().showDirectoryPicker) acciones.append(boton("Guardar en una carpeta…", () => { const r = prepararExportacion(); ultimoExportado = r; void guardarEnCarpeta(r.archivos).then(() => { estado(`${tr("Exportado:")} ${r.archivos.length} ${tr("archivos")}`); pintarOtroModulo(); }).catch(e => { if ((e as Error).name !== "AbortError") alert(tr("No se pudo escribir en la carpeta.")); }); }, { id: "expCarpetaBtn" }));
      tarjeta.append(acciones);
      if (ultimoExportado) {
        const r = ultimoExportado, res = el("div", { className: "resumen", id: "expResultado" }, el("h3", null, `${tr("Archivos generados")} (${r.archivos.length})`));
        const ul = el("ul"); for (const a of r.archivos) ul.append(el("li", null, el("code", null, a.ruta), ` · ${(a.bytes.length / 1024).toFixed(1)} kB`)); res.append(ul);
        for (const aviso of r.avisos) res.append(el("p", { className: "aviso" }, traducirAviso(aviso)));
        tarjeta.append(res);
      }
    }
    const juego = el("section", { className: "tarjeta", id: "tarjetaJuego" }, el("h2", null, tr("Proyecto completo para Phaser 3")),
      el("p", null, tr("Personajes (atlas con todas sus variantes), mapas en JSON de Tiled con su PNG de teselas y la base de datos en datos.json.")),
      el("p", { className: "nota" }, `${app.proyecto.personajes.length} ${tr("personajes")} · ${mapasDe(app.proyecto).length} ${tr("mapas")} · ${LISTAS_DATOS.reduce((n, l) => n + fichasDe(app.proyecto, l).length, 0)} ${tr("fichas")}`),
      el("div", { className: "fila" }, boton("Descargar ZIP del proyecto", () => { soltarFlotante(); const r = exportarJuegoPhaser(app.proyecto); ultimoJuego = r; descargar(`${aId(app.proyecto.nombre, "retablo")}_phaser_juego.zip`, crearZip(r.archivos), "application/zip"); pintarOtroModulo(); estado(`${tr("Exportado:")} ${r.archivos.length} ${tr("archivos")}`); }, { id: "expJuego", className: "principal" })));
    if (ultimoJuego) { const ul = el("ul"); for (const a of ultimoJuego.archivos) ul.append(el("li", null, el("code", null, a.ruta), ` · ${(a.bytes.length / 1024).toFixed(1)} kB`)); juego.append(el("div", { className: "resumen", id: "expJuegoResultado" }, el("h3", null, `${tr("Archivos generados")} (${ultimoJuego.archivos.length})`), ul)); }
    // Juego HTML5 autónomo.
    const p = app.proyecto, html5 = el("section", { className: "tarjeta", id: "tarjetaHtml5" }, el("h2", null, tr("Juego HTML5 autónomo")),
      el("p", null, tr("El juego completo en una carpeta: index.html, juego.js y datos.js. Se abre con doble clic, sin servidor ni instalación, y se puede subir tal cual a una web.")),
      el("div", { className: "campos ancho" }, campoTexto("Título del juego", cad(p.sistema.titulo) || p.nombre, v => cambiar(() => { if (v && v !== p.nombre) p.sistema.titulo = v; else delete p.sistema.titulo; }), { id: "html5Titulo" })));
    const hacerHtml5 = async (): Promise<{ archivos: Archivo[]; avisos: string[] }> => { soltarFlotante(); const r = exportarJuegoHtml5(app.proyecto, await cargarMotor(), { idioma }); ultimoHtml5 = r; return r; };
    const hecho = (r: { archivos: Archivo[] }): void => { pintarOtroModulo(); estado(`${tr("Exportado:")} ${r.archivos.length} ${tr("archivos")}`); }, fallo = (e: unknown): void => { if ((e as Error).name !== "AbortError") alert(tr((e as Error).message || "No se pudo escribir en la carpeta.")); };
    const accionesHtml5 = el("div", { className: "fila" }, boton("Descargar ZIP del juego", () => { void hacerHtml5().then(r => { descargar(`${aId(app.proyecto.nombre, "retablo")}_html5.zip`, crearZip(r.archivos), "application/zip"); hecho(r); }).catch(fallo); }, { id: "expHtml5", className: "principal" }));
    if (ventana().showDirectoryPicker) accionesHtml5.append(boton("Guardar en una carpeta…", () => { void hacerHtml5().then(r => guardarEnCarpeta(r.archivos).then(() => hecho(r))).catch(fallo); }, { id: "expHtml5Carpeta" }));
    html5.append(accionesHtml5);
    if (ultimoHtml5) { const ul = el("ul"); for (const a of ultimoHtml5.archivos) ul.append(el("li", null, el("code", null, a.ruta), ` · ${(a.bytes.length / 1024).toFixed(1)} kB`)); const res = el("div", { className: "resumen", id: "expHtml5Resultado" }, el("h3", null, `${tr("Archivos generados")} (${ultimoHtml5.archivos.length})`), ul); for (const a of ultimoHtml5.avisos) res.append(el("p", { className: "aviso" }, tr(a))); html5.append(res); }
    // Proyecto completo para RPG Maker y para Godot.
    const lote = (id: string, tituloTexto: string, descripcion: string, hacer: () => { archivos: Archivo[]; avisos: string[] }, zip: string, extra: HTMLElement | null): HTMLElement => {
      const t = el("section", { className: "tarjeta", id: `tarjeta_${id}` }, el("h2", null, tr(tituloTexto)), el("p", null, tr(descripcion))); if (extra) t.append(extra);
      const preparar = (): { archivos: Archivo[]; avisos: string[] } => { soltarFlotante(); const r = hacer(); ultimosLotes[id] = r; return r; };
      const fila = el("div", { className: "fila" }, boton("Descargar ZIP", () => { try { const r = preparar(); descargar(`${aId(app.proyecto.nombre, "retablo")}_${zip}.zip`, crearZip(r.archivos), "application/zip"); hecho(r); } catch (e) { fallo(e); } }, { id: `exp_${id}`, className: "principal" }));
      if (ventana().showDirectoryPicker) fila.append(boton("Guardar en una carpeta…", () => { try { const r = preparar(); void guardarEnCarpeta(r.archivos).then(() => hecho(r)).catch(fallo); } catch (e) { fallo(e); } }, { id: `exp_${id}_carpeta` }));
      t.append(fila); const r = ultimosLotes[id];
      if (r) { const ul = el("ul"); for (const a of r.archivos.slice(0, 80)) ul.append(el("li", null, el("code", null, a.ruta), ` · ${(a.bytes.length / 1024).toFixed(1)} kB`)); const res = el("div", { className: "resumen", id: `exp_${id}_resultado` }, el("h3", null, `${tr("Archivos generados")} (${r.archivos.length})`), ul); for (const a of r.avisos) res.append(el("p", { className: "aviso" }, tr(a))); t.append(res); }
      return t;
    };
    c.append(tarjeta, juego, html5,
      lote("rm", "Proyecto completo para RPG Maker MZ/MV", "Mapas (MapXXX.json con sus hojas de teselas a 48 px; el suelo quieto en A2, el suelo animado y la cascada en A1, y la pared en A3), base de datos con iconos, sistema, eventos comunes y eventos traducidos a los comandos de RPG Maker. Se copia encima de un proyecto nuevo.", () => exportarJuegoRpgMaker(app.proyecto), "rpgmaker_juego", null),
      lote("godot", "Proyecto completo para Godot 4", "Un TileSet y una escena con TileMapLayer y colisión fundida por mapa, los SpriteFrames de los personajes, la fuente de píxel en fuente/fuente.png (colores e iconos), los datos en JSON, un script que los carga y un intérprete mínimo de eventos. Al abrir el mapa, cada evento muestra el gráfico de su página activa. Para Godot 4.3 o posterior.", () => exportarJuegoGodot(app.proyecto, carpetaGodot), "godot_juego",
        el("div", { className: "campos ancho" }, campoTexto("Carpeta del proyecto de Godot", carpetaGodot, v => { carpetaGodot = (v.startsWith("res://") ? v : "res://" + v.replace(/^\/+/, "")) || "res://retablo"; pintarOtroModulo(); }, { id: "godotCarpeta" }))));
  };
  /** Los avisos llevan nombres del proyecto delante; se traduce solo la frase (los moldes de 00_i18n). */
  const traducirAviso = (aviso: string): string => tr(aviso);
  const ultimosLotes: Record<string, { archivos: Archivo[]; avisos: string[] }> = {};
  let carpetaGodot = "res://retablo";
  let ultimoHtml5: { archivos: Archivo[]; avisos: string[] } | null = null;
  /** El motor del juego llega en un archivo aparte, que solo se carga al exportar. */
  export const cargarMotor = (): Promise<string> => new Promise((ok, mal) => {
    if (typeof MOTOR_AUTONOMO === "string") { ok(MOTOR_AUTONOMO); return; }
    const s = document.createElement("script"); s.src = "js/motor_autonomo.js";
    s.onload = () => { if (typeof MOTOR_AUTONOMO === "string") ok(MOTOR_AUTONOMO); else mal(new Error("No se pudo cargar el motor del juego.")); };
    s.onerror = () => mal(new Error("No se pudo cargar el motor del juego.")); document.head.append(s);
  });
  const FUTUROS: Record<string, { titulo: string; fase: number; puntos: string[] }> = {
  };
  export const pintarOtroModulo = (): void => {
    if (app.modulo === "mapas") { pintarMapas(); return; }
    if (app.modulo === "datos") { pintarDatos(); return; }
    if (app.modulo === "eventos") { pintarEventos(); return; }
    if (app.modulo === "prueba") { pintarPrueba(); return; }
    if (app.modulo === "combate") { pintarModuloCombate(); return; }
    const c = vaciar($("otroModulo")); c.className = "otro-modulo";
    if (app.modulo === "exportar") { pintarExportar(c); return; }
    const f = FUTUROS[app.modulo]; if (!f) return;
    const ul = el("ul"); for (const p of f.puntos) ul.append(el("li", null, tr(p)));
    c.append(el("section", { className: "tarjeta apagada futuro" }, el("h2", null, tr(f.titulo)), el("span", { className: "proximamente" }, `${tr("Próximamente")} · ${tr("fase")} ${f.fase}`),
      el("p", null, tr("Este módulo todavía no está hecho. Esto es lo que traerá:")), ul,
      el("p", { className: "nota" }, tr("El formato del proyecto ya reserva su sitio: lo que guardes hoy seguirá abriéndose cuando llegue."))));
  };
}
