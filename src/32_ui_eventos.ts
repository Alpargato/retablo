// Editor de eventos: páginas, condiciones, gráfico, movimiento y lista de comandos con sus ramas.
// También el módulo «Eventos» (eventos comunes, interruptores y variables, caja de diálogo y sonido) y el de «Prueba de juego».
namespace Retablo {
  type Ruta = (string | number)[];
  /** Qué se está editando. Se guarda por identificadores: al deshacer, el proyecto entero se sustituye por otro. */
  const ed = { abierto: false, tipo: "mapa" as "mapa" | "comun" | "tropa", mapa: "", evento: 0, pagina: 0, ruta: [] as Ruta, indice: 0, eligiendo: false };
  let cuerpo: HTMLElement | null = null, copiado: Comando | null = null, paginaCopiada: Pagina | null = null, paginaTropaCopiada: PaginaDeTropa | null = null, enRacha = false;
  const P = (): Proyecto => app.proyecto;

  // ---- Qué hay seleccionado ----
  const mapaEd = (): MapaJuego | undefined => mapasDe(P()).find(m => m.id === ed.mapa);
  const eventoEd = (): EventoMapa | undefined => mapaEd()?.eventos.find(e => e.id === ed.evento);
  const comunEd = (): EventoComun | undefined => eventosComunesDe(P()).find(e => e.id === ed.evento);
  const paginaEd = (): Pagina | undefined => { const e = eventoEd(); if (!e) return undefined; const ps = paginasDe(e); ed.pagina = limitar(ed.pagina, 0, Math.max(0, ps.length - 1)); return ps[ed.pagina]; };
  // Grupo de enemigos y página de tropa que se editan (ed.evento es el id del grupo).
  const tropaEd = (): Ficha | undefined => fichaDe(P(), "grupos", ed.evento);
  const paginasTropaEd = (): PaginaDeTropa[] => { const g = tropaEd(); if (!g) return []; if (!Array.isArray(g.paginas)) g.paginas = []; return g.paginas as PaginaDeTropa[]; };
  const paginaTropaEd = (): PaginaDeTropa | undefined => { const ps = paginasTropaEd(); ed.pagina = limitar(ed.pagina, 0, Math.max(0, ps.length - 1)); return ps[ed.pagina]; };
  const raiz = (): Comando[] | null => ed.tipo === "comun" ? comunEd()?.comandos ?? null : ed.tipo === "tropa" ? paginaTropaEd()?.comandos ?? null : paginaEd()?.comandos ?? null;
  const listaEn = (ruta: Ruta): Comando[] | null => { let cur: unknown = raiz(); for (const s of ruta) cur = cur !== null && typeof cur === "object" ? (cur as Record<string | number, unknown>)[s] : undefined; return Array.isArray(cur) ? cur as Comando[] : null; };
  const listaSel = (): Comando[] => { let l = listaEn(ed.ruta); if (!l) { ed.ruta = []; l = raiz() ?? []; } ed.indice = limitar(ed.indice, 0, l.length); return l; };
  const comandoSel = (): Comando | undefined => listaSel()[ed.indice];
  const clave = (ruta: Ruta, i: number): string => [...ruta, i].join(".");

  // ---- Cambios ----
  /** Cambio con su paso de deshacer; repinta el editor. */
  const mod = (f: () => void): void => { recordar(); f(); pintarEditor(); };
  /** Cambio mientras se escribe: un solo paso de deshacer por racha y sin repintar los campos (para no perder el foco). */
  const racha = (f: () => void): void => { if (!enRacha) { recordar(); enRacha = true; } f(); app.sucio = true; refrescarFila(); refrescarPrevia(); };
  const campo = (rotulo: string, control: HTMLElement, clase = ""): HTMLLabelElement => el("label", { className: `campo ${clase}` }, el("span", null, rotulo), control);
  const tx = (rotulo: string, valor: string, f: (v: string) => void, props: Obj = {}): HTMLLabelElement => { const i = el("input", { type: "text", value: valor, ...props }); i.oninput = () => racha(() => f(i.value)); i.onblur = () => { enRacha = false; }; return campo(rotulo, i); };
  const nm = (rotulo: string, valor: number, f: (v: number) => void, props: Obj = {}): HTMLLabelElement => { const i = el("input", { type: "number", value: String(valor), ...props }); i.oninput = () => { const v = Number(i.value); if (i.value !== "" && Number.isFinite(v)) racha(() => f(v)); }; i.onblur = () => { enRacha = false; }; return campo(rotulo, i); };
  const ls = (rotulo: string, valor: string, ops: [string, string][], f: (v: string) => void, props: Obj = {}): HTMLLabelElement => { const s = el("select", props); for (const [v, t] of ops) s.append(el("option", { value: v, textContent: t })); s.value = valor; s.onchange = () => mod(() => f(s.value)); return campo(rotulo, s); };
  const cs = (rotulo: string, valor: boolean, f: (v: boolean) => void, props: Obj = {}): HTMLLabelElement => { const i = el("input", { type: "checkbox", checked: valor, ...props }); i.onchange = () => mod(() => f(i.checked)); return el("label", { className: "casilla" }, i, el("span", null, rotulo)); };
  const aviso = (t: string): HTMLElement => el("p", { className: "nota" }, t);

  // ---- Listas de opciones ----
  const opInterruptores = (minimo = 0): [string, string][] => Array.from({ length: Math.max(20, P().interruptores.length, minimo) }, (_v, i) => [String(i + 1), nombreDeInterruptor(P(), i + 1)] as [string, string]);
  const opVariables = (minimo = 0): [string, string][] => Array.from({ length: Math.max(20, P().variables.length, minimo) }, (_v, i) => [String(i + 1), nombreDeVariable(P(), i + 1)] as [string, string]);
  const opFichas = (l: ListaDatos): [string, string][] => fichasDe(P(), l).map(f => [String(f.id), f.nombre] as [string, string]);
  const NINGUNO: [string, string] = ["0", "—"];
  const SI_NO = (): [string, string][] => [["1", tr("SÍ")], ["0", tr("NO")]];
  const opObjetivo = (): [string, string][] => [["jugador", tr("Jugador")], ...(ed.tipo === "mapa" ? [["este", tr("Este evento")] as [string, string]] : []), ...(mapaEd()?.eventos ?? []).map(e => [String(e.id), `${tr("Evento")} ${e.nombre}`] as [string, string])];
  const aObjetivo = (v: string): string | number => v === "jugador" || v === "este" ? v : Number(v);
  const opDirecciones = (): [string, string][] => DIRECCIONES.map(d => [d, tr(NOMBRES_DIRECCION[d])] as [string, string]);

  /** Lista editable de pasos de una ruta. */
  const editorDePasos = (pasos: string[], id: string): HTMLElement => {
    const caja = el("div", { className: "pasos", id });
    const lista = el("ol", { className: "lista-pasos" });
    pasos.forEach((s, i) => lista.append(el("li", null, nombreDePaso(P(), s), " ", el("button", { type: "button", className: "mini", title: tr("Quitar paso"), onclick: () => mod(() => { pasos.splice(i, 1); }) }, "✕"))));
    if (!pasos.length) lista.append(el("li", { className: "nota" }, tr("Sin pasos.")));
    const s = el("select", { "data-paso": id }); s.append(el("option", { value: "", textContent: tr("＋ Añadir paso…") })); for (const [v, t] of PASOS_RUTA) s.append(el("option", { value: v, textContent: tr(t) }));
    // Cambiar el gráfico en mitad de la ruta: a cualquier personaje del Taller.
    for (const pj of P().personajes) s.append(el("option", { value: `grafico:${pj.id}`, textContent: `${tr("Gráfico:")} ${pj.nombre}` }));
    s.onchange = () => { const v = s.value; if (v) mod(() => { pasos.push(v); }); };
    caja.append(lista, el("div", { className: "fila" }, s, boton("Vaciar", () => mod(() => { pasos.length = 0; }))));
    return caja;
  };
  /** Miniatura del gráfico de una página. */
  export const pintarGrafico = (lienzo: HTMLCanvasElement, gr: Grafico): void => {
    const g = lienzo.getContext("2d") as CanvasRenderingContext2D; g.clearRect(0, 0, lienzo.width, lienzo.height); g.imageSmoothingEnabled = false;
    let m: Mapa | null = null, r = { x: 0, y: 0, w: 0, h: 0 };
    if (gr.tipo === "personaje") { const pj = P().personajes.find(x => x.id === gr.personaje), a = pj ? animacionDeRol(pj, "reposo") ?? pj.animaciones[0] : undefined; if (pj && a) { m = componerFotograma(pj, a, 0); r = { x: 0, y: 0, w: m.w, h: m.h }; } }
    else if (gr.tipo === "tesela") { const h = hojasDe(P())[cad(gr.hoja)]; if (esHoja(h)) { m = h.imagen; r = rectDeTesela(h, num(gr.tesela)); } }
    if (!m || !r.w || !r.h) return;
    const z = Math.max(1, Math.floor(Math.min(lienzo.width / r.w, lienzo.height / r.h))), w = r.w * z, h = r.h * z;
    g.drawImage(mapaACanvas(m), r.x, r.y, r.w, r.h, Math.round((lienzo.width - w) / 2), lienzo.height - h, w, h);
  };

  // ---- Columna de la página (o del evento común) ----
  /** Columna de la página de tropa: pestañas de páginas, condiciones (todas a la vez) y alcance. */
  const columnaTropa = (c: HTMLElement): HTMLElement => {
    const p = P(), g = tropaEd() as Ficha, ps = paginasTropaEd(), pg = paginaTropaEd(), miembros = Array.isArray(g.miembros) ? g.miembros as Obj[] : [];
    c.append(titulo("GRUPO DE ENEMIGOS"), el("p", { className: "nota" }, `${g.nombre} · ${miembros.map((m, i) => `${i + 1}. ${fichaDe(p, "enemigos", m.enemigo)?.nombre ?? "?"}`).join(", ") || tr("(sin enemigos)")}`));
    const pestanas = el("div", { className: "pestanas-pagina", id: "paginasTropa" });
    ps.forEach((_x, i) => pestanas.append(el("button", { type: "button", className: i === ed.pagina ? "activo" : "", "data-pagina": String(i), onclick: () => { ed.pagina = i; ed.ruta = []; ed.indice = 0; pintarEditor(); } }, String(i + 1))));
    c.append(titulo("PÁGINAS", boton("＋", () => mod(() => { ps.splice(ps.length ? ed.pagina + 1 : 0, 0, crearPaginaDeTropa()); ed.pagina = Math.min(ed.pagina + (ps.length > 1 ? 1 : 0), ps.length - 1); ed.ruta = []; ed.indice = 0; }), { id: "nuevaPaginaTropa", title: tr("Página nueva") }),
      boton("Copiar", () => { if (pg) { paginaTropaCopiada = clonar(pg); estado(tr("Página copiada.")); pintarEditor(); } }, { id: "copiarPaginaTropa", disabled: !pg }),
      boton("Pegar", () => { const cp = paginaTropaCopiada; if (cp) mod(() => { ps.splice(ed.pagina + 1, 0, clonar(cp)); ed.pagina = Math.min(ed.pagina + 1, ps.length - 1); ed.ruta = []; ed.indice = 0; }); }, { id: "pegarPaginaTropa", disabled: !paginaTropaCopiada }),
      boton("✕", () => { if (pg) mod(() => { ps.splice(ed.pagina, 1); ed.pagina = Math.max(0, ed.pagina - 1); ed.ruta = []; ed.indice = 0; }); }, { id: "borrarPaginaTropa", title: tr("Borrar página"), disabled: !pg })), pestanas,
      aviso(tr("Las páginas se comprueban al empezar el combate, al empezar cada turno, tras cada acción y al final del turno; se ejecuta la primera que cumpla todas sus condiciones.")));
    if (!pg) { c.append(aviso(tr("Este grupo no tiene páginas. Pulsa «＋» para crear una."))); return c; }
    c.append(titulo("CONDICIONES"), el("div", { className: "campos una" },
      cs(tr("Turno"), pg.turno, v => { pg.turno = v; }, { id: "tropaTurno" }),
      ...(pg.turno ? [el("div", { className: "fila" }, nm(tr("Turno"), pg.turnoA, v => { pg.turnoA = limitar(Math.round(v), 0, 9999); }, { id: "tropaTurnoA", min: 0, className: "corto" }), nm(tr("+ cada"), pg.turnoB, v => { pg.turnoB = limitar(Math.round(v), 0, 9999); }, { id: "tropaTurnoB", min: 0, className: "corto" }))] : []),
      cs(tr("Al final del turno"), pg.alFinal, v => { pg.alFinal = v; }, { id: "tropaAlFinal" }),
      el("div", { className: "fila" }, ls(tr("Vida de un enemigo"), String(pg.enemigo), [NINGUNO, ...miembros.map((m, i) => [String(i + 1), `${i + 1}. ${fichaDe(p, "enemigos", m.enemigo)?.nombre ?? "?"}`] as [string, string])], v => { pg.enemigo = Number(v); }, { id: "tropaEnemigo" }), ...(pg.enemigo ? [nm(tr("≤ %"), pg.vidaEnemigo, v => { pg.vidaEnemigo = limitar(Math.round(v), 0, 100); }, { id: "tropaVidaEnemigo", min: 0, max: 100, className: "corto" })] : [])),
      el("div", { className: "fila" }, ls(tr("Vida de un actor"), String(pg.actor), [NINGUNO, ...opFichas("actores")], v => { pg.actor = Number(v); }, { id: "tropaActor" }), ...(pg.actor ? [nm(tr("≤ %"), pg.vidaActor, v => { pg.vidaActor = limitar(Math.round(v), 0, 100); }, { id: "tropaVidaActor", min: 0, max: 100, className: "corto" })] : [])),
      ls(tr("Interruptor"), String(pg.interruptor), [NINGUNO, ...opInterruptores(pg.interruptor)], v => { pg.interruptor = Number(v); }, { id: "tropaInterruptor" }),
      ls(tr("Se ejecuta"), pg.alcance, ALCANCES_TROPA.map(a => [a[0], tr(a[1])] as [string, string]), v => { pg.alcance = v as PaginaDeTropa["alcance"]; }, { id: "tropaAlcance" })),
      aviso(describirPaginaDeTropa(p, g, pg)));
    return c;
  };
  const columnaPagina = (): HTMLElement => {
    const c = el("section", { className: "ev-col ev-pagina" }), p = P();
    if (ed.tipo === "tropa") return columnaTropa(c);
    if (ed.tipo === "comun") {
      const e = comunEd() as EventoComun;
      c.append(titulo("EVENTO COMÚN"), el("div", { className: "campos una" }, tx(tr("Nombre"), e.nombre, v => { e.nombre = v || e.nombre; }, { id: "comunNombre" }),
        ls(tr("Disparador"), e.disparador, [["ninguno", tr("Solo al llamarlo")], ["automatico", tr("Automático")], ["paralelo", tr("Proceso paralelo")]], v => { e.disparador = v as "ninguno"; }, { id: "comunDisparador" }),
        ...(e.disparador === "ninguno" ? [] : [ls(tr("Mientras esté activo el interruptor"), String(e.interruptor), [[NINGUNO[0], tr("(siempre)")], ...opInterruptores(e.interruptor)], v => { e.interruptor = Number(v); }, { id: "comunInterruptor" })])),
        aviso(tr("Un evento común se llama desde cualquier evento, o se ejecuta solo mientras su interruptor esté activo.")));
      return c;
    }
    const e = eventoEd() as EventoMapa, ps = paginasDe(e), pg = paginaEd();
    c.append(titulo("EVENTO"), el("div", { className: "campos una" }, tx(tr("Nombre"), e.nombre, v => { e.nombre = v || e.nombre; }, { id: "edNombre" })));
    const pestanas = el("div", { className: "pestanas-pagina", id: "paginasEvento" });
    ps.forEach((_x, i) => pestanas.append(el("button", { type: "button", className: i === ed.pagina ? "activo" : "", "data-pagina": String(i), onclick: () => { ed.pagina = i; ed.ruta = []; ed.indice = 0; pintarEditor(); } }, String(i + 1))));
    c.append(titulo("PÁGINAS", boton("＋", () => mod(() => { ps.splice(ed.pagina + 1, 0, crearPagina()); ed.pagina = Math.min(ed.pagina + 1, ps.length - 1); ed.ruta = []; ed.indice = 0; }), { id: "nuevaPagina", title: tr("Página nueva") }),
      boton("Copiar", () => { if (pg) { paginaCopiada = clonar(pg); estado(tr("Página copiada.")); pintarEditor(); } }, { id: "copiarPagina" }),
      boton("Pegar", () => { const cp = paginaCopiada; if (cp) mod(() => { ps.splice(ed.pagina + 1, 0, clonar(cp)); ed.pagina = Math.min(ed.pagina + 1, ps.length - 1); ed.ruta = []; ed.indice = 0; }); }, { id: "pegarPagina", disabled: !paginaCopiada }),
      boton("✕", () => { if (ps.length < 2) { estado(tr("Debe quedar al menos una página.")); return; } mod(() => { ps.splice(ed.pagina, 1); ed.pagina = Math.max(0, ed.pagina - 1); ed.ruta = []; ed.indice = 0; }); }, { id: "borrarPagina", title: tr("Borrar página") })), pestanas,
      aviso(tr("Si varias páginas cumplen sus condiciones, manda la de número más alto.")));
    if (!pg) return c;
    const co = pg.condiciones, pon = (k: string, v: number | string): void => { if (v) co[k] = v; else delete co[k]; };
    c.append(titulo("CONDICIONES"), el("div", { className: "campos una" },
      ls(tr("Interruptor"), String(num(co.interruptor1)), [NINGUNO, ...opInterruptores(num(co.interruptor1))], v => pon("interruptor1", Number(v)), { id: "condInterruptor1" }),
      ls(tr("Y el interruptor"), String(num(co.interruptor2)), [NINGUNO, ...opInterruptores(num(co.interruptor2))], v => pon("interruptor2", Number(v)), { id: "condInterruptor2" }),
      el("div", { className: "fila" }, ls(tr("Variable"), String(num(co.variable)), [NINGUNO, ...opVariables(num(co.variable))], v => pon("variable", Number(v)), { id: "condVariable" }), nm("≥", num(co.valor), v => { co.valor = Math.round(v); }, { id: "condValor", className: "corto" })),
      ls(tr("Interruptor local"), cad(co.local), [["", "—"], ["A", "A"], ["B", "B"], ["C", "C"], ["D", "D"]], v => pon("local", v), { id: "condLocal" }),
      ls(tr("Tiene el objeto"), String(num(co.objeto)), [NINGUNO, ...opFichas("objetos")], v => pon("objeto", Number(v)), { id: "condObjeto" }),
      ls(tr("Está en el grupo"), String(num(co.actor)), [NINGUNO, ...opFichas("actores")], v => pon("actor", Number(v)), { id: "condActor" }),
      nm(tr("Temporizador ≤ segundos (0 = no mira)"), num(co.temporizador), v => pon("temporizador", Math.max(0, Math.round(v))), { id: "condTemporizador", min: 0 }),
      ls(tr("Tecla pulsada"), cad(co.tecla), [["", "—"], ...TECLAS_DE_CONDICION.map(t => [t[0], tr(t[1])] as [string, string])], v => pon("tecla", v), { id: "condTecla" })));
    const gr = pg.grafico, mini = el("canvas", { width: 64, height: 64, className: "mini-grafico", id: "previaGrafico" }); pintarGrafico(mini, gr);
    const hojas = Object.values(hojasDe(p)).filter(esHoja);
    c.append(titulo("GRÁFICO"), el("div", { className: "fila grafico" }, mini, el("div", { className: "campos una" },
      ls(tr("Tipo"), gr.tipo, [["ninguno", tr("Ninguno")], ["personaje", tr("Personaje del Taller")], ["tesela", tr("Tesela")]], v => { pg.grafico = v === "personaje" ? { tipo: "personaje", personaje: p.personajes[0]?.id ?? "" } : v === "tesela" ? { tipo: "tesela", hoja: hojas[0]?.id ?? "", tesela: 0 } : { tipo: "ninguno" }; }, { id: "graficoTipo" }),
      ...(gr.tipo === "personaje" ? [ls(tr("Personaje"), cad(gr.personaje), p.personajes.map(x => [x.id, x.nombre] as [string, string]), v => { gr.personaje = v; }, { id: "graficoPersonaje" })] : []),
      ...(gr.tipo === "tesela" ? [ls(tr("Hoja"), cad(gr.hoja), hojas.map(h => [h.id, h.nombre] as [string, string]), v => { gr.hoja = v; gr.tesela = 0; }, { id: "graficoHoja" }), nm(tr("Tesela n.º"), num(gr.tesela), v => { gr.tesela = Math.max(0, Math.round(v)); pintarGrafico(mini, gr); pintarSelectorDeGrafico(); }, { id: "graficoTesela", min: 0 })] : []))));
    // Selector visual: la hoja entera, con la tesela elegida marcada; un clic la cambia.
    const hojaGr = hojasDe(p)[cad(gr.hoja)], selector = gr.tipo === "tesela" && esHoja(hojaGr) ? el("canvas", { id: "selectorGrafico", className: "selector-teselas selector-grafico", title: tr("Pulsa una tesela para usarla como gráfico") }) : null;
    const pintarSelectorDeGrafico = (): void => {
      if (!selector || !esHoja(hojaGr)) return;
      const z = hojaGr.imagen.w * 2 <= 280 ? 2 : 1, g = selector.getContext("2d") as CanvasRenderingContext2D; selector.width = hojaGr.imagen.w * z; selector.height = hojaGr.imagen.h * z;
      g.imageSmoothingEnabled = false; g.drawImage(lienzoDeImagen(hojaGr.imagen), 0, 0, selector.width, selector.height);
      const r = rectDeTesela(hojaGr, num(gr.tesela)); g.strokeStyle = "#f2b84b"; g.lineWidth = 2; g.strokeRect(r.x * z + 1, r.y * z + 1, r.w * z - 2, r.h * z - 2);
    };
    if (selector && esHoja(hojaGr)) {
      selector.onclick = ev => {
        const rc = selector.getBoundingClientRect(), z = selector.width / hojaGr.imagen.w, px = (ev.clientX - rc.left) * selector.width / rc.width / z, py = (ev.clientY - rc.top) * selector.height / rc.height / z;
        const tx = limitar(Math.floor((px - hojaGr.margen) / (hojaGr.tesela.w + hojaGr.separacion)), 0, columnasDeHoja(hojaGr) - 1), ty = limitar(Math.floor((py - hojaGr.margen) / (hojaGr.tesela.h + hojaGr.separacion)), 0, filasDeHoja(hojaGr) - 1);
        mod(() => { gr.tesela = ty * columnasDeHoja(hojaGr) + tx; });
      };
      c.append(el("div", { className: "caja-teselas" }, selector)); pintarSelectorDeGrafico();
    }
    c.append(titulo("COMPORTAMIENTO"), el("div", { className: "campos una" },
      ls(tr("Disparador"), pg.disparador, DISPARADORES.map(d => [d[0], tr(d[1])] as [string, string]), v => { pg.disparador = v as "accion"; }, { id: "paginaDisparador" }),
      ls(tr("Prioridad"), pg.prioridad, [["debajo", tr("Debajo del jugador")], ["igual", tr("A la altura del jugador")], ["encima", tr("Encima del jugador")]], v => { pg.prioridad = v as "igual"; }, { id: "paginaPrioridad" }),
      ls(tr("Mira hacia"), pg.direccion, opDirecciones(), v => { pg.direccion = v; }, { id: "paginaDireccion" }),
      ls(tr("Movimiento"), pg.movimiento.tipo, [["fijo", tr("Fijo")], ["aleatorio", tr("Aleatorio")], ["acercarse", tr("Hacia el jugador")], ["ruta", tr("Ruta propia")]], v => { pg.movimiento.tipo = v as "fijo"; }, { id: "paginaMovimiento" }),
      nm(tr("Velocidad (1–6)"), pg.movimiento.velocidad, v => { pg.movimiento.velocidad = limitar(Math.round(v), 1, 6); }, { id: "paginaVelocidad", min: 1, max: 6 })));
    if (pg.movimiento.tipo === "ruta") c.append(aviso(tr("La ruta se repite sin fin.")), editorDePasos(pg.movimiento.ruta, "rutaPagina"));
    return c;
  };

  // ---- Columna de la lista de comandos ----
  const seleccionar = (ruta: Ruta, i: number): void => { ed.ruta = ruta.slice(); ed.indice = i; ed.eligiendo = false; pintarEditor(); };
  const columnaLista = (): HTMLElement => {
    const c = el("section", { className: "ev-col ev-lista" }), lista = el("div", { className: "comandos", id: "listaComandos" }), p = P(), sel = clave(ed.ruta, ed.indice);
    const filas = (cmds: Comando[], ruta: Ruta, nivel: number): void => {
      cmds.forEach((cmd, i) => {
        const k = clave(ruta, i), grupo = aId(COMANDOS[cmd.c]?.grupo ?? "otro", "otro");
        lista.append(el("button", { type: "button", className: `comando g-${grupo}${k === sel ? " activo" : ""}`, "data-cmd": k, style: `padding-left:${8 + nivel * 18}px`, onclick: () => seleccionar(ruta, i) }, el("span", { className: "rombo" }, "◆"), el("span", { className: "texto-cmd" }, describirComando(p, cmd))));
        const ramas = ramasDe(cmd);
        for (const r of ramas) { if (r.rotulo) lista.append(el("div", { className: "rotulo-rama", style: `padding-left:${8 + nivel * 18}px` }, `: ${r.rotulo}`)); filas(r.lista, [...ruta, i, ...r.clave], nivel + 1); }
        if (ramas.length) lista.append(el("div", { className: "rotulo-rama", style: `padding-left:${8 + nivel * 18}px` }, `: ${tr(cmd.c === "bucle" ? "Repetir" : "Fin")}`));
      });
      const k = clave(ruta, cmds.length);
      lista.append(el("button", { type: "button", className: `comando hueco${k === sel ? " activo" : ""}`, "data-hueco": k, style: `padding-left:${8 + nivel * 18}px`, title: tr("Doble clic: añadir un comando aquí"), onclick: () => seleccionar(ruta, cmds.length), ondblclick: () => { ed.ruta = ruta.slice(); ed.indice = cmds.length; ed.eligiendo = true; pintarEditor(); } }, el("span", { className: "rombo" }, "◇")));
    };
    filas(raiz() ?? [], [], 0);
    const l = listaSel(), hay = comandoSel() !== undefined;
    const mover = (d: number): void => { const j = ed.indice + d; if (!hay || j < 0 || j >= l.length) return; mod(() => { const [x] = l.splice(ed.indice, 1); l.splice(j, 0, x); ed.indice = j; }); };
    c.append(titulo("COMANDOS", boton("＋ Comando", () => { ed.eligiendo = !ed.eligiendo; pintarEditor(); }, { id: "nuevoComando", className: "principal" }),
      boton("↑", () => mover(-1), { id: "subirComando", title: tr("Subir"), disabled: !hay || ed.indice === 0 }), boton("↓", () => mover(1), { id: "bajarComando", title: tr("Bajar"), disabled: !hay || ed.indice >= l.length - 1 }),
      boton("Copiar", copiarComando, { id: "copiarComando", disabled: !hay }), boton("Pegar", pegarComando, { id: "pegarComando", disabled: !copiado }), boton("Borrar", borrarComando, { id: "borrarComando", disabled: !hay })), lista);
    if (comandoSel()?.c === "texto" && !ed.eligiendo) c.append(lienzoPrevia("previaTexto"));
    return c;
  };
  const copiarComando = (): void => { const cmd = comandoSel(); if (!cmd) return; copiado = clonar(cmd); estado(tr("Comando copiado.")); pintarEditor(); };
  const pegarComando = (): void => { const cp = copiado; if (!cp || !raiz()) return; mod(() => { const l = listaSel(); l.splice(ed.indice, 0, clonar(cp)); }); };
  const borrarComando = (): void => { if (!comandoSel()) return; mod(() => { listaSel().splice(ed.indice, 1); }); };
  const insertarComando = (tipo: string): void => { if (!raiz()) return; mod(() => { const l = listaSel(); l.splice(ed.indice, 0, crearComando(tipo)); ed.eligiendo = false; }); (cuerpo?.querySelector(".ev-form input[type=text], .ev-form textarea") as HTMLElement | null)?.focus(); };

  // ---- Columna del formulario del comando ----
  const refrescarFila = (): void => {
    if (!ed.abierto || !cuerpo) return; const cmd = comandoSel(), fila = cuerpo.querySelector(`[data-cmd="${clave(ed.ruta, ed.indice)}"] .texto-cmd`);
    if (cmd && fila) fila.textContent = describirComando(P(), cmd);
  };
  const refrescarPrevia = (): void => {
    const lienzo = document.getElementById("previaTexto") as HTMLCanvasElement | null, cmd = ed.abierto ? comandoSel() : undefined;
    if (lienzo && cmd && cmd.c === "texto") pintarPreviaDeTexto(lienzo, cad(cmd.texto), cad(cmd.nombre), cad(cmd.retrato));
    const estilo = document.getElementById("previaDialogo") as HTMLCanvasElement | null;
    if (estilo) pintarPreviaDeTexto(estilo, tr("Así se verá el texto de tus personajes.\nSegunda línea de ejemplo."), tr("Nombre"), P().personajes[0]?.id ?? "");
  };
  /** Vista previa de un mensaje con el estilo del proyecto. Los códigos se sustituyen por valores de muestra. */
  const pintarPreviaDeTexto = (lienzo: HTMLCanvasElement, texto: string, nombre: string, retrato: string): void => {
    const p = P(), g = lienzo.getContext("2d") as CanvasRenderingContext2D, muestra = (t: string): string => t.replace(/\\V\[(\d+)\]/gi, "0").replace(/\\N\[(\d+)\]/gi, (_m, n) => fichaDe(p, "actores", Number(n))?.nombre ?? "").replace(/\\G/g, "0").replace(/\\\\/g, "\\");
    g.fillStyle = "#2a2e45"; g.fillRect(0, 0, lienzo.width, lienzo.height); const t = muestra(texto);
    dibujarDialogo(g, p, lienzo.width, lienzo.height, { texto: t, nombre: muestra(nombre), retrato, visibles: t.length });
  };
  const lienzoPrevia = (id: string): HTMLCanvasElement => { const d = { ...ESTILO_DIALOGO, ...comoObj(P().sistema.dialogo) }; return el("canvas", { id, className: "previa-texto", width: limitar(num(comoObj(P().ajustes.pantalla).w, 480), 160, 1920), height: Math.round(num(d.tamano, 10) * 1.4 * 5 + 40) }); };

  const formularioDe = (cmd: Comando): HTMLElement[] => {
    const p = P(), r: HTMLElement[] = [], campos = (...xs: HTMLElement[]): void => { r.push(el("div", { className: "campos una" }, ...xs)); };
    switch (cmd.c) {
      case "texto": {
        const area = el("textarea", { id: "cmdTexto", rows: 4, value: cad(cmd.texto), placeholder: tr("Escribe aquí lo que dice el personaje…") }); area.oninput = () => racha(() => { cmd.texto = area.value; }); area.onblur = () => { enRacha = false; };
        campos(ls(tr("Retrato"), cad(cmd.retrato), [["", tr("(sin retrato)")], ...p.personajes.map(x => [x.id, x.nombre] as [string, string])], v => { cmd.retrato = v; }, { id: "cmdRetrato" }), tx(tr("Nombre"), cad(cmd.nombre), v => { cmd.nombre = v; }, { id: "cmdNombre" }), campo(tr("Texto"), area));
        r.push(aviso(tr("Códigos: \\V[n] escribe la variable n, \\N[n] el nombre del actor n y \\G el oro. Caben cuatro líneas.")), aviso(tr("Debajo de la lista de comandos se ve cómo quedará."))); break;
      }
      case "elecciones": {
        const ops = cmd.opciones as Obj[];
        ops.forEach((o, i) => r.push(el("div", { className: "fila" }, tx(`${tr("Opción")} ${i + 1}`, cad(o.texto), v => { o.texto = v; }, { "data-opcion": String(i) }), el("button", { type: "button", className: "mini", title: tr("Quitar opción"), disabled: ops.length < 2, onclick: () => mod(() => { ops.splice(i, 1); if (num(cmd.cancelar) >= ops.length) cmd.cancelar = -1; }) }, "✕"))));
        r.push(el("div", { className: "fila" }, boton("＋ Opción", () => mod(() => { ops.push({ texto: `${tr("Opción")} ${ops.length + 1}`, comandos: [] }); }), { id: "nuevaOpcion", disabled: ops.length >= 6 })));
        campos(ls(tr("Al cancelar"), String(num(cmd.cancelar, -1)), [["-1", tr("No se puede cancelar")], ...ops.map((o, i) => [String(i), `${tr("Elige")} «${cad(o.texto)}»`] as [string, string])], v => { cmd.cancelar = Number(v); }, { id: "cmdCancelar" }));
        r.push(aviso(tr("Si justo antes hay un «Mostrar texto», las elecciones aparecen sobre ese texto."))); break;
      }
      case "numero": campos(ls(tr("Guardar en la variable"), String(num(cmd.variable, 1)), opVariables(num(cmd.variable)), v => { cmd.variable = Number(v); }, { id: "cmdVariable" }), nm(tr("Cifras"), num(cmd.cifras, 3), v => { cmd.cifras = limitar(Math.round(v), 1, 8); }, { id: "cmdCifras", min: 1, max: 8 })); break;
      case "comentario": campos(tx(tr("Texto"), cad(cmd.texto), v => { cmd.texto = v; }, { id: "cmdComentario" })); r.push(aviso(tr("Los comentarios no hacen nada en el juego: son notas para ti."))); break;
      case "si": {
        const co = comoObj(cmd.cond), tipo = cad(co.tipo, "interruptor"), OPS: [string, string][] = [["==", "="], ["!=", "≠"], [">=", "≥"], ["<=", "≤"], [">", ">"], ["<", "<"]];
        const xs: HTMLElement[] = [ls(tr("Si"), tipo, [["interruptor", tr("Interruptor")], ["variable", tr("Variable")], ["local", tr("Interruptor local")], ["objeto", tr("Tiene el objeto")], ["actor", tr("Está en el grupo")], ["oro", tr("Oro")], ["temporizador", tr("Temporizador")], ["tecla", tr("Tecla pulsada")]], v => { cmd.cond = v === "variable" ? { tipo: v, id: 1, op: "==", valor: 0 } : v === "local" ? { tipo: v, letra: "A", valor: true } : v === "objeto" ? { tipo: v, id: fichasDe(p, "objetos")[0]?.id ?? 1 } : v === "actor" ? { tipo: v, id: fichasDe(p, "actores")[0]?.id ?? 1 } : v === "oro" ? { tipo: v, op: ">=", valor: 0 } : { tipo: "interruptor", id: 1, valor: true }; }, { id: "condTipo" })];
        if (tipo === "variable") xs.push(ls(tr("Variable"), String(num(co.id, 1)), opVariables(num(co.id)), v => { co.id = Number(v); }, { id: "condId" }), ls(tr("Comparación"), cad(co.op, "=="), OPS, v => { co.op = v; }, { id: "condOp" }), nm(tr("Valor"), num(co.valor), v => { co.valor = Math.round(v); }, { id: "condNumero" }));
        else if (tipo === "local") xs.push(ls(tr("Letra"), cad(co.letra, "A"), ["A", "B", "C", "D"].map(x => [x, x] as [string, string]), v => { co.letra = v; }, { id: "condLetra" }), ls(tr("Está en"), co.valor === false ? "0" : "1", SI_NO(), v => { co.valor = v === "1"; }, { id: "condSiNo" }));
        else if (tipo === "objeto" || tipo === "actor") xs.push(ls(tr(tipo === "objeto" ? "Objeto" : "Actor"), String(num(co.id, 1)), opFichas(tipo === "objeto" ? "objetos" : "actores"), v => { co.id = Number(v); }, { id: "condId" }));
        else if (tipo === "oro") xs.push(ls(tr("Comparación"), cad(co.op, ">="), OPS, v => { co.op = v; }, { id: "condOp" }), nm(tr("Valor"), num(co.valor), v => { co.valor = Math.round(v); }, { id: "condNumero" }));
        else if (tipo === "temporizador") xs.push(ls(tr("Comparación"), cad(co.op, "<="), OPS, v => { co.op = v; }, { id: "condOp" }), nm(tr("Segundos"), num(co.valor), v => { co.valor = Math.max(0, Math.round(v)); }, { id: "condNumero", min: 0 }));
        else if (tipo === "tecla") xs.push(ls(tr("Tecla"), cad(co.tecla, "ok"), TECLAS_DE_CONDICION.map(t => [t[0], tr(t[1])] as [string, string]), v => { co.tecla = v; }, { id: "condTecla" }));
        else xs.push(ls(tr("Interruptor"), String(num(co.id, 1)), opInterruptores(num(co.id)), v => { co.id = Number(v); }, { id: "condId" }), ls(tr("Está en"), co.valor === false ? "0" : "1", SI_NO(), v => { co.valor = v === "1"; }, { id: "condSiNo" }));
        campos(...xs); r.push(cs(tr("Con rama «si no»"), Array.isArray(cmd.sino), v => { cmd.sino = v ? [] : null; }, { id: "conSino" })); break;
      }
      case "bucle": r.push(aviso(tr("Repite los comandos de dentro hasta que uno sea «Salir del bucle»."))); break;
      case "salir_bucle": r.push(aviso(tr("Sigue por el comando que hay después del bucle."))); break;
      case "borrar_evento": r.push(aviso(tr("El evento desaparece hasta que el jugador salga del mapa y vuelva. Para quitarlo del todo, usa un interruptor local y una página vacía."))); break;
      case "etiqueta": case "saltar": campos(tx(tr("Nombre de la etiqueta"), cad(cmd.nombre), v => { cmd.nombre = v; }, { id: "cmdEtiqueta" })); break;
      case "evento_comun": { const evs = eventosComunesDe(p); if (evs.length) campos(ls(tr("Evento común"), String(num(cmd.id, 1)), evs.map(e => [String(e.id), e.nombre] as [string, string]), v => { cmd.id = Number(v); }, { id: "cmdComun" })); else r.push(aviso(tr("Todavía no hay eventos comunes. Créalos en el módulo Eventos."))); break; }
      case "esperar": campos(nm(tr("Fotogramas"), num(cmd.fotogramas, 30), v => { cmd.fotogramas = Math.max(0, Math.round(v)); }, { id: "cmdFotogramas", min: 0 })); r.push(aviso(tr("60 fotogramas son un segundo."))); break;
      case "interruptor": campos(ls(tr("Interruptor"), String(num(cmd.id, 1)), opInterruptores(num(cmd.id)), v => { cmd.id = Number(v); }, { id: "cmdId" }), ls(tr("Poner en"), cmd.valor === "alternar" ? "alternar" : cmd.valor === false ? "0" : "1", [...SI_NO(), ["alternar", tr("alternar")]], v => { cmd.valor = v === "alternar" ? v : v === "1"; }, { id: "cmdValor" })); break;
      case "variable": {
        const o = comoObj(cmd.operando), tipo = cad(o.tipo, "numero");
        const xs = [ls(tr("Variable"), String(num(cmd.id, 1)), opVariables(num(cmd.id)), v => { cmd.id = Number(v); }, { id: "cmdId" }),
          ls(tr("Operación"), cad(cmd.op, "="), [["=", tr("Poner")], ["+", tr("Sumar")], ["-", tr("Restar")], ["*", tr("Multiplicar")], ["/", tr("Dividir")], ["%", tr("Resto")]], v => { cmd.op = v; }, { id: "cmdOp" }),
          ls(tr("Con"), tipo, [["numero", tr("Un número")], ["variable", tr("Otra variable")], ["azar", tr("Un número al azar")], ["oro", tr("El oro del grupo")], ["objeto", tr("La cantidad de un objeto")]], v => { cmd.operando = v === "variable" ? { tipo: v, id: 1 } : v === "azar" ? { tipo: v, min: 1, max: 6 } : v === "oro" ? { tipo: v } : v === "objeto" ? { tipo: v, id: fichasDe(p, "objetos")[0]?.id ?? 1 } : { tipo: "numero", valor: 0 }; }, { id: "cmdOperando" })];
        if (tipo === "variable") xs.push(ls(tr("Otra variable"), String(num(o.id, 1)), opVariables(num(o.id)), v => { o.id = Number(v); }, { id: "cmdOtra" }));
        else if (tipo === "azar") xs.push(nm(tr("Mínimo"), num(o.min), v => { o.min = Math.round(v); }, { id: "cmdMin" }), nm(tr("Máximo"), num(o.max), v => { o.max = Math.round(v); }, { id: "cmdMax" }));
        else if (tipo === "objeto") xs.push(ls(tr("Objeto"), String(num(o.id, 1)), opFichas("objetos"), v => { o.id = Number(v); }, { id: "cmdOtra" }));
        else if (tipo === "numero") xs.push(nm(tr("Valor"), num(o.valor), v => { o.valor = Math.round(v); }, { id: "cmdNumero" }));
        campos(...xs); break;
      }
      case "local": campos(ls(tr("Letra"), cad(cmd.letra, "A"), ["A", "B", "C", "D"].map(x => [x, x] as [string, string]), v => { cmd.letra = v; }, { id: "cmdLetra" }), ls(tr("Poner en"), cmd.valor === false ? "0" : "1", SI_NO(), v => { cmd.valor = v === "1"; }, { id: "cmdValor" }));
        if (ed.tipo === "comun") r.push(aviso(tr("Los interruptores locales pertenecen al evento del mapa que llama a este evento común."))); break;
      case "oro": campos(nm(tr("Cantidad (negativa para quitar)"), num(cmd.cantidad), v => { cmd.cantidad = Math.round(v); }, { id: "cmdCantidad" })); break;
      case "objeto": case "equipo": { const l: ListaDatos = cmd.c === "objeto" ? "objetos" : "equipo"; if (!fichasDe(p, l).length) r.push(aviso(tr("La base de datos no tiene fichas de este tipo todavía."))); campos(ls(tr(cmd.c === "objeto" ? "Objeto" : "Arma o armadura"), String(num(cmd.id, 1)), opFichas(l), v => { cmd.id = Number(v); }, { id: "cmdId" }), nm(tr("Cantidad (negativa para quitar)"), num(cmd.cantidad, 1), v => { cmd.cantidad = Math.round(v); }, { id: "cmdCantidad" })); break; }
      case "grupo": campos(ls(tr("Actor"), String(num(cmd.actor, 1)), opFichas("actores"), v => { cmd.actor = Number(v); }, { id: "cmdActor" }), ls(tr("Acción"), cad(cmd.accion, "anadir"), [["anadir", tr("Entra en el grupo")], ["quitar", tr("Sale del grupo")]], v => { cmd.accion = v; }, { id: "cmdAccion" })); break;
      case "experiencia": case "nivel": campos(ls(tr("Actor"), String(num(cmd.actor)), [["0", tr("todo el grupo")], ...opFichas("actores")], v => { cmd.actor = Number(v); }, { id: "cmdActor" }), nm(tr("Cantidad (negativa para quitar)"), num(cmd.cantidad), v => { cmd.cantidad = Math.round(v); }, { id: "cmdCantidad" })); break;
      case "teletransporte": {
        const ms = mapasDe(p), m = ms.find(x => x.id === cmd.mapa);
        campos(ls(tr("Mapa"), cad(cmd.mapa), [["", "—"], ...ms.map(x => [x.id, x.nombre] as [string, string])], v => { cmd.mapa = v; cmd.x = 0; cmd.y = 0; }, { id: "cmdMapa" }),
          nm("X", num(cmd.x), v => { cmd.x = limitar(Math.round(v), 0, (m?.ancho ?? 1) - 1); }, { id: "cmdX", min: 0, max: (m?.ancho ?? 1) - 1 }), nm("Y", num(cmd.y), v => { cmd.y = limitar(Math.round(v), 0, (m?.alto ?? 1) - 1); }, { id: "cmdY", min: 0, max: (m?.alto ?? 1) - 1 }),
          ls(tr("Al llegar mira hacia"), cad(cmd.direccion), [["", tr("(como estaba)")], ...opDirecciones()], v => { cmd.direccion = v; }, { id: "cmdDireccion" }));
        r.push(cs(tr("Con fundido a negro"), cmd.fundido !== false, v => { cmd.fundido = v; }, { id: "cmdFundido" }));
        if (m) r.push(aviso(`${m.nombre}: ${m.ancho} × ${m.alto} ${tr("casillas")}`)); break;
      }
      case "ruta": campos(ls(tr("Quién se mueve"), String(cmd.objetivo), opObjetivo(), v => { cmd.objetivo = aObjetivo(v); }, { id: "cmdObjetivo" })); r.push(editorDePasos(cmd.pasos as string[], "rutaComando"), cs(tr("Esperar a que termine"), cmd.esperar !== false, v => { cmd.esperar = v; }, { id: "cmdEsperar" })); break;
      case "animacion": campos(ls(tr("Quién"), String(cmd.objetivo), opObjetivo(), v => { cmd.objetivo = aObjetivo(v); }, { id: "cmdObjetivo" }), ls(tr("Animación"), cad(cmd.movimiento, "ataque"), Object.entries(NOMBRES_MOVIMIENTO).map(([k, v]) => [k, tr(v)] as [string, string]), v => { cmd.movimiento = v; }, { id: "cmdMovimiento" }));
        r.push(cs(tr("Esperar a que termine"), cmd.esperar !== false, v => { cmd.esperar = v; }, { id: "cmdEsperar" }), aviso(tr("Solo se ve si el gráfico es un personaje del Taller que tenga esa animación."))); break;
      case "tinte": { const color = el("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cad(cmd.color)) ? cad(cmd.color) : "#000000", id: "cmdColor" }); color.onchange = () => mod(() => { cmd.color = color.value; });
        campos(campo(tr("Color"), color), nm(tr("Fuerza %"), Math.round(num(cmd.fuerza) * 100), v => { cmd.fuerza = limitar(v, 0, 100) / 100; }, { id: "cmdFuerza", min: 0, max: 100 }), nm(tr("Fotogramas"), num(cmd.fotogramas, 30), v => { cmd.fotogramas = Math.max(1, Math.round(v)); }, { id: "cmdFotogramas", min: 1 })); r.push(aviso(tr("Con fuerza 0 se quita el tinte."))); break; }
      case "fundido": campos(ls(tr("Tipo"), cad(cmd.tipo, "salir"), [["salir", tr("a negro")], ["entrar", tr("volver a mostrar")]], v => { cmd.tipo = v; }, { id: "cmdTipo" }), nm(tr("Fotogramas"), num(cmd.fotogramas, 30), v => { cmd.fotogramas = Math.max(1, Math.round(v)); }, { id: "cmdFotogramas", min: 1 })); break;
      case "sonido": case "musica": {
        const audios = Object.entries(comoObj(p.audio)).map(([k, v]) => [k, cad(comoObj(v).nombre, k)] as [string, string]);
        campos(ls(tr("Archivo"), cad(cmd.archivo), [["", tr(cmd.c === "musica" ? "(parar)" : "(ninguno)")], ...audios], v => { cmd.archivo = v; }, { id: "cmdArchivo" }), nm(tr("Volumen %"), num(cmd.volumen, 80), v => { cmd.volumen = limitar(Math.round(v), 0, 100); }, { id: "cmdVolumen", min: 0, max: 100 }));
        if (!audios.length) r.push(aviso(tr("El proyecto no tiene sonidos. Añádelos en el módulo Eventos, sección Sonido."))); break;
      }
      case "tienda": {
        const arts = cmd.articulos as Obj[], todas: [string, string][] = [...fichasDe(p, "objetos").map(f => [`objetos:${f.id}`, f.nombre] as [string, string]), ...fichasDe(p, "equipo").map(f => [`equipo:${f.id}`, f.nombre] as [string, string])];
        arts.forEach((a, i) => r.push(el("div", { className: "fila" }, ls(`${tr("Artículo")} ${i + 1}`, `${a.lista === "equipo" ? "equipo" : "objetos"}:${num(a.id)}`, todas, v => { const [l, id] = v.split(":"); a.lista = l; a.id = Number(id); }, { "data-articulo": String(i) }), el("small", null, `${num(fichaDe(p, a.lista === "equipo" ? "equipo" : "objetos", a.id)?.precio)} ${tr("de oro")}`), el("button", { type: "button", className: "mini", title: tr("Quitar artículo"), onclick: () => mod(() => { arts.splice(i, 1); }) }, "✕"))));
        r.push(el("div", { className: "fila" }, boton("＋ Artículo", () => { const libre = todas.find(t => !arts.some(a => `${a.lista === "equipo" ? "equipo" : "objetos"}:${num(a.id)}` === t[0])) ?? todas[0]; if (!libre) { estado(tr("La base de datos no tiene objetos ni equipo.")); return; } mod(() => { const [l, id] = libre[0].split(":"); arts.push({ lista: l, id: Number(id) }); }); }, { id: "nuevoArticulo" })), aviso(tr("El precio es el de cada ficha de la base de datos. Al vender se paga la mitad."))); break;
      }
      case "combate": campos(ls(tr("Grupo de enemigos"), String(num(cmd.grupo, 1)), opFichas("grupos"), v => { cmd.grupo = Number(v); }, { id: "cmdGrupo" })); r.push(cs(tr("Se puede huir"), cmd.huir !== false, v => { cmd.huir = v; }, { id: "cmdHuir" }), cs(tr("Fin de la partida al perder"), cmd.finAlPerder === true, v => { cmd.finAlPerder = v; }, { id: "cmdFinAlPerder" }), aviso(tr("Combate lateral por turnos. Al terminar, el evento sigue por la rama de ganar, huir o perder; con «fin de la partida al perder», perder lleva a la pantalla de fin del juego."))); break;
      case "temblor": campos(nm(tr("Fuerza (1–9)"), num(cmd.fuerza, 5), v => { cmd.fuerza = limitar(Math.round(v), 1, 9); }, { id: "cmdFuerza", min: 1, max: 9 }), nm(tr("Velocidad (1–9)"), num(cmd.velocidad, 5), v => { cmd.velocidad = limitar(Math.round(v), 1, 9); }, { id: "cmdVelocidadTemblor", min: 1, max: 9 }), nm(tr("Fotogramas"), num(cmd.fotogramas, 30), v => { cmd.fotogramas = Math.max(1, Math.round(v)); }, { id: "cmdFotogramas", min: 1 })); r.push(cs(tr("Esperar a que termine"), cmd.esperar !== false, v => { cmd.esperar = v; }, { id: "cmdEsperar" })); break;
      case "clima": campos(ls(tr("Clima"), cad(cmd.tipo, "lluvia"), Object.entries(NOMBRES_CLIMA).map(([k, v]) => [k, tr(v)] as [string, string]), v => { cmd.tipo = v; }, { id: "cmdClima" }), nm(tr("Fuerza (1–9)"), num(cmd.fuerza, 5), v => { cmd.fuerza = limitar(Math.round(v), 1, 9); }, { id: "cmdFuerza", min: 1, max: 9 })); r.push(aviso(tr("El clima sigue hasta que otro comando lo cambie; se guarda con la partida."))); break;
      case "mostrar_imagen": {
        const imgs = Object.entries(comoObj(p.imagenes)).map(([k, v]) => [k, cad(comoObj(v).nombre, k)] as [string, string]);
        campos(nm(tr("Número (1–20)"), num(cmd.n, 1), v => { cmd.n = limitar(Math.round(v), 1, 20); }, { id: "cmdN", min: 1, max: 20 }), ls(tr("Imagen"), cad(cmd.imagen), [["", tr("(ninguna)")], ...imgs], v => { cmd.imagen = v; }, { id: "cmdImagen" }),
          ls(tr("Origen"), cad(cmd.origen, "esquina"), [["esquina", tr("Esquina superior izquierda")], ["centro", tr("Centro de la pantalla")]], v => { cmd.origen = v; }, { id: "cmdOrigen" }), nm("X", num(cmd.x), v => { cmd.x = Math.round(v); }, { id: "cmdX" }), nm("Y", num(cmd.y), v => { cmd.y = Math.round(v); }, { id: "cmdY" }),
          nm(tr("Opacidad %"), num(cmd.opacidad, 100), v => { cmd.opacidad = limitar(Math.round(v), 0, 100); }, { id: "cmdOpacidad", min: 0, max: 100 }), nm(tr("Escala %"), num(cmd.escala, 100), v => { cmd.escala = limitar(Math.round(v), 1, 2000); }, { id: "cmdEscala", min: 1 }));
        r.push(aviso(tr(imgs.length ? "Las imágenes con número más alto se dibujan encima. Se borran al cambiar de mapa." : "El proyecto no tiene imágenes. Añádelas en el módulo Eventos, sección Imágenes."))); break;
      }
      case "borrar_imagen": campos(nm(tr("Número (0 = todas)"), num(cmd.n), v => { cmd.n = limitar(Math.round(v), 0, 20); }, { id: "cmdN", min: 0, max: 20 })); break;
      case "temporizador": campos(ls(tr("Acción"), cad(cmd.accion, "iniciar"), [["iniciar", tr("Iniciar la cuenta atrás")], ["parar", tr("Parar")]], v => { cmd.accion = v; }, { id: "cmdAccion" }), ...(cmd.accion === "parar" ? [] : [nm(tr("Segundos"), num(cmd.segundos, 60), v => { cmd.segundos = Math.max(1, Math.round(v)); }, { id: "cmdSegundos", min: 1 })])); r.push(aviso(tr("El temporizador se ve arriba a la derecha. Las páginas y las ramas condicionales pueden mirar cuántos segundos le quedan."))); break;
      case "recuperar": campos(ls(tr("Actor"), String(num(cmd.actor)), [["0", tr("todo el grupo")], ...opFichas("actores")], v => { cmd.actor = Number(v); }, { id: "cmdActor" })); r.push(aviso(tr("Recupera toda la vida y la magia y quita los estados, también a los caídos."))); break;
      case "estado": case "vida": {
        // A quién: en una página de tropa, a un enemigo del grupo o a un actor; en un evento del mapa, solo al grupo.
        const enTropa = ed.tipo === "tropa", miembros = enTropa ? (Array.isArray(tropaEd()?.miembros) ? tropaEd()?.miembros as Obj[] : []) : [];
        if (!enTropa && cmd.objetivo === "enemigo") cmd.objetivo = "actor";
        campos(...(enTropa ? [ls(tr("A quién"), cad(cmd.objetivo, "actor"), [["actor", tr("Un actor o todo el grupo")], ["enemigo", tr("Un enemigo o todos")]], v => { cmd.objetivo = v; }, { id: "cmdObjetivo" })] : []),
          cmd.objetivo === "enemigo" ? ls(tr("Enemigo"), String(num(cmd.enemigo)), [["0", tr("todos los enemigos")], ...miembros.map((m, i) => [String(i + 1), `${i + 1}. ${fichaDe(p, "enemigos", m.enemigo)?.nombre ?? "?"}`] as [string, string])], v => { cmd.enemigo = Number(v); }, { id: "cmdEnemigo" })
            : ls(tr("Actor"), String(num(cmd.actor)), [["0", tr("todo el grupo")], ...opFichas("actores")], v => { cmd.actor = Number(v); }, { id: "cmdActor" }),
          ...(cmd.c === "estado" ? [ls(tr("Acción"), cad(cmd.accion, "poner"), [["poner", tr("Poner")], ["quitar", tr("Quitar")]], v => { cmd.accion = v; }, { id: "cmdAccion" }), ls(tr("Estado"), String(num(cmd.id, 1)), opFichas("estados"), v => { cmd.id = Number(v); }, { id: "cmdEstado" })]
            : [nm(tr("Cantidad (negativa para quitar)"), num(cmd.cantidad), v => { cmd.cantidad = Math.round(v); }, { id: "cmdCantidad" }), cs(tr("Puede caer (llegar a 0)"), cmd.morir === true, v => { cmd.morir = v; }, { id: "cmdMorir" })]));
        if (cmd.c === "estado" && !fichasDe(p, "estados").length) r.push(aviso(tr("La base de datos no tiene fichas de este tipo todavía.")));
        break;
      }
      case "invocar": campos(ls(tr("Enemigo"), String(num(cmd.enemigo, 1)), opFichas("enemigos"), v => { cmd.enemigo = Number(v); }, { id: "cmdEnemigo" })); r.push(aviso(tr("El enemigo entra en el combate en un sitio libre de la formación. En RPG Maker se exporta como un miembro oculto del grupo que aparece."))); break;
      case "fin_combate": campos(ls(tr("Resultado"), cad(cmd.resultado, "huir"), [["ganar", tr("Victoria (con su experiencia y su botín)")], ["huir", tr("Huida")], ["perder", tr("Derrota")]], v => { cmd.resultado = v; }, { id: "cmdResultado" })); r.push(aviso(tr("El evento que lanzó el combate sigue por la rama de ganar, huir o perder. Lo que haya detrás en esta página ya no se ejecuta."))); break;
      default: break;
    }
    return r;
  };
  const columnaForm = (): HTMLElement => {
    const c = el("section", { className: "ev-col ev-form", id: "formComando" });
    if (ed.eligiendo) {
      c.append(titulo("AÑADIR COMANDO", boton("Cancelar", () => { ed.eligiendo = false; pintarEditor(); }, { id: "cancelarComando" })));
      const grupos = new Map<string, HTMLElement>();
      // En una página de tropa no se ofrece lo que solo vale en el mapa; en un evento del mapa, lo que solo vale en combate.
      for (const [k, d] of Object.entries(COMANDOS)) { if (ed.tipo === "tropa" ? SOLO_MAPA.has(k) : SOLO_COMBATE.has(k)) continue; let caja = grupos.get(d.grupo); if (!caja) { caja = el("div", { className: "grupo-comandos" }, el("h4", null, tr(d.grupo))); grupos.set(d.grupo, caja); c.append(caja); } caja.append(el("button", { type: "button", className: `g-${aId(d.grupo, "otro")}`, "data-nuevo": k, onclick: () => insertarComando(k) }, tr(d.nombre))); }
      return c;
    }
    const cmd = comandoSel();
    if (!cmd) { c.append(titulo("COMANDO"), aviso(tr("Elige un comando de la lista para cambiarlo, o pulsa «＋ Comando» para añadir uno donde está el rombo marcado."))); return c; }
    c.append(titulo(COMANDOS[cmd.c]?.nombre ?? cmd.c), ...formularioDe(cmd));
    return c;
  };

  // ---- El diálogo ----
  export const editorDeEventosAbierto = (): boolean => ed.abierto && !!cuerpo && cuerpo.isConnected;
  const pintarEditor = (): void => {
    if (!cuerpo) return; enRacha = false;
    if (!(ed.tipo === "comun" ? comunEd() : ed.tipo === "tropa" ? tropaEd() : eventoEd())) { cerrarEditorDeEventos(); return; }
    if (ed.tipo === "mapa" && !paginasDe(eventoEd() as EventoMapa).length) paginasDe(eventoEd() as EventoMapa).push(crearPagina());
    const viejos = [...cuerpo.querySelectorAll<HTMLElement>(".ev-col, .comandos")].map(e => e.scrollTop);
    vaciar(cuerpo).append(columnaPagina(), columnaLista(), columnaForm());
    [...cuerpo.querySelectorAll<HTMLElement>(".ev-col, .comandos")].forEach((e, i) => { e.scrollTop = viejos[i] ?? 0; });
    refrescarPrevia();
  };
  /** Repinta el editor si está abierto (tras deshacer o rehacer). */
  export const repintarEditorDeEventos = (): void => { if (editorDeEventosAbierto()) pintarEditor(); };
  export const cerrarEditorDeEventos = (): void => { ed.abierto = false; cuerpo = null; cerrarDialogo(); pintarTodo(); };
  const abrir = (tituloTexto: string): void => {
    ed.abierto = true; ed.pagina = 0; ed.ruta = []; ed.indice = 0; ed.eligiendo = false;
    cuerpo = el("div", { className: "editor-eventos", id: "editorEventos" });
    abrirDialogo(tituloTexto, cuerpo, [el("span", { className: "nota" }, tr("Ctrl+Z deshace · Supr borra el comando · Ctrl+C y Ctrl+V copian y pegan")), boton("Aceptar", cerrarEditorDeEventos, { id: "aceptarEvento", className: "principal" })], "ancha ventana-eventos");
    $("cerrarDialogo").onclick = cerrarEditorDeEventos;
    pintarEditor();
  };
  export const abrirEditorDeEvento = (mapa: string, evento: number): void => { ed.tipo = "mapa"; ed.mapa = mapa; ed.evento = evento; if (eventoEd()) abrir("Editar evento"); };
  export const abrirEditorDeComun = (id: number): void => { ed.tipo = "comun"; ed.mapa = mapaActual()?.id ?? ""; ed.evento = id; if (comunEd()) abrir("Editar evento común"); };
  /** Abre el editor con las páginas de evento de un grupo de enemigos (mensajes, estados, invocaciones… a mitad de combate). */
  export const abrirEditorDeTropa = (grupo: number): void => { ed.tipo = "tropa"; ed.mapa = mapaActual()?.id ?? ""; ed.evento = grupo; if (tropaEd()) abrir("Páginas de evento del grupo"); };
  /** Atajos con el editor abierto. Devuelve true si la tecla queda atendida. */
  export const teclaEnEditorDeEventos = (ev: KeyboardEvent, enCampo: boolean): boolean => {
    const ctrl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
    if (ev.key === "Escape") { if (enCampo) (ev.target as HTMLElement).blur(); else if (ed.eligiendo) { ed.eligiendo = false; pintarEditor(); } else cerrarEditorDeEventos(); return true; }
    if (enCampo) return true;
    if (ctrl && k === "z") { ev.preventDefault(); if (ev.shiftKey) rehacer(); else deshacer(); pintarEditor(); return true; }
    if (ctrl && k === "y") { ev.preventDefault(); rehacer(); pintarEditor(); return true; }
    if (ctrl && k === "c") { ev.preventDefault(); copiarComando(); return true; }
    if (ctrl && k === "x") { ev.preventDefault(); copiarComando(); borrarComando(); return true; }
    if (ctrl && k === "v") { ev.preventDefault(); pegarComando(); return true; }
    if (ev.key === "Delete") { ev.preventDefault(); borrarComando(); return true; }
    return true;
  };

  // ---- Módulo «Eventos» ----
  const nombres = (lista: string[], prefijo: string, rotulo: (i: number) => string): HTMLElement => {
    const caja = el("div", { className: "nombres", id: `nombres_${prefijo}` }), n = Math.max(10, Math.ceil((lista.length + 1) / 10) * 10);
    for (let i = 0; i < n; i++) { const inp = el("input", { type: "text", value: lista[i] ?? "", "data-nombre": `${prefijo}${i + 1}`, placeholder: rotulo(i + 1) }); inp.oninput = () => racha(() => { while (lista.length <= i) lista.push(""); lista[i] = inp.value; while (lista.length && !lista[lista.length - 1]) lista.pop(); }); inp.onblur = () => { enRacha = false; }; caja.append(el("label", { className: "campo" }, el("span", null, String(i + 1).padStart(3, "0")), inp)); }
    return caja;
  };
  const anadirSonido = (): void => {
    const inp = el("input", { type: "file", accept: "audio/*,.ogg,.mp3,.wav,.m4a" });
    inp.onchange = () => { const f = inp.files?.[0]; if (!f) return; if (f.size > 8 * 1024 * 1024) { alert(tr("Ese archivo pesa más de 8 MB. El sonido viaja dentro del proyecto: usa uno más pequeño.")); return; } const l = new FileReader(); l.onload = () => { cambiar(() => { const a = comoObj(P().audio); let id = aId(f.name.replace(/\.[^.]+$/, ""), "sonido"), n = 2; const base = id; while (a[id]) id = `${base}_${n++}`; a[id] = { nombre: f.name, datos: String(l.result) }; P().audio = a; }); estado(`${tr("Sonido añadido:")} ${f.name}`); }; l.readAsDataURL(f); };
    inp.click();
  };
  const anadirImagen = (): void => {
    const inp = el("input", { type: "file", accept: "image/*" });
    inp.onchange = () => { const f = inp.files?.[0]; if (!f) return; void leerImagen(f).then(m => cambiar(() => { const imgs = (P().imagenes = comoObj(P().imagenes)) as Obj; const id = idLibre(aId(f.name.replace(/\.[^.]+$/, ""), "imagen"), Object.keys(imgs)); imgs[id] = { nombre: f.name.replace(/\.[^.]+$/, ""), imagen: m }; })).catch(() => alert(tr("No se pudo leer la imagen."))); };
    inp.click();
  };
  let escucha: HTMLAudioElement | null = null;
  export const pintarEventos = (): void => {
    const c = vaciar($("otroModulo")), p = P(); c.className = "otro-modulo modulo-eventos"; enRacha = false;
    // Eventos comunes.
    const comunes = el("div", { className: "lista", id: "eventosComunes" });
    for (const e of eventosComunesDe(p)) comunes.append(el("div", { className: "fila-lista" }, el("button", { type: "button", className: "elemento", "data-comun": String(e.id), onclick: () => abrirEditorDeComun(e.id) }, el("span", null, `${String(e.id).padStart(3, "0")} ${e.nombre}`), el("small", null, `${tr(e.disparador === "automatico" ? "Automático" : e.disparador === "paralelo" ? "Proceso paralelo" : "Solo al llamarlo")} · ${e.comandos.length} ${tr("comandos")}`)),
      el("button", { type: "button", className: "mini", title: tr("Borrar evento común"), "data-borrar-comun": String(e.id), onclick: () => { if (confirm(`${tr("¿Borrar el evento común?")} ${e.nombre}`)) cambiar(() => { p.eventosComunes = p.eventosComunes.filter(x => x !== e); }); } }, "✕")));
    if (!p.eventosComunes.length) comunes.append(el("p", { className: "nota" }, tr("Ninguno todavía. Sirven para no repetir comandos: una posada, un cofre, un saludo…")));
    c.append(el("section", { className: "tarjeta" }, el("h2", null, tr("Eventos comunes")), comunes, el("div", { className: "fila" }, boton("＋ Evento común", () => { let id = 1; while (eventosComunesDe(p).some(e => e.id === id)) id++; cambiar(() => { p.eventosComunes.push({ id, nombre: `${tr("Evento común")} ${id}`, disparador: "ninguno", interruptor: 0, comandos: [] }); }); abrirEditorDeComun(id); }, { id: "nuevoComun", className: "principal" }))));
    // Eventos de los mapas.
    const deMapas = el("div", { className: "lista", id: "eventosDeMapas" });
    for (const m of mapasDe(p)) for (const e of m.eventos) deMapas.append(el("button", { type: "button", className: "elemento", "data-evento-mapa": `${m.id}:${e.id}`, onclick: () => abrirEditorDeEvento(m.id, e.id) }, el("span", null, `${m.nombre} · ${e.nombre}`), el("small", null, `(${e.x}, ${e.y}) · ${paginasDe(e).length} ${tr("páginas")}`)));
    if (!deMapas.children.length) deMapas.append(el("p", { className: "nota" }, tr("Los eventos se crean en el módulo Mapas, con la herramienta Evento.")));
    c.append(el("section", { className: "tarjeta" }, el("h2", null, tr("Eventos de los mapas")), deMapas));
    // Interruptores y variables.
    c.append(el("section", { className: "tarjeta doble" }, el("h2", null, tr("Interruptores y variables")), el("p", { className: "nota" }, tr("Ponles nombre para reconocerlos en los comandos. Un interruptor vale SÍ o NO; una variable guarda un número.")),
      el("div", { className: "dos-columnas" }, el("div", null, el("h4", null, tr("Interruptores")), nombres(p.interruptores, "i", i => `${tr("Interruptor")} ${i}`)), el("div", null, el("h4", null, tr("Variables")), nombres(p.variables, "v", i => `${tr("Variable")} ${i}`)))));
    // Caja de diálogo.
    const d = p.sistema.dialogo = { ...ESTILO_DIALOGO, ...comoObj(p.sistema.dialogo) } as Obj, color = (rotulo: string, k: string): HTMLLabelElement => { const i = el("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cad(d[k])) ? cad(d[k]) : "#000000", id: `dialogo_${k}` }); i.oninput = () => racha(() => { d[k] = i.value; }); i.onblur = () => { enRacha = false; }; return campo(rotulo, i); };
    c.append(el("section", { className: "tarjeta" }, el("h2", null, tr("Caja de diálogo")), el("div", { className: "campos" },
      color(tr("Fondo"), "fondo"), color(tr("Borde"), "borde"), color(tr("Texto"), "texto"),
      campoNumero("Opacidad %", Math.round(num(d.opacidad, 0.92) * 100), v => cambiar(() => { d.opacidad = limitar(v, 20, 100) / 100; }), { id: "dialogo_opacidad", min: 20, max: 100, step: 5 }),
      campoLista("Fuente", cad(d.fuente, "pixel"), [["pixel", tr("De píxel")], ["suave", tr("Suave")]], v => cambiar(() => { d.fuente = v; }), { id: "dialogo_fuente" }),
      campoNumero("Tamaño de letra", num(d.tamano, 10), v => cambiar(() => { d.tamano = limitar(Math.round(v), 6, 32); }), { id: "dialogo_tamano", min: 6, max: 32 }),
      campoNumero("Letras por segundo", num(d.velocidad, 40), v => cambiar(() => { d.velocidad = limitar(Math.round(v), 0, 600); }), { id: "dialogo_velocidad", min: 0, max: 600, step: 10, title: tr("0 = el texto aparece de golpe") }),
      campoLista("Posición", cad(d.posicion, "abajo"), [["abajo", tr("Abajo")], ["centro", tr("Centro")], ["arriba", tr("Arriba")]], v => cambiar(() => { d.posicion = v; }), { id: "dialogo_posicion" }),
      campoLista("Retrato", cad(d.retrato, "izquierda"), [["izquierda", tr("Izquierda")], ["derecha", tr("Derecha")]], v => cambiar(() => { d.retrato = v; }), { id: "dialogo_retrato" })),
      lienzoPrevia("previaDialogo")));
    // Sonido.
    const sonidos = el("div", { className: "lista", id: "sonidos" });
    for (const [k, v] of Object.entries(comoObj(p.audio))) { const a = comoObj(v);
      sonidos.append(el("div", { className: "fila-lista" }, el("span", { className: "elemento" }, el("span", null, cad(a.nombre, k)), el("small", null, `${Math.round(cad(a.datos).length * 0.75 / 1024)} KB`)),
        el("button", { type: "button", className: "mini", title: tr("Escuchar"), onclick: () => { escucha?.pause(); escucha = new Audio(cad(a.datos)); void escucha.play().catch(() => estado(tr("El navegador no pudo reproducir ese archivo."))); } }, "▶"),
        el("button", { type: "button", className: "mini", title: tr("Quitar sonido"), "data-quitar-sonido": k, onclick: () => { const usos = usosEnEventos(p, { tipo: "audio", id: k }); if (!usos.length || confirm(`${tr("¿Quitar el sonido?")} ${cad(a.nombre, k)}\n${tr("Se usa en:")} ${usos.join("; ")}`)) cambiar(() => { const au = comoObj(p.audio); delete au[k]; }); } }, "✕"))); }
    if (!sonidos.children.length) sonidos.append(el("p", { className: "nota" }, tr("Sin sonidos. Añade archivos OGG, MP3 o WAV: se guardan dentro del proyecto.")));
    // Música y sonidos del combate (cada grupo de enemigos puede llevar su propia música).
    const sc = (p.sistema.combate = comoObj(p.sistema.combate)) as Obj, audios: [string, string][] = [["", tr("(ninguno)")], ...Object.entries(comoObj(p.audio)).map(([k, v]) => [k, cad(comoObj(v).nombre, k)] as [string, string])];
    const sonidosCombate = el("div", { className: "campos", id: "sonidosCombate" }, ...Object.entries(NOMBRES_SONIDO_DE_COMBATE).map(([k, t]) => campoLista(t, cad(sc[k]), audios, v => cambiar(() => { if (v) sc[k] = v; else delete sc[k]; }), { id: `combate_${k}` })));
    c.append(el("section", { className: "tarjeta" }, el("h2", null, tr("Sonido")), sonidos, el("div", { className: "fila" }, boton("＋ Sonido", anadirSonido, { id: "nuevoSonido" })), el("h4", null, tr("Combate")), sonidosCombate));
    // Imágenes para «Mostrar imagen».
    const imagenes = el("div", { className: "lista", id: "imagenes" });
    for (const [k, v] of Object.entries(comoObj(p.imagenes))) { const im = comoObj(v), mapa = im.imagen instanceof Mapa ? im.imagen : null;
      imagenes.append(el("div", { className: "fila-lista" }, mapa ? miniatura(mapa, 32, 32) : el("span"), el("span", { className: "elemento" }, el("span", null, cad(im.nombre, k)), el("small", null, mapa ? `${mapa.w} × ${mapa.h}` : "")),
        el("button", { type: "button", className: "mini", title: tr("Quitar imagen"), "data-quitar-imagen": k, onclick: () => { const usos = usosEnEventos(p, { tipo: "imagen", id: k }); if (!usos.length || confirm(`${tr("¿Quitar la imagen?")} ${cad(im.nombre, k)}\n${tr("Se usa en:")} ${usos.join("; ")}`)) cambiar(() => { delete comoObj(p.imagenes)[k]; }); } }, "✕"))); }
    if (!imagenes.children.length) imagenes.append(el("p", { className: "nota" }, tr("Sin imágenes. Añade un PNG para mostrarlo con el comando «Mostrar imagen» (títulos, mapas del mundo, retratos grandes…).")));
    c.append(el("section", { className: "tarjeta" }, el("h2", null, tr("Imágenes")), imagenes, el("div", { className: "fila" }, boton("＋ Imagen", anadirImagen, { id: "nuevaImagen" }))));
    refrescarPrevia();
  };

  // ---- Módulo «Prueba de juego» ----
  /** Casilla libre más cercana al centro de un mapa. */
  const casillaLibre = (m: MapaJuego): { x: number; y: number } => {
    let mejor = { x: 0, y: 0 }, dist = Infinity; const cx = m.ancho / 2, cy = m.alto / 2;
    for (let y = 0; y < m.alto; y++) for (let x = 0; x < m.ancho; x++) if (!m.colision[y * m.ancho + x] && !m.eventos.some(e => e.x === x && e.y === y)) { const d = Math.abs(x - cx) + Math.abs(y - cy); if (d < dist) { dist = d; mejor = { x, y }; } }
    return mejor;
  };
  export const pintarPrueba = (): void => {
    const c = vaciar($("otroModulo")), p = P(), ms = mapasDe(p), ini = inicioDe(p), mi = ms.find(m => m.id === ini.mapa); c.className = "otro-modulo modulo-prueba";
    const tarjeta = el("section", { className: "tarjeta" }, el("h2", null, tr("Prueba de juego")));
    if (!ms.length) tarjeta.append(el("p", { className: "nota", id: "pruebaSinMapas" }, tr("Para jugar hace falta al menos un mapa. Créalo en el módulo Mapas.")));
    else {
      tarjeta.append(el("p", null, mi ? `${tr("El jugador empieza en")} ${mi.nombre} (${ini.x}, ${ini.y}).` : tr("No has fijado el inicio del jugador: empezará en la primera casilla del primer mapa. Fíjalo en Mapas con la herramienta Inicio.")),
        el("div", { className: "fila" }, boton("▶ Jugar desde el inicio", () => { abrirJuego(); }, { id: "jugarInicio", className: "principal" })));
      let elegido = ms[am.mapa] ?? ms[0];
      const jugarAqui = boton("▶ Jugar desde este mapa", () => { const pos = casillaLibre(elegido); abrirJuego({ mapa: elegido.id, x: pos.x, y: pos.y }); }, { id: "jugarMapa" });
      tarjeta.append(el("div", { className: "fila" }, campoLista("Mapa", elegido.id, ms.map(m => [m.id, m.nombre]), v => { elegido = ms.find(m => m.id === v) ?? elegido; }, { id: "pruebaMapa" }), jugarAqui));
      tarjeta.append(el("div", { className: "campos" }, campoNumero("Ampliación de las teselas en el juego", escalaDeMapa(p), v => cambiar(() => { p.ajustes.escalaMapa = limitar(Math.round(v), 1, 4); }), { id: "escalaMapa", min: 1, max: 4, title: tr("Con teselas de 16 px y personajes de 48 px, un 2 deja las proporciones de un RPG clásico") }),
        campoNumero("Ancho de pantalla", num(comoObj(p.ajustes.pantalla).w, 480), v => cambiar(() => { p.ajustes.pantalla = { ...comoObj(p.ajustes.pantalla), w: limitar(Math.round(v), 160, 1920) }; }), { id: "pantallaW", min: 160, max: 1920, step: 16 }),
        campoNumero("Alto de pantalla", num(comoObj(p.ajustes.pantalla).h, 270), v => cambiar(() => { p.ajustes.pantalla = { ...comoObj(p.ajustes.pantalla), h: limitar(Math.round(v), 120, 1080) }; }), { id: "pantallaH", min: 120, max: 1080, step: 9 })));
      if (!fichasDe(p, "actores").length) tarjeta.append(el("p", { className: "nota" }, tr("No hay actores en la base de datos: el jugador no tendrá gráfico ni grupo.")));
    }
    const teclas = el("ul", null, ...["Flechas o WASD: mover al jugador.", "Intro, Espacio o Z: hablar, aceptar y pasar el texto.", "Esc o X: abrir el menú y cancelar.", "F9: consola de depuración (interruptores, variables, teletransporte, atravesar paredes).", "F10: salir de la prueba."].map(t => el("li", null, tr(t))));
    // Partidas de prueba: las cuatro ranuras (por el identificador del proyecto) y la de antes, por nombre.
    const claves = [claveViejaDePartida(p), ...Array.from({ length: RANURAS_DE_GUARDADO }, (_x, i) => i ? `${claveDePartida(p)}_${i + 1}` : claveDePartida(p))];
    let hay = false; try { hay = claves.some(k => localStorage.getItem(k) !== null); } catch { hay = false; }
    c.append(tarjeta, el("section", { className: "tarjeta" }, el("h2", null, tr("Teclas")), teclas, el("p", { className: "nota" }, tr("En pantallas táctiles aparecen una cruceta y dos botones."))),
      el("section", { className: "tarjeta" }, el("h2", null, tr("Partida guardada")), el("p", { className: "nota", id: "estadoPartida" }, tr(hay ? "Hay partidas de prueba guardadas en este navegador. Se cargan desde el menú del juego o desde el título." : "No hay partida guardada. Se guarda desde el menú del juego (Esc).")),
        el("div", { className: "fila" }, boton("Borrar las partidas guardadas", () => { try { for (const k of claves) localStorage.removeItem(k); } catch { /* Sin almacenamiento no hay nada que borrar. */ } pintarPrueba(); }, { id: "borrarPartida", disabled: !hay }))));
  };

  // ---- Módulo «Combate» ----
  let grupoDePrueba = 0;
  export const pintarModuloCombate = (): void => {
    const c = vaciar($("otroModulo")), p = P(), grupos = fichasDe(p, "grupos"); c.className = "otro-modulo modulo-combate";
    const elegido = grupos.find(g => g.id === grupoDePrueba) ?? grupos[0], tarjeta = el("section", { className: "tarjeta" }, el("h2", null, tr("Combate")));
    tarjeta.append(el("p", null, tr("Combate lateral por turnos: el grupo a la derecha y los enemigos a la izquierda. Cada personaje se anima con las plantillas del Taller según el arma que lleve.")));
    if (!mapasDe(p).length || !elegido) tarjeta.append(el("p", { className: "nota", id: "combateSinDatos" }, tr("Para probar un combate hacen falta un mapa y un grupo de enemigos en la Base de datos.")));
    else {
      const lienzo = el("canvas", { id: "previaCombate", width: 480, height: 270, className: "previa-datos formacion" }), g = lienzo.getContext("2d") as CanvasRenderingContext2D;
      g.fillStyle = "#3d6b4a"; g.fillRect(0, 0, 480, 270);
      try { const j = new Juego(p, 1), co = new Combate(j, elegido.id, true, 480, 270); j.ui.combate = co; pintarCombate(g, j, co, 480, 270); } catch { /* Sin mapa no hay vista previa. */ }
      tarjeta.append(el("div", { className: "fila" }, campoLista("Grupo de enemigos", String(elegido.id), grupos.map(x => [String(x.id), x.nombre]), v => { grupoDePrueba = Number(v); pintarModuloCombate(); }, { id: "combateGrupo" }),
        boton("▶ Probar este combate", () => { abrirJuego(undefined, elegido.id); }, { id: "probarCombate", className: "principal" }), boton("Editar el grupo", () => { ad.cat = "grupos"; ad.id = elegido.id; ir({ modulo: "datos" }); }, { id: "editarGrupo" })), lienzo);
    }
    const lista = (titulo: string, puntos: string[]): HTMLElement => el("section", { className: "tarjeta" }, el("h2", null, tr(titulo)), el("ul", null, ...puntos.map(t => el("li", null, tr(t)))));
    c.append(tarjeta, lista("Cómo funciona", ["Cada ronda eliges la orden de cada miembro: atacar, habilidad, objeto, defender o huir. Luego actúan todos por orden de velocidad.", "El daño y la curación salen de la fórmula de cada habilidad u objeto; el ataque básico usa «a.atq * 4 - b.def * 2».", "Defender reduce a la mitad el daño de esa ronda. Los estados duran los turnos de su ficha: pueden cambiar un atributo, quitar vida cada turno o impedir actuar.", "Al ganar se reparten la experiencia, el oro y el botín de los enemigos. El evento sigue por la rama de ganar, huir o perder."]),
      lista("Dónde se edita", ["Enemigos, grupos, fondo de combate, habilidades, objetos y estados: en la Base de datos.", "Un combate se lanza con el comando «Iniciar combate» de un evento.", "Las animaciones (reposo, ataque, habilidad, golpe, muerte, victoria, guardia) son las del Taller de personajes."]));
  };
}
