// Paneles del Taller de personajes: listas, capas, paleta, variantes, propiedades, línea de tiempo y vista previa.
namespace Retablo {
  // ---- Pequeños constructores de interfaz ----
  /** Deja la frase española en el elemento para que un cambio de idioma posterior no se quede con la traducción anterior. */
  const marcar = (nodo: HTMLElement, fuente: string): void => { const f = fuenteDe(fuente); if (f) nodo.dataset.i18n = f; };
  const marcarTitulo = (nodo: HTMLElement, props: Obj): void => {
    const f = fuenteDe(typeof props.title === "string" ? props.title : ""); if (!f) return;
    nodo.dataset.i18nTitle = f; nodo.title = tr(f);
  };
  const rotulo = (fuente: string): HTMLElement => { const s = el("span", null, tr(fuente)); marcar(s, fuente); return s; };
  export const boton = (texto: string, alPulsar: () => void, props: Obj = {}): HTMLButtonElement => {
    const b = el("button", { type: "button", textContent: tr(texto), onclick: alPulsar, ...props });
    marcar(b, texto); marcarTitulo(b, props); return b;
  };
  export const titulo = (texto: string, ...acciones: (Node | null)[]): HTMLElement => el("div", { className: "panel-titulo" }, rotulo(texto), el("div", { className: "panel-acciones" }, ...acciones));
  export const campoNumero = (etiqueta: string, valor: number, alCambiar: (v: number) => void, props: Obj = {}): HTMLLabelElement => {
    const input = el("input", { type: "number", value: String(valor), ...props });
    input.onchange = () => { const v = Number(input.value); if (Number.isFinite(v)) alCambiar(v); else input.value = String(valor); };
    marcarTitulo(input, props);
    return el("label", { className: "campo" }, rotulo(etiqueta), input);
  };
  export const campoTexto = (etiqueta: string, valor: string, alCambiar: (v: string) => void, props: Obj = {}): HTMLLabelElement => {
    const input = el("input", { type: "text", value: valor, ...props });
    input.onchange = () => alCambiar(input.value.trim());
    marcarTitulo(input, props);
    return el("label", { className: "campo" }, rotulo(etiqueta), input);
  };
  export const campoLista = (etiqueta: string, valor: string, opciones: [string, string][], alCambiar: (v: string) => void, props: Obj = {}): HTMLLabelElement => {
    const select = el("select", props);
    // La opción guarda su frase española. Un nombre del proyecto (que no está en el diccionario) se queda como está.
    for (const [v, t] of opciones) { const o = el("option", { value: v, textContent: t, selected: v === valor }); marcar(o, t); select.append(o); }
    select.value = valor; select.onchange = () => alCambiar(select.value);
    marcarTitulo(select, props);
    return el("label", { className: "campo" }, rotulo(etiqueta), select);
  };
  export const campoCasilla = (etiqueta: string, valor: boolean, alCambiar: (v: boolean) => void, props: Obj = {}): HTMLLabelElement => {
    const input = el("input", { type: "checkbox", checked: valor, ...props });
    input.onchange = () => alCambiar(input.checked);
    marcarTitulo(input, props);
    return el("label", { className: "casilla" }, input, rotulo(etiqueta));
  };
  const nota = (texto: string): HTMLElement => { const p = el("p", { className: "nota" }, tr(texto)); marcar(p, texto); return p; };

  /** Cambia lo que se está editando (personaje, modo, animación, fotograma, hueso o capa). */
  export const ir = (d: Partial<Pick<Estado, "pj" | "anim" | "foto" | "modo" | "hueso" | "capa" | "modulo">>): void => {
    soltarFlotante();
    const antes = tamanoVista();
    if ((d.modo !== undefined && d.modo !== app.modo) || (d.pj !== undefined && d.pj !== app.pj)) app.seleccion = null;
    if (d.pj !== undefined && d.pj !== app.pj) { app.anim = 0; app.foto = 0; }
    if (d.anim !== undefined && d.anim !== app.anim) app.foto = 0;
    Object.assign(app, d);
    sanear();
    const ahora = tamanoVista();
    const otroTamano = antes.w !== ahora.w || antes.h !== ahora.h;
    if (otroTamano) { app.seleccion = null; ajustarZoom(); }
    pintarTodo();
    // Al pasar de Retrato a Animación aparece la línea de tiempo y la zona del lienzo encoge: el zoom se ajusta otra vez.
    if (otroTamano) { const z = app.zoom; ajustarZoom(); if (app.zoom !== z) pintarTodo(); }
  };

  // ---- Cabecera y módulos ----
  export const MODULOS: { id: Modulo; nombre: string; fase: number }[] = [
    { id: "personajes", nombre: "Personajes", fase: 1 }, { id: "mapas", nombre: "Mapas", fase: 1 }, { id: "datos", nombre: "Base de datos", fase: 1 },
    { id: "eventos", nombre: "Eventos", fase: 1 }, { id: "combate", nombre: "Combate", fase: 1 }, { id: "prueba", nombre: "Prueba de juego", fase: 1 }, { id: "exportar", nombre: "Exportar", fase: 1 }
  ];
  export const pintarCabecera = (): void => {
    $("nombreProyecto").textContent = `${app.proyecto.nombre}${app.sucio ? " •" : ""}`;
    document.title = `${app.sucio ? "• " : ""}${app.proyecto.nombre} — RETABLO`;
    const nav = vaciar($("modulos"));
    for (const m of MODULOS) nav.append(el("button", { type: "button", className: `modulo${app.modulo === m.id ? " activo" : ""}`, "data-modulo": m.id, onclick: () => ir({ modulo: m.id }) }, tr(m.nombre), m.fase > 1 ? el("small", null, tr("próximamente")) : null));
    $("taller").classList.toggle("oculto", app.modulo !== "personajes");
    $("otroModulo").classList.toggle("oculto", app.modulo === "personajes");
  };

  // ---- Barra de herramientas ----
  export const pintarHerramientas = (): void => {
    const nav = vaciar($("herramientas"));
    for (const h of HERRAMIENTAS) nav.append(el("button", { type: "button", className: app.herramienta === h.id ? "activo" : "", "data-herramienta": h.id, title: `${tr(h.nombre)} (${h.tecla})`, onclick: () => elegirHerramienta(h.id) }, tr(h.nombre), " ", el("kbd", null, h.tecla)));
    nav.append(el("span", { className: "separador" }));
    if (app.herramienta === "varita") nav.append(campoNumero("Tolerancia", app.tolerancia, v => { app.tolerancia = limitar(Math.round(v), 0, 255); }, { min: 0, max: 255, id: "tolerancia", className: "corto", title: tr("0 = solo el mismo color; más alto = también los parecidos") }), campoCasilla("Contigua", app.contigua, v => { app.contigua = v; }, { id: "contigua", title: tr("Solo los píxeles que tocan la zona; si no, todos los del mismo color") }));
    else if (app.herramienta === "transformar") {
      const f = app.flotante, sx = Math.round(num(f?.sx, 1) * 100), sy = Math.round(num(f?.sy, 1) * 100), g = Math.round(num(f?.giro));
      nav.append(campoNumero("Escala X %", sx, v => transformarFlotante(limitar(v, -800, 800) / 100 || 0.01, num(app.flotante?.sy, 1), num(app.flotante?.giro)), { id: "escalaX", className: "corto", step: 5 }),
        campoNumero("Escala Y %", sy, v => transformarFlotante(num(app.flotante?.sx, 1), limitar(v, -800, 800) / 100 || 0.01, num(app.flotante?.giro)), { id: "escalaY", className: "corto", step: 5 }),
        campoNumero("Giro °", g, v => transformarFlotante(num(app.flotante?.sx, 1), num(app.flotante?.sy, 1), Math.round(v)), { id: "giroTransformar", className: "corto", step: 15 }),
        boton("Aplicar", () => { soltarFlotante(); app.seleccion = null; invalidar(); pintarTodo(); }, { id: "aplicarTransformar", title: tr("Fija el trozo transformado en la capa (Intro)") }));
    } else nav.append(campoNumero("Grosor", app.pincel, v => { app.pincel = limitar(Math.round(v), 1, 8); pintarHerramientas(); }, { min: 1, max: 8, id: "grosor", className: "corto" }));
    if (app.seleccion || app.mascara) nav.append(boton("Invertir", invertirSeleccion, { id: "invertirSeleccion", title: tr("Invierte la selección") }));
    nav.append(boton("Espejo ↔", () => espejar("h"), { id: "espejoH", title: tr("Voltear en horizontal la selección o la capa") }), boton("Espejo ↕", () => espejar("v"), { id: "espejoV", title: tr("Voltear en vertical la selección o la capa") }));
    nav.append(campoCasilla("Simetría", app.simetria, v => { app.simetria = v; pintarLienzo(); }, { id: "simetria" }));
    nav.append(el("span", { className: "separador" }));
    nav.append(el("span", { className: "grupo" }, boton("−", () => cambiarZoom(-1), { title: tr("Alejar"), id: "zoomMenos" }), el("span", { className: "zoom", id: "zoomValor" }, `${app.zoom}×`), boton("+", () => cambiarZoom(1), { title: tr("Acercar"), id: "zoomMas" })));
    nav.append(campoCasilla("Rejilla", app.rejilla, v => { app.rejilla = v; pintarLienzo(); }, { id: "rejilla" }));
    nav.append(campoCasilla("Huesos", app.verHuesos, v => { app.verHuesos = v; pintarLienzo(); }, { id: "verHuesos" }));
    if (app.modo === "animacion" && pjActual()?.esqueleto.huesos.length) nav.append(boton("Selección → pieza", seleccionAPieza, { id: "seleccionAPieza", title: tr("Copia lo que se ve en la selección y lo pega en la pieza del hueso elegido") }));
    if (app.modo === "piezas") nav.append(campoCasilla("Aislar pieza", app.aislar, v => { app.aislar = v; pintarLienzo(); }, { id: "aislar" }));
  };

  // ---- Panel izquierdo ----
  const reposoDe = (pj: Personaje): Mapa => {
    const a = animacionDeRol(pj, "reposo") ?? pj.animaciones[0];
    return a ? compuesto(pj, a, 0) : pj.esqueleto.huesos.length ? hornearPose(pj, {}) : crearMapa(pj.lienzo.w, pj.lienzo.h);
  };
  const pintarPersonajes = (): void => {
    const c = vaciar($("panelPersonajes"));
    c.append(titulo("PERSONAJES", boton("＋ Nuevo", dialogoNuevoPersonaje, { id: "nuevoPersonaje" }), boton("Importar hoja", () => dialogoImportar(), { id: "importarHoja" }), boton("Por capas", () => { const i = el("input", { type: "file", multiple: true, id: "archivosPorCapas" }); i.setAttribute("webkitdirectory", ""); i.onchange = () => { void importarCarpetaPorCapas([...(i.files ?? [])]); }; i.click(); }, { id: "importarCapas", title: tr("Importar un personaje por capas: una carpeta con su manifiesto JSON y una tira PNG por capa") })));
    const lista = el("div", { className: "lista-personajes" });
    app.proyecto.personajes.forEach((pj, i) => {
      const m = reposoDe(pj);
      lista.append(el("button", { type: "button", className: `personaje${i === app.pj ? " activo" : ""}`, "data-personaje": pj.id, onclick: () => ir({ pj: i }) }, miniatura(m, 44, 44, calcularCaja(m)), el("span", null, pj.nombre)));
    });
    if (!app.proyecto.personajes.length) lista.append(nota("Aún no hay personajes. Crea uno nuevo o importa una hoja."));
    c.append(lista);
    const pj = pjActual();
    if (pj) c.append(el("div", { className: "fila" }, boton("Propiedades", dialogoPropiedades, { id: "propiedadesPersonaje" }), boton("Duplicar", () => cambiar(() => {
      const copia = clonar(pj); copia.id = idLibre(pj.id, app.proyecto.personajes.map(p => p.id)); copia.nombre = `${pj.nombre} 2`;
      app.proyecto.personajes.splice(app.pj + 1, 0, copia); app.pj++;
    }), { id: "duplicarPersonaje" }), boton("Borrar", () => { const usos = usosDePersonaje(app.proyecto, pj.id); if (confirm(`${tr("¿Borrar el personaje?")} ${pj.nombre}${usos.length ? `\n${tr("Se usa en:")} ${usos.join("; ")}` : ""}`)) cambiar(() => { app.proyecto.personajes.splice(app.pj, 1); }); }, { id: "borrarPersonaje" })));
  };
  const MODOS: [Modo, string][] = [["piezas", "Piezas"], ["animacion", "Animación"], ["retrato", "Retrato"], ["icono", "Icono"]];
  const pintarModo = (): void => {
    const c = vaciar($("panelModo")), pj = pjActual(); if (!pj) return;
    const fila = el("div", { className: "segmentos" });
    for (const [id, nombre] of MODOS) fila.append(el("button", { type: "button", className: app.modo === id ? "activo" : "", "data-modo": id, disabled: id === "piezas" && !pj.esqueleto.huesos.length, title: id === "piezas" && !pj.esqueleto.huesos.length ? tr("Este personaje no tiene esqueleto. Añádelo en «Propiedades».") : "", onclick: () => ir({ modo: id }) }, tr(nombre)));
    c.append(fila);
  };
  const pintarLista = (): void => {
    const c = vaciar($("panelLista")), pj = pjActual(); if (!pj) return;
    if (app.modo === "animacion" || app.modo === "piezas") {
      c.append(titulo("ANIMACIONES", boton("＋ Plantilla", dialogoPlantilla, { id: "nuevaPlantilla", disabled: !pj.esqueleto.huesos.length }), boton("＋ Libre", () => {
        const nombre = prompt(tr("Nombre de la animación"), tr("nueva")); if (!nombre) return;
        cambiar(() => { pj.animaciones.push(crearAnimacionLibre(idLibre(aId(nombre, "animacion"), pj.animaciones.map(a => a.id)), nombre)); app.anim = pj.animaciones.length - 1; app.foto = 0; app.modo = "animacion"; });
      }, { id: "nuevaLibre" }), boton("↑↓ Vistas", () => { cambiar(() => { generarVistasVerticales(pj); app.anim = pj.animaciones.findIndex(a => a.id === "andar_abajo"); app.foto = 0; app.modo = "animacion"; }); estado(tr("Vistas de frente y de espaldas generadas: «andar_abajo» y «andar_arriba».")); }, { id: "generarVistas", title: tr("Genera las animaciones de andar de frente y de espaldas con las medidas y los colores del personaje. El juego y RPG Maker las usan al mirar abajo y arriba") })));
      const lista = el("div", { className: "lista" });
      pj.animaciones.forEach((a, i) => lista.append(el("button", { type: "button", className: `elemento${i === app.anim ? " activo" : ""}`, "data-animacion": a.id, onclick: () => ir({ anim: i, modo: app.modo === "piezas" ? "piezas" : "animacion" }), ondblclick: () => ir({ anim: i, modo: "animacion" }) },
        el("span", null, tr(a.nombre)), el("small", null, `${a.origen === "esqueleto" ? "◆" : "✎"} ${a.fotogramas.length}`))));
      if (!pj.animaciones.length) lista.append(nota("Sin animaciones. Aplica una plantilla o crea una libre."));
      c.append(lista);
    }
    if (app.modo === "piezas" || enRetoque()) {
      c.append(titulo("HUESOS", app.modo === "piezas" ? boton("＋ Hueso", () => {
        const nombre = prompt(tr("Nombre del hueso"), tr("nuevo")); if (!nombre) return;
        cambiar(() => {
          const id = idLibre(aId(nombre, "hueso"), pj.esqueleto.huesos.map(h => h.id)), padre = huesoDe(pj.esqueleto, app.hueso);
          pj.esqueleto.huesos.push({ id, padre: padre ? padre.id : null, x: padre ? 4 : pj.ancla.x, y: padre ? 0 : pj.ancla.y - 8, z: (padre?.z ?? 0) + 1, grupo: id }); app.hueso = id;
        });
      }, { id: "nuevoHueso" }) : null));
      const lista = el("div", { className: "lista huesos" });
      const nivel = (h: Hueso): number => { let n = 0, p = h.padre; while (p && n < 20) { n++; p = huesoDe(pj.esqueleto, p)?.padre ?? null; } return n; };
      for (const h of ordenJerarquico(pj.esqueleto)) {
        const tiene = Object.keys(pj.piezas[h.id]?.capas ?? {}).length > 0;
        lista.append(el("button", { type: "button", className: `elemento${h.id === app.hueso ? " activo" : ""}`, "data-hueso": h.id, style: `padding-left:${6 + nivel(h) * 10}px`, onclick: () => ir({ hueso: h.id }) }, el("span", null, h.id), el("small", null, tiene ? "■" : "")));
      }
      c.append(lista);
    }
  };
  export const pintarIzquierda = (): void => { pintarPersonajes(); pintarModo(); pintarLista(); };

  // ---- Capas ----
  const pintarCapas = (): void => {
    const c = vaciar($("panelCapas")), pj = pjActual(); if (!pj) return;
    const variante = varianteDe(pj), i = pj.capas.findIndex(k => k.id === app.capa);
    const mover = (d: number): void => { const j = i + d; if (i < 0 || j < 0 || j >= pj.capas.length) return; cambiar(() => { const [k] = pj.capas.splice(i, 1); pj.capas.splice(j, 0, k); }); };
    c.append(titulo("CAPAS",
      boton("＋", () => { const nombre = prompt(tr("Nombre de la capa"), tr("nueva")); if (!nombre) return; cambiar(() => { const id = idLibre(aId(nombre, "capa"), pj.capas.map(k => k.id)); pj.capas.splice(i + 1, 0, { id, nombre }); app.capa = id; }); }, { id: "nuevaCapa", title: tr("Añadir capa") }),
      boton("↑", () => mover(1), { title: tr("Subir capa"), id: "subirCapa" }), boton("↓", () => mover(-1), { title: tr("Bajar capa"), id: "bajarCapa" }),
      boton("✎", () => { const capa = pj.capas[i]; if (!capa) return; const nombre = prompt(tr("Nombre de la capa"), capa.nombre); if (nombre) cambiar(() => { capa.nombre = nombre; }); }, { title: tr("Renombrar capa"), id: "renombrarCapa" }),
      boton("✕", () => {
        const capa = pj.capas[i]; if (!capa) return;
        if (pj.capas.length < 2) { estado(tr("Debe quedar al menos una capa.")); return; }
        if (!confirm(`${tr("¿Borrar la capa y todo lo dibujado en ella?")} ${capa.nombre}`)) return;
        cambiar(() => {
          pj.capas.splice(i, 1);
          for (const pz of Object.values(pj.piezas)) delete pz.capas[capa.id];
          for (const a of pj.animaciones) for (const f of a.fotogramas) if (f.capas) delete f.capas[capa.id];
          delete pj.retrato.capas[capa.id]; delete pj.icono.capas[capa.id];
          for (const v of pj.variantes) v.capasOcultas = v.capasOcultas.filter(x => x !== capa.id);
        });
      }, { title: tr("Borrar capa"), id: "borrarCapa" })));
    if (enRetoque()) c.append(nota(animActual()?.origen === "libre" ? "Animación importada: se pinta en el retoque, encima de lo importado; se conserva al volver a importar la hoja." : "Animación de esqueleto: se pinta en el retoque, encima de lo horneado. El ojo oculta capas del personaje."));
    const lista = el("div", { className: "lista capas" });
    for (const capa of pj.capas.slice().reverse()) {
      const oculta = variante.capasOcultas.includes(capa.id);
      lista.append(el("div", { className: `capa${capa.id === app.capa ? " activo" : ""}`, "data-capa": capa.id },
        el("button", { type: "button", className: `ojo${oculta ? " apagado" : ""}`, title: tr("Mostrar u ocultar en esta variante"), "data-ojo": capa.id, onclick: () => cambiar(() => { variante.capasOcultas = oculta ? variante.capasOcultas.filter(x => x !== capa.id) : [...variante.capasOcultas, capa.id]; }) }, oculta ? "○" : "●"),
        el("button", { type: "button", className: "nombre", onclick: () => ir({ capa: capa.id }) }, tr(capa.nombre))));
    }
    c.append(lista);
    const actual = pj.capas[i];
    if (actual) c.append(campoNumero("Opacidad %", Math.round(num(actual.opacidad, 1) * 100), v => cambiar(() => { const o = limitar(v, 0, 100) / 100; if (o >= 1) delete actual.opacidad; else actual.opacidad = o; }), { min: 0, max: 100, step: 5, className: "corto", id: "opacidadCapa" }));
  };

  // ---- Paleta, rampas y variantes ----
  let editarRampas = false;
  export const pintarPaleta = (): void => {
    const c = vaciar($("panelPaleta")), pj = pjActual(); if (!pj) return;
    c.append(titulo("PALETA", boton("＋", () => cambiar(() => { const h = colorAHex(app.color); if (!pj.paleta.colores.includes(h)) pj.paleta.colores.push(h); }), { title: tr("Añadir el color actual a la paleta"), id: "anadirColor" }),
      boton("−", () => cambiar(() => { const h = colorAHex(app.color); pj.paleta.colores = pj.paleta.colores.filter(x => x !== h); }), { title: tr("Quitar el color actual de la paleta"), id: "quitarColor" })));
    const selector = el("input", { type: "color", value: colorAHex(app.color), id: "colorActual", title: tr("Color actual") });
    selector.oninput = () => { app.color = ((hexAColor(selector.value) & 0xffffff) | (app.color & 0xff000000)) >>> 0; if (!(app.color >>> 24)) app.color = (app.color | 0xff000000) >>> 0; hex.value = colorAHex(app.color, true); };
    const hex = el("input", { type: "text", value: colorAHex(app.color, true), id: "colorHex", className: "hex", maxLength: 9 });
    hex.onchange = () => { const v = hexAColor(hex.value, 0); if (v) { app.color = v; } pintarPaleta(); };
    const segundo = el("button", { type: "button", className: "muestra", id: "colorSecundario", title: tr("Color secundario (X para intercambiar)"), style: `background:${colorAHex(app.color2)}`, onclick: () => { const t = app.color; app.color = app.color2; app.color2 = t; pintarPaleta(); } });
    c.append(el("div", { className: "fila color-actual" }, selector, hex, segundo));
    const rejilla = el("div", { className: "muestras", id: "muestras" });
    for (const h of pj.paleta.colores) rejilla.append(el("button", { type: "button", className: `muestra${colorAHex(app.color) === h.toLowerCase() ? " activo" : ""}`, style: `background:${h}`, title: h, "data-color": h, onclick: () => { app.color = hexAColor(h, app.color); pintarPaleta(); } }));
    c.append(rejilla);
    c.append(titulo("RAMPAS Y COLORES CLAVE", campoCasilla("Editar", editarRampas, v => { editarRampas = v; pintarPaleta(); }, { id: "editarRampas" }),
      boton("＋", () => {
        const nombre = prompt(tr("Nombre de la rampa"), tr("nueva")); if (!nombre) return;
        cambiar(() => { const base = (app.color | 0xff000000) >>> 0; pj.paleta.rampas.push({ id: idLibre(aId(nombre, "rampa"), pj.paleta.rampas.map(r => r.id)), nombre, colores: [colorAHex(mezclar(base, rgba(255, 255, 255), 0.35)), colorAHex(base), colorAHex(mezclar(base, rgba(20, 16, 40), 0.4))] }); });
      }, { title: tr("Nueva rampa a partir del color actual"), id: "nuevaRampa" })));
    const variante = varianteDe(pj), esBase = variante.id === pj.variantes[0].id;
    const rampas = el("div", { className: "rampas" });
    for (const r of pj.paleta.rampas) {
      const colores = r.colores.map((base, i) => variante.rampas[r.id]?.[i] ?? base);
      const fila = el("div", { className: "rampa", "data-rampa": r.id }, el("span", { className: "nombre", title: r.id }, tr(r.nombre)));
      colores.forEach((h, i) => {
        if (editarRampas) { const inp = el("input", { type: "color", value: colorAHex(hexAColor(h)), "data-tono": String(i), title: tr("Cambiar este color clave") }); inp.onchange = () => cambiar(() => cambiarColorRampa(pj, r, i, inp.value)); fila.append(inp); }
        else fila.append(el("button", { type: "button", className: "muestra", style: `background:${h}`, title: h, "data-tono": String(i), onclick: () => { app.color = hexAColor(h, app.color); pintarPaleta(); } }));
      });
      if (editarRampas && esBase) fila.append(boton("✕", () => { if (confirm(`${tr("¿Borrar la rampa?")} ${r.nombre}`)) cambiar(() => { pj.paleta.rampas = pj.paleta.rampas.filter(x => x !== r); for (const v of pj.variantes) delete v.rampas[r.id]; }); }, { title: tr("Borrar rampa") }));
      if (editarRampas && !esBase && variante.rampas[r.id]) fila.append(boton("↺", () => cambiar(() => { delete variante.rampas[r.id]; }), { title: tr("Volver a los colores de la variante base") }));
      rampas.append(fila);
    }
    if (!pj.paleta.rampas.length) rampas.append(nota("Una rampa agrupa los tonos de un material. Cambiar un color clave repinta todo el personaje."));
    else if (editarRampas) rampas.append(nota(esBase ? "Variante base: cambiar un color repinta todo el personaje." : "Esta variante solo guarda la sustitución de colores."));
    c.append(rampas);
  };
  const pintarVariantes = (): void => {
    const c = vaciar($("panelVariantes")), pj = pjActual(); if (!pj) return;
    const v = varianteDe(pj);
    c.append(titulo("VARIANTES",
      boton("＋", () => { const nombre = prompt(tr("Nombre de la variante"), tr("nueva")); if (!nombre) return; cambiar(() => { const id = idLibre(aId(nombre, "variante"), pj.variantes.map(x => x.id)); pj.variantes.push({ ...crearVariante(id, nombre), capasOcultas: v.capasOcultas.slice(), rampas: clonar(v.rampas) }); pj.varianteActiva = id; }); }, { title: tr("Nueva variante (paleta o traje)"), id: "nuevaVariante" }),
      boton("✎", () => { const nombre = prompt(tr("Nombre de la variante"), v.nombre); if (nombre) cambiar(() => { v.nombre = nombre; }); }, { title: tr("Renombrar variante"), id: "renombrarVariante" }),
      boton("✕", () => { if (v.id === pj.variantes[0].id) { estado(tr("La variante base no se puede borrar.")); return; } if (confirm(`${tr("¿Borrar la variante?")} ${v.nombre}`)) cambiar(() => { pj.variantes = pj.variantes.filter(x => x !== v); pj.varianteActiva = pj.variantes[0].id; }); }, { title: tr("Borrar variante"), id: "borrarVariante" })));
    c.append(campoLista("Variante activa", v.id, pj.variantes.map(x => [x.id, tr(x.nombre)]), id => cambiar(() => { pj.varianteActiva = id; }), { id: "varianteActiva" }));
    // Personaje importado por capas: una opción por categoría y una paleta por color clave, que se combinan en la variante activa.
    const cats = categoriasPorCapas(pj, v), pals = paletasPorCapas(pj, v);
    if (cats.length) {
      const caja = el("div", { className: "campos", id: "opcionesPorCapas" });
      for (const cat of cats) caja.append(campoLista(cat.nombre, cat.elegida, [["", tr("(ninguno)")], ...cat.opciones.map(o => [o.id, o.nombre] as [string, string])], id => cambiar(() => elegirOpcionPorCapas(pj, v, cat.id, id)), { "data-categoria-capas": cat.id }));
      for (const pa of pals) caja.append(campoLista(`${tr("Color de")} ${pa.clave}`, pa.elegida, [...(pa.elegida ? [] : [["", tr("(a medida)")] as [string, string]]), ...pa.opciones.map(o => [o.id, o.nombre] as [string, string])], id => { if (id) cambiar(() => elegirPaletaPorCapas(pj, v, pa.clave, id)); }, { "data-paleta-capas": pa.clave }));
      c.append(titulo("OPCIONES"), caja, el("p", { className: "nota" }, tr("Cada lista enseña una opción de su categoría y oculta las demás. Guarda combinaciones distintas como variantes.")));
    }
  };

  // ---- Propiedades ----
  const propsHueso = (c: HTMLElement, pj: Personaje): void => {
    const h = huesoDe(pj.esqueleto, app.hueso); if (!h) return;
    c.append(titulo("HUESO", boton("✕", () => {
      if (!confirm(`${tr("¿Borrar el hueso y su pieza?")} ${h.id}`)) return;
      cambiar(() => {
        for (const hijo of pj.esqueleto.huesos) if (hijo.padre === h.id) { hijo.padre = h.padre; hijo.x += h.x; hijo.y += h.y; }
        pj.esqueleto.huesos = pj.esqueleto.huesos.filter(x => x !== h); pj.esqueleto.puntos = pj.esqueleto.puntos.filter(q => q.hueso !== h.id); delete pj.piezas[h.id];
        for (const a of pj.animaciones) for (const k of a.claves) delete k.pose[h.id];
      });
    }, { title: tr("Borrar hueso"), id: "borrarHueso" })));
    const prohibidos = new Set([h.id, ...descendientes(pj.esqueleto, h.id)]);
    const rejilla = el("div", { className: "campos" });
    rejilla.append(
      campoTexto("Nombre", h.id, v => { const id = aId(v, h.id); if (id === h.id || huesoDe(pj.esqueleto, id)) { pintarDerecha(); return; } cambiar(() => {
        const viejo = h.id;
        for (const x of pj.esqueleto.huesos) if (x.padre === viejo) x.padre = id;
        for (const q of pj.esqueleto.puntos) if (q.hueso === viejo) q.hueso = id;
        if (pj.piezas[viejo]) { pj.piezas[id] = pj.piezas[viejo]; delete pj.piezas[viejo]; }
        for (const a of pj.animaciones) for (const k of a.claves) if (k.pose[viejo]) { k.pose[id] = k.pose[viejo]; delete k.pose[viejo]; }
        h.id = id; app.hueso = id;
      }); }, { id: "huesoNombre" }),
      campoLista("Padre", h.padre ?? "", [["", tr("(ninguno)")], ...pj.esqueleto.huesos.filter(x => !prohibidos.has(x.id)).map(x => [x.id, x.id] as [string, string])], v => cambiar(() => {
        // Al cambiar de padre el hueso se queda donde estaba en el lienzo.
        const mundo = resolverPose(pj.esqueleto, {}), yo = mundo[h.id], np = v ? mundo[v] : undefined;
        h.padre = v || null; h.x = yo.x - (np ? np.x : 0); h.y = yo.y - (np ? np.y : 0);
      }), { id: "huesoPadre" }),
      campoNumero("X", h.x, v => cambiar(() => moverHueso(pj, h.id, Math.round(v) - h.x, 0, false)), { id: "huesoX" }),
      campoNumero("Y", h.y, v => cambiar(() => moverHueso(pj, h.id, 0, Math.round(v) - h.y, false)), { id: "huesoY" }),
      campoNumero("Orden (z)", h.z, v => cambiar(() => { h.z = v; }), { id: "huesoZ" }),
      campoTexto("Grupo de contorno", h.grupo, v => cambiar(() => { h.grupo = v || h.id; }), { id: "huesoGrupo" }));
    c.append(rejilla, nota("Arrastra una articulación con la herramienta Hueso para mover la pieza. Con Alt se mueve solo la articulación."));
    c.append(titulo("PUNTOS DE EFECTO", boton("＋", () => { const nombre = prompt(tr("Nombre del punto"), tr("punto")); if (!nombre) return; cambiar(() => { pj.esqueleto.puntos.push({ id: idLibre(aId(nombre, "punto"), pj.esqueleto.puntos.map(q => q.id)), hueso: h.id, x: 0, y: 0 }); }); }, { id: "nuevoPunto", title: tr("Añadir un punto a este hueso") })));
    for (const q of pj.esqueleto.puntos.filter(x => x.hueso === h.id)) {
      c.append(el("div", { className: "fila punto", "data-punto": q.id }, el("span", { className: "nombre" }, q.id),
        campoNumero("X", q.x, v => cambiar(() => { q.x = v; }), { className: "corto" }), campoNumero("Y", q.y, v => cambiar(() => { q.y = v; }), { className: "corto" }),
        boton("✕", () => cambiar(() => { pj.esqueleto.puntos = pj.esqueleto.puntos.filter(x => x !== q); }), { title: tr("Borrar punto") })));
    }
  };
  const propsAnimacion = (c: HTMLElement, pj: Personaje, a: Animacion): void => {
    c.append(titulo("ANIMACIÓN", boton("Duplicar", () => cambiar(() => { const copia = clonar(a); copia.id = idLibre(a.id, pj.animaciones.map(x => x.id)); copia.nombre = `${a.nombre} 2`; copia.etiqueta = idLibre(a.etiqueta, pj.animaciones.map(x => x.etiqueta)); pj.animaciones.splice(app.anim + 1, 0, copia); app.anim++; }), { id: "duplicarAnimacion" }),
      boton("✕", () => { if (confirm(`${tr("¿Borrar la animación?")} ${a.nombre}`)) cambiar(() => { pj.animaciones.splice(app.anim, 1); }); }, { title: tr("Borrar animación"), id: "borrarAnimacion" })));
    const rejilla = el("div", { className: "campos" });
    rejilla.append(
      campoTexto("Nombre", a.nombre, v => { if (v) cambiar(() => { a.nombre = v; }); }, { id: "animNombre" }),
      campoTexto("Etiqueta al exportar", a.etiqueta, v => { if (v) cambiar(() => { a.etiqueta = v; }); }, { id: "animEtiqueta" }),
      campoCasilla("En bucle", a.bucle, v => cambiar(() => { a.bucle = v; }), { id: "animBucle" }),
      ...(a.origen === "esqueleto" && (a.plantilla?.movimiento === "ataque" || a.plantilla?.movimiento === "habilidad") ? [campoCasilla("Destello generado en el golpe", a.efectos === true, v => cambiar(() => { if (v) a.efectos = true; else delete a.efectos; }), { id: "animEfectos", title: tr("Dibuja un fogonazo o un destello en el punto de efecto del arma (boca o punta) en el fotograma del golpe") })] : []),
      // Forma del destello: las que tiene su tipo de arma (la primera es la de siempre).
      ...(a.efectos === true && a.origen === "esqueleto" ? (() => { const arma = cad(a.plantilla?.arma, pj.arma), tipo = a.plantilla?.movimiento === "habilidad" && efectoDeArma(arma) === "tajo" ? "magia" : efectoDeArma(arma), formas = FORMAS_DESTELLO[tipo] ?? FORMAS_DESTELLO.tajo; return [campoLista("Forma del destello", formas.includes(cad(a.formaDestello)) ? cad(a.formaDestello) : formas[0], formas.map(f => [f, tr(NOMBRES_DESTELLO[f])] as [string, string]), v => cambiar(() => { if (v === formas[0]) delete a.formaDestello; else a.formaDestello = v; }), { id: "animFormaDestello" })]; })() : []));
    c.append(rejilla);
    // Animación libre (una hoja importada o dibujada a mano): lo pintado puede ir aparte, en el retoque de cada fotograma.
    if (a.origen === "libre") {
      const conRetoque = a.fotogramas.some(f => (f.retoque && !estaVacio(f.retoque)) || (f.borrado && !estaVacio(f.borrado)));
      c.append(el("div", { className: "campos" }, campoCasilla("Retocar aparte (se conserva al volver a importar la hoja)", pj.retoqueAparte === true, v => cambiar(() => { if (v) pj.retoqueAparte = true; else delete pj.retoqueAparte; }), { id: "retoqueAparte", title: tr("Lo que pintes va al retoque de cada fotograma, encima de lo importado: se conserva al volver a importar la hoja, al cambiar de opción o de paleta y al cambiar de arma") })));
      if (conRetoque) c.append(el("div", { className: "fila" },
        boton("Pasar el retoque a la capa", () => cambiar(() => { fijarRetoque(pj, a, pj.capas.some(k => k.id === app.capa) ? app.capa : pj.capas[0].id); }), { id: "fijarRetoque", title: tr("Funde el retoque en la capa elegida: pasa a ser parte de los fotogramas") }),
        boton("Quitar retoque", () => { if (confirm(tr("¿Quitar el retoque de todos los fotogramas de esta animación?"))) cambiar(() => { for (const f of a.fotogramas) { delete f.retoque; delete f.borrado; } }); }, { id: "quitarRetoqueLibre" })));
    }
    if (a.origen === "esqueleto") {
      const mov = a.plantilla?.movimiento ?? "reposo", arma = a.plantilla?.arma ?? pj.arma;
      const fila = el("div", { className: "campos" });
      let movSel = mov, armaSel = arma;
      fila.append(campoLista("Movimiento", mov, MOVIMIENTOS.map(m => [m, tr(NOMBRES_MOVIMIENTO[m])]), v => { movSel = v; }, { id: "plantillaMovimiento" }),
        campoLista("Arma", arma, ARMAS.map(x => [x, tr(NOMBRES_ARMA[x])]), v => { armaSel = v; }, { id: "plantillaArma" }));
      c.append(fila, el("div", { className: "fila" },
        boton("Regenerar", () => cambiar(() => { aplicarPlantilla(pj, movSel, armaSel, a); }), { id: "regenerar", title: tr("Vuelve a generar las claves desde la plantilla. El retoque hecho a mano se conserva.") }),
        boton("Quitar retoque", () => { if (confirm(tr("¿Quitar el retoque de todos los fotogramas de esta animación?"))) cambiar(() => { for (const f of a.fotogramas) { delete f.retoque; delete f.borrado; } }); }, { id: "quitarRetoque" }),
        boton("Convertir en libre", () => { if (confirm(tr("Los fotogramas dejarán de depender del esqueleto. ¿Convertir?"))) cambiar(() => convertirEnLibre(pj, a)); }, { id: "convertirLibre" })));
      const h = huesoDe(pj.esqueleto, app.hueso);
      if (h) {
        const pose = poseDeFotograma(a, app.foto), p = pose[h.id] ?? {};
        const fijar = (cambio: PoseHueso): void => cambiar(() => { const nueva = clonar(pose); nueva[h.id] = { ...p, ...cambio }; fijarClave(a, app.foto, nueva); });
        c.append(titulo(`${tr("POSE")} · ${h.id}`));
        c.append(el("div", { className: "campos" },
          campoNumero("Giro °", Math.round(num(p.a) * 10) / 10, v => fijar({ a: v }), { id: "poseGiro", step: 5 }),
          campoNumero("Mover X", Math.round(num(p.dx)), v => fijar({ dx: v }), { id: "poseDx" }), campoNumero("Mover Y", Math.round(num(p.dy)), v => fijar({ dy: v }), { id: "poseDy" }),
          campoCasilla("Oculto", p.oculto === true, v => fijar({ oculto: v }), { id: "poseOculto" })),
          nota("Con la herramienta Hueso: arrastra para girar, Mayús + arrastrar para mover. Cada cambio fija una clave en este fotograma."));
      }
    }
  };
  const propsEstampa = (c: HTMLElement, pj: Personaje, e: Estampa): void => {
    c.append(titulo(app.modo === "retrato" ? "RETRATO" : "ICONO"));
    const tam = (w: number, h: number): void => cambiar(() => { w = limitar(Math.round(w), 4, 512); h = limitar(Math.round(h), 4, 512); for (const k of Object.keys(e.capas)) e.capas[k] = redimensionarLienzo(e.capas[k], w, h); e.w = w; e.h = h; });
    c.append(el("div", { className: "campos" }, campoNumero("Ancho", e.w, v => { tam(v, e.h); ajustarZoom(); pintarTodo(); }, { id: "estampaW", min: 4, max: 512 }), campoNumero("Alto", e.h, v => { tam(e.w, v); ajustarZoom(); pintarTodo(); }, { id: "estampaH", min: 4, max: 512 })));
    // Un maniquí dibuja su retrato a su tamaño (peinado, cara, ropa y colores clave); cualquier personaje puede recortar la cabeza de su reposo.
    const fila = el("div", { className: "fila" });
    if (pj.esqueleto.huesos.some(h => h.id === "cabeza") && pj.piezas.cabeza) fila.append(boton("Dibujar desde sus piezas", () => cambiar(() => generarRetratoDeManiqui(pj, e, app.modo === "icono" ? "icono" : "retrato")), { id: "generarRetratoManiqui", title: tr("Dibuja un busto de tres cuartos a este tamaño con el peinado, la cara, la ropa y los colores clave del personaje") }));
    fila.append(boton("Recortar del reposo", () => cambiar(() => generarEstampa(pj, e)), { id: "generarEstampa", title: tr("Recorta la cabeza del primer fotograma de reposo como punto de partida") }));
    c.append(fila,
      nota(app.modo === "retrato" ? "El retrato (busto) se usa en los diálogos y en la hoja de caras de RPG Maker." : "El icono se usa en menús y listas."));
  };
  const pintarPropiedades = (): void => {
    const c = vaciar($("panelProps")), pj = pjActual(); if (!pj) return;
    if (app.modo === "piezas") propsHueso(c, pj);
    else if (app.modo === "animacion") { const a = animActual(); if (a) propsAnimacion(c, pj, a); }
    else { const e = estampaActual(); if (e) propsEstampa(c, pj, e); }
  };
  export const pintarDerecha = (): void => { pintarCapas(); pintarPaleta(); pintarVariantes(); pintarPropiedades(); };

  // ---- Línea de tiempo ----
  export const pintarTiempo = (): void => {
    const c = vaciar($("tiempo")), pj = pjActual(), a = animActual();
    c.classList.toggle("oculto", !pj || app.modo !== "animacion");
    if (!pj || app.modo !== "animacion") return;
    if (!a) { c.append(nota("Este personaje no tiene animaciones. Aplica una plantilla o crea una animación libre en el panel izquierdo.")); return; }
    const f = a.fotogramas[app.foto], n = a.fotogramas.length, rig = a.origen === "esqueleto";
    const mover = (d: number): void => { const j = app.foto + d; if (j < 0 || j >= n) return; cambiar(() => { const [x] = a.fotogramas.splice(app.foto, 1); a.fotogramas.splice(j, 0, x); app.foto = j; }); };
    const barra = el("div", { className: "tiempo-barra" },
      el("strong", { id: "tiempoNombre" }, `${tr(a.nombre)} · ${app.foto + 1}/${n}`),
      boton("◀", () => ir({ foto: (app.foto - 1 + n) % n }), { title: tr("Fotograma anterior (,)"), id: "fotoAnterior" }), boton("▶", () => ir({ foto: (app.foto + 1) % n }), { title: tr("Fotograma siguiente (.)"), id: "fotoSiguiente" }),
      campoNumero("ms", f.ms, v => cambiar(() => { f.ms = limitar(Math.round(v), 10, 60000); }), { min: 10, max: 60000, step: 10, className: "corto", id: "fotoMs", title: tr("Duración de este fotograma en milisegundos") }),
      boton("＋ Fotograma", () => cambiar(() => { a.fotogramas.splice(app.foto + 1, 0, crearFotograma(f.ms)); app.foto++; }), { id: "nuevoFotograma" }),
      boton("Duplicar", () => cambiar(() => { a.fotogramas.splice(app.foto + 1, 0, clonar(f)); app.foto++; }), { id: "duplicarFotograma" }),
      boton("Borrar", () => { if (n < 2) { estado(tr("Debe quedar al menos un fotograma.")); return; } cambiar(() => { a.fotogramas.splice(app.foto, 1); }); }, { id: "borrarFotograma" }),
      boton("⇤", () => mover(-1), { title: tr("Mover el fotograma hacia atrás"), id: "fotoAtras" }), boton("⇥", () => mover(1), { title: tr("Mover el fotograma hacia delante"), id: "fotoAdelante" }),
      el("span", { className: "separador" }),
      campoCasilla("Cebolla ←", app.cebollaAntes, v => { app.cebollaAntes = v; pintarLienzo(); }, { id: "cebollaAntes", title: tr("Papel cebolla: fotograma anterior") }),
      campoCasilla("Cebolla →", app.cebollaDespues, v => { app.cebollaDespues = v; pintarLienzo(); }, { id: "cebollaDespues", title: tr("Papel cebolla: fotograma siguiente") }));
    if (rig) {
      const k = claveDeFotograma(a, app.foto);
      barra.append(el("span", { className: "separador" }));
      if (k >= 0) barra.append(campoLista("Curva", a.claves[k].curva ?? "suave", [["suave", tr("Suave")], ["lineal", tr("Lineal")], ["entrada", tr("Acelera")], ["salida", tr("Frena")], ["escalon", tr("Salto")]], v => cambiar(() => { a.claves[k].curva = v as Curva; }), { id: "curvaClave", title: tr("Cómo se llega a esta clave desde la anterior") }),
        boton("Quitar clave", () => { if (a.claves.length < 2) { estado(tr("Debe quedar al menos una clave.")); return; } cambiar(() => { a.claves.splice(k, 1); }); }, { id: "quitarClave" }));
      else barra.append(boton("◆ Fijar clave", () => cambiar(() => fijarClave(a, app.foto, poseDeFotograma(a, app.foto))), { id: "fijarClave", title: tr("Convierte la pose interpolada de este fotograma en una clave") }));
      if (f.retoque || f.borrado) barra.append(boton("Quitar retoque del fotograma", () => cambiar(() => { delete f.retoque; delete f.borrado; }), { id: "quitarRetoqueFoto" }));
    }
    else if (app.foto > 0) barra.append(el("span", { className: "separador" }), boton("Dividir aquí", () => cambiar(() => { const nueva = dividirAnimacion(pj, a, app.foto); if (nueva) { app.anim = pj.animaciones.indexOf(nueva); app.foto = 0; } }), { id: "dividirAnimacion", title: tr("Parte la animación en dos: desde este fotograma empieza una animación nueva") }));
    c.append(barra);
    const tira = el("div", { className: "tira", id: "tira" });
    let caja: Caja | null = null;
    const fotos = a.fotogramas.map((_x, i) => compuesto(pj, a, i));
    for (const m of fotos) caja = unirCajas(caja, calcularCaja(m));
    if (caja) { const mx = 2; caja = { x: Math.max(0, caja.x - mx), y: Math.max(0, caja.y - mx), w: Math.min(pj.lienzo.w - Math.max(0, caja.x - mx), caja.w + mx * 2), h: Math.min(pj.lienzo.h - Math.max(0, caja.y - mx), caja.h + mx * 2) }; }
    a.fotogramas.forEach((fo, i) => {
      const marcas = `${rig && claveDeFotograma(a, i) >= 0 ? "◆ " : ""}${(fo.retoque && !estaVacio(fo.retoque)) || (fo.borrado && !estaVacio(fo.borrado)) ? "✎ " : ""}`;
      tira.append(el("button", { type: "button", className: `foto${i === app.foto ? " activo" : ""}`, "data-foto": String(i), onclick: () => ir({ foto: i }) }, miniatura(fotos[i], 64, 56, caja), el("small", null, `${marcas}${i + 1} · ${fo.ms}`)));
    });
    c.append(tira);
  };

  // ---- Vista previa ----
  export const FONDOS: [string, string][] = [["cuadros", "Cuadros"], ["oscuro", "Oscuro"], ["claro", "Claro"], ["escena", "Cielo y suelo"], ["imagen", "Imagen…"]];
  let inicioPrevia = 0;
  /** Fotograma que toca en la vista previa según el reloj. */
  export const fotogramaEnTiempo = (a: Animacion, ms: number): number => {
    const total = a.fotogramas.reduce((s, f) => s + f.ms, 0) + (a.bucle ? 0 : 500);
    let t = ((ms % total) + total) % total;
    for (let i = 0; i < a.fotogramas.length; i++) { if (t < a.fotogramas[i].ms) return i; t -= a.fotogramas[i].ms; }
    return a.fotogramas.length - 1;
  };
  const pintarPrevia = (ahora: number): void => {
    requestAnimationFrame(pintarPrevia);
    if (app.modulo !== "personajes") return;
    const lienzo = document.getElementById("previa") as HTMLCanvasElement | null, pj = pjActual(); if (!lienzo) return;
    const ctx = lienzo.getContext("2d") as CanvasRenderingContext2D, W = lienzo.width, H = lienzo.height;
    ctx.imageSmoothingEnabled = false;
    if (app.fondo === "claro") { ctx.fillStyle = "#d9dee8"; ctx.fillRect(0, 0, W, H); }
    else if (app.fondo === "oscuro") { ctx.fillStyle = "#10151f"; ctx.fillRect(0, 0, W, H); }
    else if (app.fondo === "escena") { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#27456e"); g.addColorStop(0.75, "#6f9ccf"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#3d6b4a"; ctx.fillRect(0, H - 26, W, 26); ctx.fillStyle = "#2d5239"; ctx.fillRect(0, H - 26, W, 3); }
    else if (app.fondo === "imagen" && app.fondoImagen) { const im = app.fondoImagen, f = Math.max(W / im.naturalWidth, H / im.naturalHeight); ctx.drawImage(im, (W - im.naturalWidth * f) / 2, H - im.naturalHeight * f, im.naturalWidth * f, im.naturalHeight * f); }
    else { ctx.fillStyle = "#0b111a"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#141d2b"; for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? 8 : 0; x < W; x += 16) ctx.fillRect(x, y, 8, 8); }
    if (!pj) return;
    let m: Mapa | null = null;
    if (app.modo === "retrato" || app.modo === "icono") { const e = estampaActual(); if (e) m = componerEstampa(pj, e); }
    else {
      const a = animActual();
      if (a) m = compuesto(pj, a, app.reproduciendo ? fotogramaEnTiempo(a, ahora - inicioPrevia) : app.foto);
      else if (pj.esqueleto.huesos.length) m = hornearPose(pj, {});
    }
    if (!m) return;
    const personaje = app.modo !== "retrato" && app.modo !== "icono", suelo = H - (app.fondo === "escena" ? 14 : 8);
    if (!personaje) { const e = Math.max(1, Math.floor(Math.min((W - 8) / m.w, (H - 8) / m.h))); ctx.drawImage(mapaACanvas(m, lienzoPrevia), Math.round((W - m.w * e) / 2), Math.round((H - m.h * e) / 2), m.w * e, m.h * e); return; }
    // Se encuadra lo que ocupa la animación entera, para verla lo más grande posible sin que baile.
    const a = animActual(), caja = (a ? cajaAnimacion(pj, a) : calcularCaja(m)) ?? { x: 0, y: 0, w: m.w, h: m.h };
    const alto = Math.max(1, pj.ancla.y + 1 - caja.y), medio = Math.max(pj.ancla.x - caja.x, caja.x + caja.w - pj.ancla.x, 1);
    const escala = limitar(Math.floor(Math.min((W - 8) / (medio * 2), (suelo - 6) / alto)), 1, 6);
    ctx.drawImage(mapaACanvas(m, lienzoPrevia), Math.round(W / 2 - pj.ancla.x * escala), suelo - pj.ancla.y * escala, m.w * escala, m.h * escala);
  };
  const cajasAnim = new Map<string, { rev: number; caja: Caja | null }>();
  const cajaAnimacion = (pj: Personaje, a: Animacion): Caja | null => {
    const k = `${pj.id}|${a.id}`, g = cajasAnim.get(k);
    if (g && g.rev === revision()) return g.caja;
    let caja: Caja | null = null; a.fotogramas.forEach((_f, i) => { caja = unirCajas(caja, calcularCaja(compuesto(pj, a, i))); });
    cajasAnim.set(k, { rev: revision(), caja });
    return caja;
  };
  const lienzoPrevia = document.createElement("canvas");
  export const montarPrevia = (): void => {
    const c = $("panelPrevia");
    const pausa = boton("⏸", () => { app.reproduciendo = !app.reproduciendo; inicioPrevia = performance.now(); pausa.textContent = app.reproduciendo ? "⏸" : "▶"; }, { id: "pausa", title: tr("Reproducir o pausar (Espacio)") });
    const archivo = el("input", { type: "file", accept: "image/*", hidden: true, id: "archivoFondo" });
    archivo.onchange = () => { const f = archivo.files?.[0]; if (!f) return; const img = new Image(); img.onload = () => { app.fondoImagen = img; app.fondo = "imagen"; }; img.src = URL.createObjectURL(f); archivo.value = ""; };
    const fondo = el("select", { id: "fondoPrevia", title: tr("Fondo de la vista previa") });
    const rellenar = (): void => { vaciar(fondo); for (const [v, t] of FONDOS) fondo.append(el("option", { value: v, textContent: tr(t) })); fondo.value = app.fondo; };
    rellenar();
    fondo.onchange = () => { if (fondo.value === "imagen") archivo.click(); else app.fondo = fondo.value; };
    c.append(el("div", { className: "panel-titulo" }, el("span", { "data-i18n": "VISTA PREVIA" }, tr("VISTA PREVIA")), el("div", { className: "panel-acciones" }, fondo, pausa)), el("canvas", { id: "previa", width: 232, height: 164 }), archivo);
    document.addEventListener("retablo-idioma", rellenar);
    requestAnimationFrame(pintarPrevia);
  };
  export const alternarReproduccion = (): void => { (document.getElementById("pausa") as HTMLButtonElement | null)?.click(); };

  /** Repinta toda la interfaz. */
  export const pintarTodo = (): void => {
    sanear();
    pintarCabecera();
    if (app.modulo === "personajes") { pintarHerramientas(); pintarIzquierda(); pintarDerecha(); pintarTiempo(); pintarLienzo(); }
    else pintarOtroModulo();
  };
}
