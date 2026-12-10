// Módulo de base de datos: categorías, listas con búsqueda y fichas editables con vista previa.
namespace Retablo {
  type Categoria = "actores" | "clases" | "habilidades" | "objetos" | "armas" | "armaduras" | "enemigos" | "grupos" | "estados";
  const CATEGORIAS: { id: Categoria; nombre: string; lista: ListaDatos; uno: string }[] = [
    { id: "actores", nombre: "Actores", lista: "actores", uno: "Actor" }, { id: "clases", nombre: "Clases", lista: "clases", uno: "Clase" }, { id: "habilidades", nombre: "Habilidades", lista: "habilidades", uno: "Habilidad" },
    { id: "objetos", nombre: "Objetos", lista: "objetos", uno: "Objeto" }, { id: "armas", nombre: "Armas", lista: "equipo", uno: "Arma" }, { id: "armaduras", nombre: "Armaduras", lista: "equipo", uno: "Armadura" },
    { id: "enemigos", nombre: "Enemigos", lista: "enemigos", uno: "Enemigo" }, { id: "grupos", nombre: "Grupos de enemigos", lista: "grupos", uno: "Grupo" }, { id: "estados", nombre: "Estados", lista: "estados", uno: "Estado" }
  ];
  export const ad = { cat: "actores" as Categoria, id: 0, buscar: "", actorPrevia: 0, movimiento: "ataque", enemigoPrueba: 0, escalaGrafica: "propia" as "propia" | "comun" | "clases", atributoGrafica: "pv" };
  const catActual = (): typeof CATEGORIAS[number] => CATEGORIAS.find(c => c.id === ad.cat) ?? CATEGORIAS[0];
  const deCategoria = (c: typeof CATEGORIAS[number]): Ficha[] => fichasDe(app.proyecto, c.lista).filter(f => c.lista !== "equipo" || (c.id === "armas" ? f.tipo === "arma" : f.tipo !== "arma"));
  const fichaActual = (): Ficha | undefined => deCategoria(catActual()).find(f => f.id === ad.id);
  const OBJETIVOS: [string, string][] = [["enemigo", "Un enemigo"], ["enemigos", "Todos los enemigos"], ["aliado", "Un aliado"], ["aliados", "Todos los aliados"], ["usuario", "Quien la usa"]];
  const TIPOS_EFECTO: [string, string][] = [["fisico", "Daño físico"], ["magico", "Daño mágico"], ["curacion", "Curación"], ["revivir", "Revivir (a un caído)"], ["apoyo", "Apoyo (sin daño)"]];

  // ---- Vista previa animada ----
  let previa: { mapas: Mapa[]; ms: number[]; bucle: boolean; ancla: { x: number; y: number }; espejo: boolean; medio: number; alto: number } | null = null, inicioPreviaDatos = 0;
  const lienzoTmp = document.createElement("canvas");
  const bucleDePrevia = (ahora: number): void => {
    requestAnimationFrame(bucleDePrevia);
    const c = document.getElementById("previaDatos") as HTMLCanvasElement | null; if (!c || app.modulo !== "datos") return;
    const g = c.getContext("2d") as CanvasRenderingContext2D, W = c.width, H = c.height;
    g.imageSmoothingEnabled = false; const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#27456e"); gr.addColorStop(0.8, "#6f9ccf"); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = "#3d6b4a"; g.fillRect(0, H - 22, W, 22);
    const p = previa; if (!p || !p.mapas.length) return;
    const total = p.ms.reduce((s, x) => s + x, 0) + (p.bucle ? 0 : 500); let t = (ahora - inicioPreviaDatos) % total, i = 0;
    while (i < p.ms.length - 1 && t >= p.ms[i]) { t -= p.ms[i]; i++; }
    const m = p.mapas[i], z = limitar(Math.floor(Math.min((W - 10) / (p.medio * 2), (H - 34) / p.alto)), 1, 4);
    g.save(); if (p.espejo) { g.translate(W, 0); g.scale(-1, 1); }
    g.drawImage(mapaACanvas(m, lienzoTmp), Math.round(W / 2 - p.ancla.x * z), H - 12 - p.ancla.y * z, m.w * z, m.h * z); g.restore();
  };
  let bucleArrancado = false;
  const ponerPrevia = (pj: Personaje | undefined, movimiento: string, arma?: string, espejo = false): void => {
    if (!bucleArrancado) { bucleArrancado = true; requestAnimationFrame(bucleDePrevia); }
    inicioPreviaDatos = performance.now();
    if (!pj) { previa = null; return; }
    const f = fotogramasConArma(pj, movimiento, arma ?? pj.arma);
    // Encuadre: lo que ocupa la animación entera alrededor del ancla.
    let caja: Caja | null = null; for (const m of f.mapas) caja = unirCajas(caja, calcularCaja(m));
    const c = caja ?? { x: 0, y: 0, w: pj.lienzo.w, h: pj.lienzo.h };
    previa = { ...f, ancla: pj.ancla, espejo, medio: Math.max(8, pj.ancla.x - c.x, c.x + c.w - pj.ancla.x), alto: Math.max(8, pj.ancla.y - c.y) };
  };
  const panelPrevia = (tituloTexto: string, ...extra: (Node | null)[]): HTMLElement => el("div", null, titulo(tituloTexto), el("canvas", { id: "previaDatos", width: 232, height: 170, className: "previa-datos" }), ...extra);

  // ---- Campos ----
  const refrescar = (): void => pintarDatos();
  const campoRef = (etiqueta: string, lista: ListaDatos, valor: unknown, poner: (id: number) => void, props: Obj = {}, filtro: (f: Ficha) => boolean = () => true): HTMLLabelElement =>
    campoLista(etiqueta, String(num(valor)), [["0", tr("(ninguno)")], ...fichasDe(app.proyecto, lista).filter(filtro).map(f => [String(f.id), f.nombre] as [string, string])], v => cambiar(() => poner(Number(v))), props);
  const campoPersonaje = (f: Ficha): HTMLLabelElement => campoLista("Personaje del Taller", cad(f.personaje), [["", tr("(ninguno)")], ...app.proyecto.personajes.map(pj => [pj.id, pj.nombre] as [string, string])], v => cambiar(() => { f.personaje = v; }), { id: "fPersonaje" });
  const texto = (f: Ficha, campo: string, etiqueta: string, id: string): HTMLLabelElement => campoTexto(etiqueta, cad(f[campo]), v => cambiar(() => { f[campo] = v; }), { id });
  const numero = (f: Obj, campo: string, etiqueta: string, id: string, min = 0, max = 999999): HTMLLabelElement => campoNumero(etiqueta, num(f[campo]), v => cambiar(() => { f[campo] = limitar(Math.round(v), min, max); }), { id, min, max });
  const lista = (f: Ficha, campo: string, etiqueta: string, opciones: [string, string][], id: string): HTMLLabelElement => campoLista(etiqueta, cad(f[campo], opciones[0][0]), opciones.map(([v, t]) => [v, tr(t)] as [string, string]), v => cambiar(() => { f[campo] = v; }), { id });
  const campoFormula = (f: Ficha): HTMLElement => {
    const p = app.proyecto, error = errorDeFormula(cad(f.formula)), cont = el("div", { className: "campo ancho-total" });
    const input = el("input", { type: "text", value: cad(f.formula), id: "fFormula", className: error ? "mal" : "", spellcheck: false });
    input.onchange = () => cambiar(() => { f.formula = input.value.trim(); });
    cont.append(el("span", null, tr("Fórmula")), input);
    if (error) cont.append(el("small", { className: "error", id: "formulaError" }, tr(error)));
    else {
      const actor = fichaDe(p, "actores", ad.actorPrevia) ?? fichasDe(p, "actores")[0], enemigo = fichaDe(p, "enemigos", ad.enemigoPrueba) ?? fichasDe(p, "enemigos")[0];
      if (actor && enemigo) {
        const a = { ...atributosDeActor(p, actor), nivel: num(actor.nivel, 1) }, b = { ...ceroAtributos(), ...comoObj(enemigo.atributos), nivel: 1 } as Atributos & { nivel: number };
        const aliado = cad(f.objetivo).startsWith("aliad") || f.objetivo === "usuario";
        let r = 0; try { r = calcularEfecto(cad(f.formula), a, aliado ? a : b, () => 0.5); } catch { /* Ya validada arriba. */ }
        cont.append(el("small", { id: "formulaPrueba" }, `${tr("Prueba:")} ${actor.nombre} → ${aliado ? actor.nombre : enemigo.nombre} = ${r}`));
      } else cont.append(el("small", { id: "formulaPrueba" }, tr("Fórmula válida. Crea un actor y un enemigo para ver una prueba.")));
    }
    cont.append(el("small", null, tr("a = quien la usa, b = el objetivo. Campos: pv, pm, atq, def, mag, vel, nivel. Funciones: min, max, abs, suelo, techo, redondear, raiz, limitar, azar.")));
    return cont;
  };
  const ceroAtributos = (): Atributos => ({ pv: 0, pm: 0, atq: 0, def: 0, mag: 0, vel: 0 });
  const tablaAtributos = (a: Atributos, id: string): HTMLElement => { const t = el("div", { className: "atributos", id }); for (const k of ATRIBUTOS) t.append(el("span", null, tr(NOMBRES_ATRIBUTO[k])), el("strong", { "data-atributo": k }, String(a[k]))); return t; };
  const camposBonos = (o: Obj, prefijo: string, max = 9999, min = -999): HTMLElement => { const d = el("div", { className: "campos tres" }); for (const k of ATRIBUTOS) d.append(numero(o, k, NOMBRES_ATRIBUTO[k], `${prefijo}_${k}`, min, max)); return d; };
  const efectoDeEstado = (f: Ficha): HTMLElement[] => [campoRef("Aplica el estado", "estados", f.estado, id => { f.estado = id; }, { id: "fEstado" }), numero(f, "probabilidad", "Probabilidad %", "fProbabilidad", 0, 100)];

  // ---- Fichas ----
  const fichaActor = (f: Ficha, c: HTMLElement, d: HTMLElement): void => {
    const p = app.proyecto, pj = p.personajes.find(x => x.id === f.personaje), arma = tipoDeArmaDeActor(p, f);
    c.append(el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), campoPersonaje(f), campoRef("Clase", "clases", f.clase, id => { f.clase = id; }, { id: "fClase" }), numero(f, "nivel", "Nivel inicial", "fNivel", 1, NIVEL_MAXIMO),
      campoRef("Arma inicial", "equipo", f.arma, id => { f.arma = id; }, { id: "fArma" }, x => x.tipo === "arma"), campoRef("Armadura inicial", "equipo", f.armadura, id => { f.armadura = id; }, { id: "fArmadura" }, x => x.tipo !== "arma")), texto(f, "descripcion", "Descripción", "fDescripcion"));
    c.append(el("h3", null, `${tr("Atributos al nivel")} ${num(f.nivel, 1)}`), tablaAtributos(atributosDeActor(p, f), "atributosActor"));
    const hs = habilidadesDeActor(p, f); c.append(el("h3", null, tr("Habilidades que conoce")), el("p", { className: "nota", id: "habilidadesActor" }, hs.length ? hs.map(h => h.nombre).join(", ") : tr("Ninguna todavía: se aprenden por nivel según la clase.")));
    ponerPrevia(pj, ad.movimiento, arma);
    d.append(panelPrevia("ANIMACIÓN EN COMBATE", campoLista("Movimiento", ad.movimiento, MOVIMIENTOS.map(m => [m, tr(NOMBRES_MOVIMIENTO[m])]), v => { ad.movimiento = v; refrescar(); }, { id: "previaMovimiento" }),
      el("p", { className: "nota", id: "armaDeActor" }, pj ? `${tr("Tipo de arma:")} ${tr(NOMBRES_ARMA[arma] ?? arma)}. ${tr(pj.esqueleto.huesos.length ? "La animación sale de la plantilla de esa arma." : "Este personaje no tiene esqueleto: usa sus propias animaciones.")}` : tr("Elige un personaje del Taller para verlo."))));
  };
  const graficaDeClase = (f: Ficha): HTMLCanvasElement => {
    const c = el("canvas", { id: "graficaClase", width: 232, height: 150, className: "grafica" }), g = c.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = "#0d0b13"; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = "#372d4d"; g.beginPath(); for (let i = 0; i <= 4; i++) { g.moveTo(8, 8 + i * 33); g.lineTo(224, 8 + i * 33); g.moveTo(8 + i * 54, 8); g.lineTo(8 + i * 54, 140); } g.stroke();
    const { series, max } = seriesDeGrafica(app.proyecto, f, ad.escalaGrafica, ad.atributoGrafica);
    for (const x of series) {
      g.strokeStyle = x.color; g.lineWidth = ad.escalaGrafica === "clases" && x.nombre === f.nombre ? 2.5 : 1.5; g.beginPath();
      x.valores.forEach((v, i) => { const px = 8 + i * 216 / (NIVEL_MAXIMO - 1), py = 140 - v / x.max * 128; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke();
    }
    if (ad.escalaGrafica !== "propia") { g.fillStyle = "#c2cad6"; g.font = "10px sans-serif"; g.textBaseline = "top"; g.fillText(String(max), 10, 10); }
    return c;
  };
  /** Controles de la gráfica: escala propia, común o comparar clases (con su atributo) y la leyenda. */
  const controlesDeGrafica = (f: Ficha): HTMLElement => {
    const c = el("div", { className: "controles-grafica", id: "controlesGrafica" });
    c.append(campoLista("Escala", ad.escalaGrafica, [["propia", tr("Cada curva a su máximo")], ["comun", tr("Escala común")], ["clases", tr("Comparar clases")]], v => { ad.escalaGrafica = v as "propia"; pintarDatos(); }, { id: "escalaGrafica" }));
    if (ad.escalaGrafica === "clases") c.append(campoLista("Atributo", ad.atributoGrafica, ATRIBUTOS.map(a => [a, tr(NOMBRES_ATRIBUTO[a])] as [string, string]), v => { ad.atributoGrafica = v; pintarDatos(); }, { id: "atributoGrafica" }));
    const { series } = seriesDeGrafica(app.proyecto, f, ad.escalaGrafica, ad.atributoGrafica), leyenda = el("div", { className: "leyenda", id: "leyendaGrafica" });
    for (const x of series) leyenda.append(el("span", { style: `color:${x.color}` }, `■ ${ad.escalaGrafica === "clases" ? x.nombre : tr(x.nombre)}`));
    c.append(leyenda);
    return c;
  };
  const fichaClase = (f: Ficha, c: HTMLElement, d: HTMLElement): void => {
    const p = app.proyecto, curvas = (f.curvas = comoObj(f.curvas)), colores = ["#e8664f", "#62c4ec", "#fbd480", "#84cf6a", "#a665cc", "#f4f6f8"];
    c.append(el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), el("span", null), numero(f, "expBase", "Experiencia por nivel", "fExpBase", 1, 99999), numero(f, "expExtra", "Aumento por nivel", "fExpExtra", 0, 99999)));
    c.append(el("h3", null, tr("Curvas de atributos (nivel 1 a 99)")));
    const tabla = el("div", { className: "curvas", id: "curvasClase" });
    ATRIBUTOS.forEach((a, k) => {
      const cv = (curvas[a] = { inicio: 10, fin: 100, forma: "lineal", ...comoObj(curvas[a]) }) as Obj;
      tabla.append(el("span", { className: "nombre", style: `color:${colores[k]}` }, tr(NOMBRES_ATRIBUTO[a])), numero(cv, "inicio", "Nivel 1", `curva_${a}_inicio`, 0, 99999), numero(cv, "fin", "Nivel 99", `curva_${a}_fin`, 0, 99999),
        campoLista("Forma", cad(cv.forma, "lineal"), [["lineal", tr("Lineal")], ["rapida", tr("Rápida al principio")], ["lenta", tr("Lenta al principio")]], v => cambiar(() => { cv.forma = v; }), { id: `curva_${a}_forma` }));
    });
    c.append(tabla, el("h3", null, tr("Habilidades por nivel")));
    const hs = (f.habilidades = Array.isArray(f.habilidades) ? f.habilidades : []) as Obj[], lh = el("div", { id: "habilidadesClase" });
    hs.forEach((h, i) => lh.append(el("div", { className: "fila" }, numero(h, "nivel", "Nivel", `hab_${i}_nivel`, 1, NIVEL_MAXIMO), campoRef("Habilidad", "habilidades", h.habilidad, id => { h.habilidad = id; }, { id: `hab_${i}_id` }), boton("✕", () => cambiar(() => { hs.splice(i, 1); }), { title: tr("Quitar") }))));
    c.append(lh, el("div", { className: "fila" }, boton("＋ Habilidad", () => cambiar(() => { hs.push({ nivel: 1, habilidad: fichasDe(p, "habilidades")[0]?.id ?? 0 }); }), { id: "anadirHabilidadClase" })));
    const niveles = [1, 25, 50, 75, 99], t = el("div", { className: "tabla-niveles", id: "tablaNiveles" }, el("span", null, tr("Nivel")), ...niveles.map(n => el("strong", null, String(n))));
    ATRIBUTOS.forEach((a, k) => { t.append(el("span", { style: `color:${colores[k]}` }, tr(NOMBRES_ATRIBUTO[a]))); for (const n of niveles) t.append(el("span", { "data-valor": `${a}_${n}` }, String(valorDeCurva(curvas[a], n)))); });
    t.append(el("span", null, tr("Experiencia"))); for (const n of niveles) t.append(el("span", null, String(experienciaPara(f, n))));
    d.append(el("div", null, titulo("GRÁFICA"), graficaDeClase(f), controlesDeGrafica(f), el("p", { className: "nota" }, tr(ad.escalaGrafica === "propia" ? "Cada curva se dibuja respecto a su propio máximo: compara formas." : ad.escalaGrafica === "comun" ? "Todas las curvas comparten la escala: compara magnitudes." : "Un atributo de todas las clases, con la misma escala; la clase abierta va más gruesa.")), t));
  };
  const selectorDeActor = (): HTMLLabelElement => campoRef("Actor de la vista previa", "actores", ad.actorPrevia || fichasDe(app.proyecto, "actores")[0]?.id, id => { ad.actorPrevia = id; }, { id: "previaActor" });
  const fichaHabilidad = (f: Ficha, c: HTMLElement, d: HTMLElement, objeto: boolean): void => {
    const p = app.proyecto, campos = el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), objeto ? numero(f, "precio", "Precio", "fPrecio") : numero(f, "coste", "Coste de magia", "fCoste", 0, 9999),
      lista(f, "objetivo", "Objetivo", OBJETIVOS, "fObjetivo"), lista(f, "tipo", "Tipo de efecto", TIPOS_EFECTO, "fTipo"));
    if (objeto) campos.append(campoCasilla("Se gasta al usarlo", f.consumible !== false, v => cambiar(() => { f.consumible = v; }), { id: "fConsumible" }));
    else campos.append(lista(f, "movimiento", "Animación de quien la usa", MOVIMIENTOS.map(m => [m, NOMBRES_MOVIMIENTO[m]] as [string, string]), "fMovimiento"),
      campoLista("Punto de efecto", cad(f.efecto), [["", tr("(ninguno)")], ...["boca", "punta", "filo", "pecho", "cabeza", "suelo"].map(x => [x, x] as [string, string])], v => cambiar(() => { f.efecto = v; }), { id: "fEfecto", title: tr("Punto del esqueleto donde nace el efecto visual") }));
    campos.append(...efectoDeEstado(f), campoRef("Quita el estado", "estados", f.quitaEstado, id => { if (id) f.quitaEstado = id; else delete f.quitaEstado; }, { id: "fQuitaEstado" }));
    c.append(campos, texto(f, "descripcion", "Descripción", "fDescripcion"), campoFormula(f));
    if (f.tipo === "revivir") c.append(el("p", { className: "nota" }, tr("Revivir: se usa sobre un aliado caído, que vuelve con la vida que dé la fórmula (al menos 1). También desde el menú, fuera del combate.")));
    if (objeto) return;
    const actor = fichaDe(p, "actores", ad.actorPrevia) ?? fichasDe(p, "actores")[0], pj = actor ? p.personajes.find(x => x.id === actor.personaje) : undefined, arma = actor ? tipoDeArmaDeActor(p, actor) : "";
    ponerPrevia(pj, cad(f.movimiento, "habilidad"), arma || undefined);
    d.append(panelPrevia("ANIMACIÓN", selectorDeActor(), el("p", { className: "nota", id: "notaAnimacion" }, actor && pj ? `${actor.nombre} · ${tr(NOMBRES_MOVIMIENTO[cad(f.movimiento, "habilidad")] ?? "")} · ${tr(NOMBRES_ARMA[arma] ?? arma)}` : tr("Crea un actor con personaje para ver la animación."))));
  };
  const fichaEquipo = (f: Ficha, c: HTMLElement, d: HTMLElement): void => {
    const p = app.proyecto, arma = f.tipo === "arma", campos = el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), numero(f, "precio", "Precio", "fPrecio"));
    if (arma) campos.append(campoLista("Tipo de arma", cad(f.tipoArma, "espada"), ARMAS.map(a => [a, tr(NOMBRES_ARMA[a])]), v => cambiar(() => { f.tipoArma = v; }), { id: "fTipoArma", title: tr("Decide qué plantilla de animación usa quien la lleva") }));
    c.append(campos, texto(f, "descripcion", "Descripción", "fDescripcion"), el("h3", null, tr("Lo que suma a quien lo lleva")), camposBonos((f.bonos = { ...ceroAtributos(), ...comoObj(f.bonos) }), "bono"));
    if (!arma) return;
    const actor = fichaDe(p, "actores", ad.actorPrevia) ?? fichasDe(p, "actores")[0], pj = actor ? p.personajes.find(x => x.id === actor.personaje) : p.personajes.find(x => x.esqueleto.huesos.length);
    ponerPrevia(pj, ad.movimiento, cad(f.tipoArma, "espada"));
    d.append(panelPrevia("ANIMACIÓN CON ESTA ARMA", selectorDeActor(), campoLista("Movimiento", ad.movimiento, MOVIMIENTOS.map(m => [m, tr(NOMBRES_MOVIMIENTO[m])]), v => { ad.movimiento = v; refrescar(); }, { id: "previaMovimiento" }),
      el("p", { className: "nota" }, tr("Cambiar el tipo de arma cambia la plantilla con la que se anima el personaje."))));
  };
  const fichaEnemigo = (f: Ficha, c: HTMLElement, d: HTMLElement): void => {
    const p = app.proyecto, pj = p.personajes.find(x => x.id === f.personaje);
    c.append(el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), campoPersonaje(f), numero(f, "exp", "Experiencia que da", "fExp"), numero(f, "oro", "Oro que da", "fOro")), el("h3", null, tr("Atributos")), camposBonos((f.atributos = { ...ceroAtributos(), ...comoObj(f.atributos) }), "atributo", 999999, 0));
    c.append(el("h3", null, tr("Botín")));
    const botin = (f.botin = Array.isArray(f.botin) ? f.botin : []) as Obj[], lb = el("div", { id: "botinEnemigo" });
    botin.forEach((b, i) => lb.append(el("div", { className: "fila" }, campoLista("Tipo", cad(b.lista, "objetos"), [["objetos", tr("Objeto")], ["equipo", tr("Arma o armadura")]], v => cambiar(() => { b.lista = v; b.id = 0; }), { id: `botin_${i}_lista` }),
      campoRef("Qué suelta", b.lista === "equipo" ? "equipo" : "objetos", b.id, id => { b.id = id; }, { id: `botin_${i}_id` }), numero(b, "probabilidad", "Probabilidad %", `botin_${i}_prob`, 0, 100), boton("✕", () => cambiar(() => { botin.splice(i, 1); }), { title: tr("Quitar") }))));
    c.append(lb, el("div", { className: "fila" }, boton("＋ Botín", () => cambiar(() => { botin.push({ lista: "objetos", id: fichasDe(p, "objetos")[0]?.id ?? 0, probabilidad: 50 }); }), { id: "anadirBotin" })), el("h3", null, tr("Habilidades que usa")));
    const hs = (f.habilidades = Array.isArray(f.habilidades) ? f.habilidades : []) as number[], lh = el("div", { id: "habilidadesEnemigo" });
    hs.forEach((h, i) => lh.append(el("div", { className: "fila" }, campoRef("Habilidad", "habilidades", h, id => { hs[i] = id; }, { id: `habEnemigo_${i}` }), boton("✕", () => cambiar(() => { hs.splice(i, 1); }), { title: tr("Quitar") }))));
    c.append(lh, el("div", { className: "fila" }, boton("＋ Habilidad", () => cambiar(() => { hs.push(fichasDe(p, "habilidades")[0]?.id ?? 0); }), { id: "anadirHabilidadEnemigo" })));
    // Táctica: acciones con condición y prioridad. Sin ninguna, elige al azar entre atacar y sus habilidades.
    c.append(el("h3", null, tr("Táctica en combate")));
    const acs = (f.acciones = Array.isArray(f.acciones) ? f.acciones : []) as Obj[], la = el("div", { id: "accionesEnemigo" });
    acs.forEach((a, i) => la.append(el("div", { className: "fila" }, campoRef("Habilidad", "habilidades", a.habilidad, id => { a.habilidad = id; }, { id: `accion_${i}_hab` }),
      campoLista("Cuándo", cad(a.condicion, "siempre"), CONDICIONES_TACTICA.map(([v, t]) => [v, tr(t)] as [string, string]), v => cambiar(() => { a.condicion = v; }), { id: `accion_${i}_cond` }),
      numero(a, "valor", "Valor", `accion_${i}_valor`, 0, 100), numero(a, "prioridad", "Prioridad", `accion_${i}_prio`, 1, 10), boton("✕", () => cambiar(() => { acs.splice(i, 1); }), { title: tr("Quitar") }))));
    if (!acs.length) la.append(el("p", { className: "nota" }, tr("Sin táctica: ataca o usa una habilidad al azar. Con acciones, usa la de más prioridad entre las que cumplen su condición («Habilidad» vacía = atacar).")));
    c.append(la, el("div", { className: "fila" }, boton("＋ Acción", () => cambiar(() => { acs.push({ habilidad: 0, condicion: "siempre", valor: 0, prioridad: 5 }); }), { id: "anadirAccionEnemigo" })));
    ponerPrevia(pj, "reposo", undefined, pj?.mira === "derecha");
    d.append(panelPrevia("ASPECTO", el("p", { className: "nota" }, tr(pj ? "El sprite es el personaje del Taller elegido. En combate mira a la derecha, hacia el grupo." : "Elige un personaje del Taller como sprite."))));
  };
  const fichaGrupo = (f: Ficha, c: HTMLElement, d: HTMLElement): void => {
    const p = app.proyecto, ms = (f.miembros = Array.isArray(f.miembros) ? f.miembros : []) as Obj[], lm = el("div", { id: "miembrosGrupo" });
    const audios: [string, string][] = [["", tr("(la del sistema)")], ...Object.entries(comoObj(p.audio)).map(([k, v]) => [k, cad(comoObj(v).nombre, k)] as [string, string])];
    c.append(el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), campoLista("Música del combate", cad(f.musica), audios, v => cambiar(() => { if (v) f.musica = v; else delete f.musica; }), { id: "fMusica" })), el("h3", null, tr("Enemigos del grupo")));
    ms.forEach((m, i) => lm.append(el("div", { className: "fila" }, campoRef("Enemigo", "enemigos", m.enemigo, id => { m.enemigo = id; }, { id: `miembro_${i}_id` }), numero(m, "x", "X", `miembro_${i}_x`, 0, 480), numero(m, "y", "Y", `miembro_${i}_y`, 0, 270), boton("✕", () => cambiar(() => { ms.splice(i, 1); }), { title: tr("Quitar") }))));
    c.append(lm, el("div", { className: "fila" }, boton("＋ Enemigo", () => cambiar(() => { ms.push({ enemigo: fichasDe(p, "enemigos")[0]?.id ?? 0, x: 60 + ms.length * 44, y: 120 + (ms.length % 2) * 24 }); }), { id: "anadirMiembro" })));
    // Páginas de evento: mensajes, estados, invocaciones o el fin del combate, a mitad de combate (por turno, por vida o por interruptor).
    const pgs = paginasDeTropa(f);
    c.append(el("h3", null, tr("Páginas de evento")), el("ul", { className: "lista-paginas", id: "paginasDeTropa" }, ...(pgs.length ? pgs.map((pg, i) => el("li", null, `${i + 1}. ${describirPaginaDeTropa(p, f, pg)}`)) : [el("li", { className: "nota" }, tr("Ninguna: el combate no tiene sucesos propios."))])),
      el("div", { className: "fila" }, boton("Editar las páginas de evento…", () => { if (!pgs.length) cambiar(() => { f.paginas = [crearPaginaDeTropa()]; }); abrirEditorDeTropa(f.id); }, { id: "editarPaginasTropa" })));
    // Fondo de combate.
    const fo = fondoDeGrupo(f), pon = (k: string, v: unknown): void => cambiar(() => { f.fondo = { ...fo, [k]: v }; }), hojas = Object.values(hojasDe(p)).filter(esHoja);
    const color = (rotulo: string, k: "cielo" | "suelo"): HTMLLabelElement => { const i = el("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(fo[k]) ? fo[k] : "#000000", id: `fondo_${k}` }); i.onchange = () => pon(k, i.value); return el("label", { className: "campo" }, el("span", null, tr(rotulo)), i); };
    c.append(el("h3", null, tr("Fondo de combate")), el("div", { className: "campos tres" },
      campoLista("Tipo", fo.tipo, [["mapa", tr("El mapa, oscurecido")], ["colores", tr("Cielo y suelo")], ["teselas", tr("Cielo y suelo de teselas")]], v => pon("tipo", v), { id: "fondoTipo" }),
      ...(fo.tipo === "mapa" ? [] : [color("Cielo", "cielo"), color("Suelo", "suelo")]),
      ...(fo.tipo === "teselas" ? [campoLista("Hoja", fo.hoja, [["", "—"], ...hojas.map(h => [h.id, h.nombre] as [string, string])], v => pon("hoja", v), { id: "fondoHoja" }), campoNumero("Tesela n.º", fo.tesela, v => pon("tesela", Math.max(0, Math.round(v))), { id: "fondoTesela", min: 0 })] : [])));
    const lienzo = el("canvas", { id: "formacion", width: 480, height: 270, className: "previa-datos formacion" }), g = lienzo.getContext("2d") as CanvasRenderingContext2D; g.imageSmoothingEnabled = false;
    g.fillStyle = "#3d6b4a"; g.fillRect(0, 0, 480, 270); pintarFondoDeCombate(g, p, f, 480, 270);
    const dibujar = (pj: Personaje | undefined, x: number, y: number, aliado: boolean): void => {
      const fr = pj ? fotogramasConArma(pj, "reposo", pj.arma).mapas[0] : undefined; if (!pj || !fr) { g.fillStyle = aliado ? "#5ec8e0" : "#d9475a"; g.fillRect(x - 8, y - 28, 16, 28); return; }
      g.save(); if (aliado ? pj.mira !== "izquierda" : pj.mira === "izquierda") { g.translate(x * 2, 0); g.scale(-1, 1); } g.drawImage(mapaACanvas(fr), Math.round(x - pj.ancla.x), Math.round(y - pj.ancla.y)); g.restore();
    };
    for (const m of ms.slice().sort((a, b) => num(a.y) - num(b.y))) dibujar(p.personajes.find(x => x.id === fichaDe(p, "enemigos", m.enemigo)?.personaje), num(m.x), num(m.y), false);
    (Array.isArray(p.sistema.grupoInicial) ? p.sistema.grupoInicial as number[] : []).forEach((id, i) => { g.globalAlpha = 0.6; dibujar(p.personajes.find(x => x.id === fichaDe(p, "actores", id)?.personaje), 480 - 92 + (i % 2) * 34, 135 + i * 30, true); g.globalAlpha = 1; });
    previa = null; d.append(el("div", null, titulo("FORMACIÓN"), lienzo, el("p", { className: "nota" }, tr("Posiciones sobre una pantalla de 480 × 270. Los enemigos van a la izquierda; el grupo, a la derecha."))));
  };
  const fichaEstado = (f: Ficha, c: HTMLElement): void => {
    c.append(el("div", { className: "campos" }, texto(f, "nombre", "Nombre", "fNombre"), numero(f, "duracion", "Duración en turnos", "fDuracion", 0, 99),
      campoLista("Atributo que cambia", cad(f.atributo), [["", tr("(ninguno)")], ...ATRIBUTOS.map(a => [a, tr(NOMBRES_ATRIBUTO[a])] as [string, string])], v => cambiar(() => { f.atributo = v; }), { id: "fAtributo" }), numero(f, "porcentaje", "Lo deja en (%)", "fPorcentaje", 0, 1000),
      numero(f, "danoPorTurno", "Daño por turno (% de vida)", "fDano", 0, 100), campoCasilla("Impide actuar", f.impideActuar === true, v => cambiar(() => { f.impideActuar = v; }), { id: "fImpide" }),
      campoCasilla("Sigue fuera del combate", f.persiste === true, v => cambiar(() => { f.persiste = v; }), { id: "fPersiste", title: tr("Como un veneno: dura hasta que se cure, y por el mapa resta vida cada 20 pasos (sin dejar a nadie caído)") })), texto(f, "descripcion", "Descripción", "fDescripcion"));
    previa = null;
  };

  /** Repinta el módulo de base de datos. */
  export const pintarDatos = (): void => {
    const cont = $("otroModulo"); if (app.modulo !== "datos") return;
    const p = app.proyecto, cat = catActual(), todas = deCategoria(cat);
    if (!todas.some(f => f.id === ad.id)) ad.id = todas[0]?.id ?? 0;
    const viejos = [...cont.querySelectorAll<HTMLElement>(".panel, .ficha")].map(e => e.scrollTop), foco = (document.activeElement as HTMLElement | null)?.id === "buscarFicha";
    vaciar(cont).className = "taller datos";
    const izq = el("aside", { className: "panel izquierda" }), cats = el("div", { className: "lista", id: "categorias" });
    for (const c of CATEGORIAS) cats.append(el("button", { type: "button", className: `elemento${c.id === ad.cat ? " activo" : ""}`, "data-categoria": c.id, onclick: () => { ad.cat = c.id; ad.id = 0; ad.buscar = ""; refrescar(); } }, el("span", null, tr(c.nombre)), el("small", null, String(deCategoria(c).length))));
    const buscar = el("input", { type: "search", id: "buscarFicha", value: ad.buscar, placeholder: tr("Buscar…") });
    buscar.oninput = () => { ad.buscar = buscar.value; refrescar(); };
    const fichas = el("div", { className: "lista larga", id: "listaFichas" }), filtro = ad.buscar.trim().toLowerCase();
    for (const f of todas.filter(x => !filtro || x.nombre.toLowerCase().includes(filtro) || String(x.id) === filtro)) fichas.append(el("button", { type: "button", className: `elemento${f.id === ad.id ? " activo" : ""}`, "data-ficha": String(f.id), onclick: () => { ad.id = f.id; refrescar(); } }, el("span", null, f.nombre), el("small", null, `#${f.id}`)));
    if (!todas.length) fichas.append(el("p", { className: "nota" }, tr("Esta lista está vacía.")));
    const f = fichaActual();
    izq.append(el("div", null, titulo("BASE DE DATOS"), cats), el("div", null, titulo(tr(cat.nombre).toUpperCase(),
      boton("＋", () => cambiar(() => { ad.id = crearFicha(p, cat.lista, `${tr(cat.uno)} ${fichasDe(p, cat.lista).length + 1}`, cat.id === "armaduras" ? "armadura" : "arma").id; ad.buscar = ""; }), { id: "nuevaFicha", title: tr("Nueva ficha") }),
      boton("Duplicar", () => { if (f) cambiar(() => { ad.id = duplicarFicha(p, cat.lista, f).id; }); }, { id: "duplicarFicha", disabled: !f }),
      boton("Borrar", () => { if (!f) return; const usos = usosDeFicha(p, cat.lista, f.id); if (confirm(`${tr("¿Borrar la ficha?")} ${f.nombre}${usos.length ? `\n${tr("Se usa en:")} ${usos.join("; ")}` : ""}`)) cambiar(() => borrarFicha(p, cat.lista, f.id)); }, { id: "borrarFicha", disabled: !f })), buscar, fichas));
    const centro = el("section", { className: "centro" }), ficha = el("div", { className: "ficha", id: "ficha" }), der = el("aside", { className: "panel derecha" });
    if (!f) { ficha.append(el("p", { className: "nota" }, tr("Crea una ficha con «＋» para empezar."))); previa = null; }
    else {
      ficha.append(el("h2", null, `${tr(cat.uno)} #${f.id}`));
      if (cat.id === "actores") fichaActor(f, ficha, der); else if (cat.id === "clases") fichaClase(f, ficha, der); else if (cat.id === "habilidades") fichaHabilidad(f, ficha, der, false); else if (cat.id === "objetos") fichaHabilidad(f, ficha, der, true);
      else if (cat.lista === "equipo") fichaEquipo(f, ficha, der); else if (cat.id === "enemigos") fichaEnemigo(f, ficha, der); else if (cat.id === "grupos") fichaGrupo(f, ficha, der); else fichaEstado(f, ficha);
      const usos = usosDeFicha(p, cat.lista, f.id); if (usos.length) ficha.append(el("p", { className: "nota", id: "usosFicha" }, `${tr("Se usa en:")} ${usos.join("; ")}`));
    }
    centro.append(ficha, el("footer", { className: "pie" }, el("span", { id: "estadoDatos" }, document.getElementById("estado")?.textContent ?? ""), el("span", null)));
    cont.append(izq, centro, der);
    [...cont.querySelectorAll<HTMLElement>(".panel, .ficha")].forEach((e, i) => { if (viejos[i]) e.scrollTop = viejos[i]; });
    if (foco) { const b = $<HTMLInputElement>("buscarFicha"); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  };
}
