// Módulo de mapas: árbol de mapas, hojas y selector de teselas, lienzo con herramientas, capas y eventos.
namespace Retablo {
  export type HerramientaMapa = "pincel" | "goma" | "relleno" | "rect" | "cuentagotas" | "seleccion" | "varita" | "lazo" | "colision" | "region" | "evento" | "inicio";
  export const HERRAMIENTAS_MAPA: { id: HerramientaMapa; nombre: string; tecla: string }[] = [
    { id: "pincel", nombre: "Pincel", tecla: "B" }, { id: "goma", nombre: "Goma", tecla: "E" }, { id: "relleno", nombre: "Relleno", tecla: "G" }, { id: "rect", nombre: "Rectángulo", tecla: "R" },
    { id: "cuentagotas", nombre: "Cuentagotas", tecla: "I" }, { id: "seleccion", nombre: "Selección", tecla: "M" }, { id: "varita", nombre: "Varita", tecla: "W" }, { id: "lazo", nombre: "Lazo", tecla: "Q" }, { id: "colision", nombre: "Paso", tecla: "C" }, { id: "region", nombre: "Región", tecla: "N" },
    { id: "evento", nombre: "Evento", tecla: "V" }, { id: "inicio", nombre: "Inicio", tecla: "S" }
  ];
  /** Estado del editor de mapas. */
  export const am = {
    mapa: 0, capa: "", herr: "pincel" as HerramientaMapa, hoja: "",
    sel: { x: 0, y: 0, w: 1, h: 1, auto: -1 }, copiada: null as { mapa: string; brocha: Brocha } | null,
    zoom: 2, rejilla: true, verPaso: false, region: 1, evento: 0, seleccion: null as Caja | null, camara: 0,
    /** Elemento elegido de la capa de objetos activa (−1 si ninguno). */
    elemento: -1,
    /** Selección con forma (varita o lazo); `seleccion` es su caja. La varita elige las casillas iguales contiguas o de toda la capa. */
    mascara: null as MascaraCeldas | null, contigua: true
  };
  /** Selección de casillas actual: la de la varita o el lazo, o la rectangular. */
  export const mascaraActualMapa = (m: MapaJuego): MascaraCeldas | null => {
    const s = am.seleccion; if (!s) return null;
    const k = am.mascara; if (k && k.w === m.ancho && k.h === m.alto && k.caja && k.caja.x === s.x && k.caja.y === s.y && k.caja.w === s.w && k.caja.h === s.h) return k;
    return mascaraRectCeldas(m.ancho, m.alto, s);
  };
  const ponerMascaraMapa = (k: MascaraCeldas | null): void => { am.mascara = k && k.caja ? k : null; am.seleccion = am.mascara?.caja ? { ...am.mascara.caja } : null; };
  const modoSel = (ev: { shiftKey: boolean; altKey: boolean }): "nueva" | "sumar" | "restar" => ev.shiftKey ? "sumar" : ev.altKey ? "restar" : "nueva";
  let ultimoClic = { t: 0, evento: 0 };
  export const mapaActual = (): MapaJuego | undefined => mapasDe(app.proyecto)[am.mapa];
  const capaActual = (): CapaMapa | undefined => { const m = mapaActual(); return m?.capas.find(c => c.id === am.capa) ?? m?.capas[0]; };
  const hojaActual = (): Hoja | undefined => { const h = hojasDe(app.proyecto)[am.hoja]; return esHoja(h) ? h : Object.values(hojasDe(app.proyecto)).find(esHoja); };
  const sanearMapas = (): void => {
    const ms = mapasDe(app.proyecto); am.mapa = limitar(am.mapa, 0, Math.max(0, ms.length - 1));
    const m = mapaActual(); if (m && !m.capas.some(c => c.id === am.capa)) am.capa = m.capas[0].id;
    const h = hojaActual(); am.hoja = h ? h.id : "";
    if (h) { const cols = columnasDeHoja(h), filas = filasDeHoja(h); am.sel.x = limitar(am.sel.x, 0, cols - 1); am.sel.y = limitar(am.sel.y, 0, filas - 1); am.sel.w = limitar(am.sel.w, 1, cols - am.sel.x); am.sel.h = limitar(am.sel.h, 1, filas - am.sel.y); if (am.sel.auto >= h.autoteselas.length) am.sel.auto = -1; }
    if (m && am.seleccion && (am.seleccion.x + am.seleccion.w > m.ancho || am.seleccion.y + am.seleccion.h > m.alto)) am.seleccion = null;
    if (am.copiada && am.copiada.mapa !== m?.id) am.copiada = null;
    const c = capaActual(); if (!c?.elementos || am.elemento >= c.elementos.length) am.elemento = -1;
  };
  /** Sello con el que se pinta ahora: lo copiado del mapa o lo elegido en la hoja. */
  const brochaActual = (m: MapaJuego): Brocha | null => {
    if (am.copiada && am.copiada.mapa === m.id) return am.copiada.brocha;
    const h = hojaActual(); if (!h) return null;
    if (am.sel.auto >= 0) return { w: 1, h: 1, celdas: [codigoDe(m, h.id, am.sel.auto, true)] };
    const cols = columnasDeHoja(h), b: Brocha = { w: am.sel.w, h: am.sel.h, celdas: [] };
    for (let j = 0; j < am.sel.h; j++) for (let i = 0; i < am.sel.w; i++) b.celdas.push(codigoDe(m, h.id, (am.sel.y + j) * cols + am.sel.x + i));
    return b;
  };

  // ---- Dibujo del mapa ----
  // Las capas de teselas se pintan por trozos; las de objetos, enteras y con memoria hasta el siguiente cambio.
  const lienzosDeCapa = new Map<string, HTMLCanvasElement>(), pintorDeMapas = new PintorDeCapas(640);
  const lienzoDeHoja = (h: Hoja): HTMLCanvasElement => lienzoDeImagen(h.imagen);
  const lienzoDeCapa = (m: MapaJuego, c: CapaMapa): HTMLCanvasElement => {
    const k = `${m.id}|${c.id}`; let l = lienzosDeCapa.get(k);
    if (!l) { l = mapaACanvas(componerCapaDeObjetos(app.proyecto, m, c, false)); lienzosDeCapa.set(k, l); }
    return l;
  };
  /** Por encima de este tamaño el lienzo del editor ya no cubre el mapa entero: solo la parte que se ve. */
  const LIMITE_LIENZO = 4096, LIMITE_AREA = 6000000;
  /** Parte del mapa (en píxeles de pantalla) que cubre el lienzo: todo si cabe, o lo visible con un margen. */
  const vistaDeMapa = (m: MapaJuego): Caja => {
    const z = am.zoom, W = m.lienzo.w * z, H = m.lienzo.h * z;
    if (W <= LIMITE_LIENZO && H <= LIMITE_LIENZO && W * H <= LIMITE_AREA) return { x: 0, y: 0, w: W, h: H };
    const zona = document.getElementById("zonaMapa"), caja = document.getElementById("cajaMapa"); if (!zona || !caja) return { x: 0, y: 0, w: Math.min(W, 1024), h: Math.min(H, 1024) };
    const rz = zona.getBoundingClientRect(), rc = caja.getBoundingClientRect(), paso = 128;
    const x = limitar(Math.floor((rz.left - rc.left - paso) / paso) * paso, 0, Math.max(0, W - paso)), y = limitar(Math.floor((rz.top - rc.top - paso) / paso) * paso, 0, Math.max(0, H - paso));
    return { x, y, w: Math.min(W - x, Math.ceil((zona.clientWidth + paso * 3) / paso) * paso), h: Math.min(H - y, Math.ceil((zona.clientHeight + paso * 3) / paso) * paso) };
  };
  export const medidasDelPintorDeMapas = (): { dibujados: number; repintados: number; guardados: number } => ({ dibujados: pintorDeMapas.dibujados, repintados: pintorDeMapas.repintados, guardados: pintorDeMapas.guardados });
  const colorDe = (v: unknown, defecto: string): string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : defecto;
  const COLORES_REGION = ["#e8664f", "#fbd480", "#84cf6a", "#62c4ec", "#a665cc", "#f6a15c", "#3c9a5c", "#2f86c8"];
  let pendienteMapa = false;
  export const pintarLienzoMapa = (): void => { if (pendienteMapa) return; pendienteMapa = true; requestAnimationFrame(() => { pendienteMapa = false; pintarLienzoMapaYa(); }); };
  const pintarLienzoMapaYa = (): void => {
    const lienzo = document.getElementById("lienzoMapa") as HTMLCanvasElement | null, caja = document.getElementById("cajaMapa"), m = mapaActual(); if (!lienzo || !caja || !m) return;
    const z = am.zoom, W = m.lienzo.w * z, H = m.lienzo.h * z, tw = m.tesela.w * z, th = m.tesela.h * z;
    if (caja.dataset.w !== String(W) || caja.dataset.h !== String(H)) { caja.dataset.w = String(W); caja.dataset.h = String(H); caja.style.width = `${W + 2}px`; caja.style.height = `${H + 2}px`; }
    const v = vistaDeMapa(m);
    if (lienzo.width !== v.w || lienzo.height !== v.h) { lienzo.width = v.w; lienzo.height = v.h; lienzo.style.width = `${v.w}px`; lienzo.style.height = `${v.h}px`; }
    lienzo.style.left = `${v.x}px`; lienzo.style.top = `${v.y}px`;
    const g = lienzo.getContext("2d") as CanvasRenderingContext2D; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, v.w, v.h);
    for (const c of m.capas) {
      if (!c.visible) continue;
      const fondo = colorDe(c.fondo, ""); if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, v.w, v.h); }
      g.globalAlpha = limitar(num(c.opacidad, 1) * (1 - num(c.oscurecer)), 0, 1);
      const dx = Math.round(am.camara * (1 - c.parallax)) * z, periodo = Math.floor(num(c.periodo)), l = c.celdas ? null : lienzoDeCapa(m, c);
      for (let k = 0, n = periodo > 0 ? Math.min(256, Math.ceil(m.lienzo.w / periodo) + 1) : 1; k < n; k++) {
        if (l) g.drawImage(l, dx + k * periodo * z - v.x, -v.y, W, H); else pintorDeMapas.pintar(g, app.proyecto, m, c, dx + k * periodo * z - v.x, -v.y, z, v.w, v.h, false, relojDeMapas);
      }
      g.globalAlpha = 1;
    }
    g.translate(-v.x, -v.y);
    // Casillas que se ven: lo demás no se recorre.
    const xa = Math.max(0, Math.floor(v.x / tw)), xb = Math.min(m.ancho, Math.ceil((v.x + v.w) / tw)), ya = Math.max(0, Math.floor(v.y / th)), yb = Math.min(m.alto, Math.ceil((v.y + v.h) / th));
    const overlay = am.verPaso || am.herr === "colision" || am.herr === "region";
    if (overlay) for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const i = y * m.ancho + x, r = m.regiones[i];
      if (r) { g.fillStyle = COLORES_REGION[(r - 1) % COLORES_REGION.length] + "66"; g.fillRect(x * tw, y * th, tw, th); if (tw >= 20) { g.fillStyle = "#fff"; g.font = `${Math.min(12, tw / 2)}px sans-serif`; g.textBaseline = "top"; g.fillText(String(r), x * tw + 2, y * th + 2); } }
      if (m.colision[i]) { g.fillStyle = "rgba(217,71,90,0.42)"; g.fillRect(x * tw, y * th, tw, th); g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x * tw + tw * 0.25, y * th + th * 0.25); g.lineTo(x * tw + tw * 0.75, y * th + th * 0.75); g.moveTo(x * tw + tw * 0.75, y * th + th * 0.25); g.lineTo(x * tw + tw * 0.25, y * th + th * 0.75); g.stroke(); }
    }
    if (am.rejilla && tw >= 8) { g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1; g.beginPath(); for (let x = Math.max(1, xa); x < xb; x++) { g.moveTo(x * tw + 0.5, v.y); g.lineTo(x * tw + 0.5, v.y + v.h); } for (let y = Math.max(1, ya); y < yb; y++) { g.moveTo(v.x, y * th + 0.5); g.lineTo(v.x + v.w, y * th + 0.5); } g.stroke(); }
    pintarEventosDeMapa(g, m, tw, th, xa, ya, xb, yb);
    const ini = inicioDe(app.proyecto);
    g.font = `bold ${Math.max(8, Math.min(13, tw * 0.55))}px sans-serif`; g.textBaseline = "middle"; g.textAlign = "center";
    if (ini.mapa === m.id) { g.fillStyle = "rgba(132,207,106,0.9)"; g.beginPath(); g.arc(ini.x * tw + tw / 2, ini.y * th + th / 2, Math.min(tw, th) * 0.4, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#0c0d16"; g.lineWidth = 1.5; g.stroke(); g.fillStyle = "#0c0d16"; g.fillText("▶", ini.x * tw + tw / 2 + 1, ini.y * th + th / 2 + 1); }
    g.textAlign = "left";
    const capaSel = capaActual(), elSel = capaSel?.elementos?.[am.elemento];
    if (elSel) { const b = cajaDeElemento(app.proyecto, m, elSel); g.strokeStyle = "#000"; g.lineWidth = 1; g.setLineDash([]); g.strokeRect(b.x * z + 0.5, b.y * z + 0.5, b.w * z - 1, b.h * z - 1); g.strokeStyle = "#ffd166"; g.setLineDash([4, 3]); g.strokeRect(b.x * z + 0.5, b.y * z + 0.5, b.w * z - 1, b.h * z - 1); g.setLineDash([]); }
    const s = am.seleccion, k = mascaraActualMapa(m);
    if (k && k === am.mascara && k.caja) {
      // Selección con forma: el borde de las casillas elegidas, en negro y en blanco discontinuo.
      g.beginPath(); const r = k.caja, en = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < k.w && y < k.h && k.m[y * k.w + x] === 1;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (en(x, y)) {
        if (!en(x, y - 1)) { g.moveTo(x * tw, y * th + 0.5); g.lineTo((x + 1) * tw, y * th + 0.5); } if (!en(x, y + 1)) { g.moveTo(x * tw, (y + 1) * th - 0.5); g.lineTo((x + 1) * tw, (y + 1) * th - 0.5); }
        if (!en(x - 1, y)) { g.moveTo(x * tw + 0.5, y * th); g.lineTo(x * tw + 0.5, (y + 1) * th); } if (!en(x + 1, y)) { g.moveTo((x + 1) * tw - 0.5, y * th); g.lineTo((x + 1) * tw - 0.5, (y + 1) * th); }
      }
      g.strokeStyle = "#000"; g.lineWidth = 1; g.setLineDash([]); g.stroke(); g.strokeStyle = "#fff"; g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]);
    } else if (s) { g.strokeStyle = "#000"; g.setLineDash([]); g.lineWidth = 1; g.strokeRect(s.x * tw + 0.5, s.y * th + 0.5, s.w * tw - 1, s.h * th - 1); g.strokeStyle = "#fff"; g.setLineDash([4, 4]); g.strokeRect(s.x * tw + 0.5, s.y * th + 0.5, s.w * tw - 1, s.h * th - 1); g.setLineDash([]); }
    // El lazo mientras se dibuja.
    const lz = trazoMapa?.lazo; if (lz && lz.length > 1) { g.beginPath(); lz.forEach(([px, py], i) => { if (i) g.lineTo(px * tw, py * th); else g.moveTo(px * tw, py * th); }); g.strokeStyle = "#000"; g.lineWidth = 1; g.setLineDash([]); g.stroke(); g.strokeStyle = "#fff"; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }
  };
  /** Instante de las teselas animadas del editor (se mueve solo si el mapa tiene alguna). */
  let relojDeMapas = 0;
  /** Lienzos de los gráficos de los eventos (un fotograma de personaje), mientras no cambie el proyecto. */
  const graficosDeEvento = new Map<string, HTMLCanvasElement>(); let revisionDeGraficos = -1;
  /** Dibuja el gráfico de la primera página de un evento como se verá en el juego. Devuelve si había algo que dibujar. */
  const dibujarGraficoDeEvento = (g: CanvasRenderingContext2D, m: MapaJuego, e: EventoMapa, tw: number, th: number): boolean => {
    const pg = paginasDe(e)[0]; if (!pg) return false;
    const gr = pg.grafico, esc = am.zoom / escalaDeMapa(app.proyecto);
    if (gr.tipo === "tesela") {
      const h = hojasDe(app.proyecto)[cad(gr.hoja)]; if (!esHoja(h)) return false;
      const r = rectDeTesela(h, num(gr.tesela)); g.drawImage(lienzoDeImagen(h.imagen), r.x, r.y, r.w, r.h, e.x * tw + (tw - r.w * am.zoom) / 2, e.y * th + th - r.h * am.zoom, r.w * am.zoom, r.h * am.zoom); return true;
    }
    if (gr.tipo !== "personaje") return false;
    const pj = app.proyecto.personajes.find(x => x.id === gr.personaje); if (!pj) return false;
    const f = fotogramaDePersonaje(pj, pg.direccion, false, 0); if (!f) return false;
    if (revisionDeGraficos !== revision()) { graficosDeEvento.clear(); revisionDeGraficos = revision(); }
    const k = `${pj.id}|${f.anim.id}|${f.i}`; let l = graficosDeEvento.get(k); if (!l) { l = mapaACanvas(componerFotograma(pj, f.anim, f.i)); graficosDeEvento.set(k, l); }
    const px = e.x * tw + tw / 2, py = e.y * th + th;
    g.save(); g.translate(px, py); if (f.espejo) g.scale(-1, 1); g.drawImage(l, -pj.ancla.x * esc, -pj.ancla.y * esc, l.width * esc, l.height * esc); g.restore();
    return true;
  };
  const pintarEventosDeMapa = (g: CanvasRenderingContext2D, m: MapaJuego, tw: number, th: number, xa: number, ya: number, xb: number, yb: number): void => {
    g.font = `bold ${Math.max(8, Math.min(13, tw * 0.55))}px sans-serif`; g.textBaseline = "middle"; g.textAlign = "center";
    // De arriba abajo, para que los de delante tapen a los de detrás como en el juego.
    for (const e of m.eventos.slice().sort((a, b) => a.y - b.y)) {
      if (e.x < xa - 3 || e.x > xb + 3 || e.y < ya - 1 || e.y > yb + 4) continue;
      const sel = e.id === am.evento, grafico = dibujarGraficoDeEvento(g, m, e, tw, th);
      if (grafico) { g.strokeStyle = sel ? "#ffd166" : "rgba(94,200,224,0.85)"; g.lineWidth = sel ? 2 : 1; g.strokeRect(e.x * tw + 1, e.y * th + 1, tw - 2, th - 2); continue; }
      g.fillStyle = sel ? "rgba(242,184,75,0.85)" : "rgba(94,200,224,0.7)"; g.fillRect(e.x * tw + 2, e.y * th + 2, tw - 4, th - 4);
      g.strokeStyle = sel ? "#fff" : "#0c0d16"; g.lineWidth = 1.5; g.strokeRect(e.x * tw + 2, e.y * th + 2, tw - 4, th - 4); g.fillStyle = "#0c0d16"; g.fillText(e.nombre.slice(0, 2).toUpperCase(), e.x * tw + tw / 2, e.y * th + th / 2 + 1);
    }
    g.textAlign = "left";
  };
  const pintarSelectorDeTeselas = (): void => {
    const lienzo = document.getElementById("lienzoHoja") as HTMLCanvasElement | null, h = hojaActual(); if (!lienzo || !h) return;
    const z = h.imagen.w * 2 <= 272 ? 2 : 1; lienzo.width = h.imagen.w * z; lienzo.height = h.imagen.h * z; lienzo.dataset.zoom = String(z);
    const g = lienzo.getContext("2d") as CanvasRenderingContext2D; g.imageSmoothingEnabled = false; g.drawImage(lienzoDeHoja(h), 0, 0, lienzo.width, lienzo.height);
    const paso = (h.tesela.w + h.separacion) * z, pasoY = (h.tesela.h + h.separacion) * z, o = h.margen * z;
    g.strokeStyle = "rgba(255,255,255,0.14)"; g.beginPath(); for (let x = 0; x <= columnasDeHoja(h); x++) { g.moveTo(o + x * paso + 0.5, 0); g.lineTo(o + x * paso + 0.5, lienzo.height); } for (let y = 0; y <= filasDeHoja(h); y++) { g.moveTo(0, o + y * pasoY + 0.5); g.lineTo(lienzo.width, o + y * pasoY + 0.5); } g.stroke();
    g.setLineDash([3, 3]); g.strokeStyle = "#5ec8e0";
    for (const a of h.autoteselas) { const md = medidaDeAuto(a), n = Math.max(1, num(a.cuadros, 1)), cascada = a.tipo === "cascada"; g.strokeRect(o + a.x * paso + 1.5, o + a.y * pasoY + 1.5, paso * md.w * (cascada ? 1 : n) - 3, pasoY * md.h * (cascada ? n : 1) - 3); }
    g.strokeStyle = "#f6a15c"; for (const a of animadasDeHoja(h)) { const x = a.t % columnasDeHoja(h), y = Math.floor(a.t / columnasDeHoja(h)); g.strokeRect(o + x * paso + 1.5, o + y * pasoY + 1.5, paso * a.cuadros - 3, pasoY - 3); }
    g.setLineDash([]);
    if (am.sel.auto < 0 && !am.copiada) { g.strokeStyle = "#f2b84b"; g.lineWidth = 2; g.strokeRect(o + am.sel.x * paso + 1, o + am.sel.y * pasoY + 1, am.sel.w * paso - 2, am.sel.h * pasoY - 2); }
  };

  // ---- Ratón sobre el mapa ----
  interface TrazoMapa { herr: HerramientaMapa; x0: number; y0: number; ux: number; uy: number; brocha: Brocha | null; valor: number; evento: EventoMapa | null; movido: boolean; grabado: boolean; elemento?: { px: number; py: number; inicio: Obj };
    /** Lazo en curso (en casillas, con decimales), selección de antes y cómo se junta; arrastre de lo seleccionado. */
    lazo?: [number, number][]; previa?: MascaraCeldas | null; modo?: "nueva" | "sumar" | "restar"; mover?: { k: MascaraCeldas; base: number[]; dx: number; dy: number } }
  let trazoMapa: TrazoMapa | null = null;
  const celdaDelRaton = (ev: PointerEvent): { x: number; y: number } => { const l = $("cajaMapa"), r = l.getBoundingClientRect(), m = mapaActual() as MapaJuego; return { x: Math.floor((ev.clientX - r.left) / r.width * m.ancho), y: Math.floor((ev.clientY - r.top) / r.height * m.alto) }; };
  const refrescarCapa = (m: MapaJuego, c: CapaMapa): void => { lienzosDeCapa.delete(`${m.id}|${c.id}`); pintarLienzoMapa(); };
  /** Píxel del mapa bajo el ratón (para las capas de objetos, que no van por casillas). */
  const pixelDelRaton = (ev: PointerEvent): { x: number; y: number } => { const r = $("cajaMapa").getBoundingClientRect(), m = mapaActual() as MapaJuego; return { x: Math.floor((ev.clientX - r.left) / r.width * m.lienzo.w), y: Math.floor((ev.clientY - r.top) / r.height * m.lienzo.h) }; };
  /** Elemento de más arriba de la capa que hay bajo un píxel (−1 si ninguno). */
  const elementoEn = (m: MapaJuego, c: CapaMapa, x: number, y: number): number => {
    const els = c.elementos ?? [];
    for (let i = els.length - 1; i >= 0; i--) { const b = cajaDeElemento(app.proyecto, m, els[i]); if (x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h) return i; }
    return -1;
  };
  /** Pieza del catálogo del mapa para un bloque de teselas de la hoja (se crea si no estaba). */
  const idDePieza = (m: MapaJuego, h: Hoja, t: number, w = 1, hh = 1): string => {
    const id = w > 1 || hh > 1 ? `${h.id}_${t}_${w}x${hh}` : `${h.id}_${t}`;
    if (!m.piezas[id]) { const r = rectDeTesela(h, t), r2 = rectDeTesela(h, t + (hh - 1) * columnasDeHoja(h) + w - 1); m.piezas[id] = { hoja: h.id, rect: [r.x, r.y, r2.x + r2.w, r2.y + r2.h], escala: 1 }; }
    return id;
  };
  const aplicarEnCelda = (m: MapaJuego, c: CapaMapa, t: TrazoMapa, x: number, y: number): void => {
    if (!enMapa(m, x, y)) return;
    if (t.herr === "colision") { m.colision[y * m.ancho + x] = t.valor; return; }
    if (t.herr === "region") { m.regiones[y * m.ancho + x] = t.valor; return; }
    if (c.celdas) {
      if (t.herr === "goma") ponerCelda(m, c, x, y, 0);
      else if (t.herr === "pincel" && t.brocha) { const b = t.brocha; pintarBrocha(m, c, t.x0 + Math.floor((x - t.x0) / b.w) * b.w, t.y0 + Math.floor((y - t.y0) / b.h) * b.h, b); }
      return;
    }
    // Capa de objetos: el pincel coloca el bloque elegido de la hoja como una pieza suelta (en la rejilla) y la goma quita el elemento de encima.
    const els = c.elementos as Obj[], px = x * m.tesela.w, py = y * m.tesela.h;
    if (t.herr === "goma") { const i = elementoEn(m, c, px + (m.tesela.w >> 1), py + (m.tesela.h >> 1)); if (i >= 0) { els.splice(i, 1); am.elemento = -1; } return; }
    const h = hojaActual(); if (t.herr !== "pincel" || !h || am.sel.auto >= 0) return;
    const id = idDePieza(m, h, am.sel.y * columnasDeHoja(h) + am.sel.x, am.sel.w, am.sel.h), aqui = els.findIndex(e => e.pieza === id && num(e.x) === px && num(e.y) === py);
    if (aqui >= 0) return;
    els.push({ pieza: id, x: px, y: py }); am.elemento = els.length - 1;
  };
  const bajarEnMapa = (ev: PointerEvent): void => {
    const m = mapaActual(), c = capaActual(); if (!m || !c) return;
    ev.preventDefault(); $<HTMLCanvasElement>("lienzoMapa").setPointerCapture(ev.pointerId);
    const { x, y } = celdaDelRaton(ev);
    let herr = am.herr; if (ev.button === 2 || (ev.altKey && (herr === "pincel" || herr === "relleno" || herr === "rect"))) herr = "cuentagotas";
    const t: TrazoMapa = { herr, x0: x, y0: y, ux: x, uy: y, brocha: null, valor: 0, evento: null, movido: false, grabado: false };
    trazoMapa = t;
    if (herr === "cuentagotas") {
      const codigo = celdaDe(m, c, x, y), d = descifrar(m, codigo);
      if (d && esHoja(hojasDe(app.proyecto)[d.hoja])) { const h = hojasDe(app.proyecto)[d.hoja]; am.hoja = h.id; am.copiada = d.volteo ? { mapa: m.id, brocha: { w: 1, h: 1, celdas: [codigo] } } : null; am.sel = d.auto ? { ...am.sel, auto: d.t } : { x: d.t % columnasDeHoja(h), y: Math.floor(d.t / columnasDeHoja(h)), w: 1, h: 1, auto: -1 }; am.herr = am.herr === "cuentagotas" ? "pincel" : am.herr; pintarMapas(); }
      trazoMapa = null; return;
    }
    if (herr === "seleccion" && c.elementos) {
      // En una capa de objetos, la selección elige el elemento de encima y lo arrastra.
      // Si ya hay uno elegido y se pulsa dentro de él, se sigue con ese aunque otro lo tape (así se puede arrastrar lo que está debajo).
      const px = pixelDelRaton(ev), elegido = c.elementos[am.elemento], dentroDelElegido = elegido && ((b: Caja) => px.x >= b.x && px.y >= b.y && px.x < b.x + b.w && px.y < b.y + b.h)(cajaDeElemento(app.proyecto, m, elegido));
      const i = dentroDelElegido ? am.elemento : elementoEn(m, c, px.x, px.y); am.elemento = i;
      if (i >= 0) t.elemento = { px: px.x, py: px.y, inicio: clonar(c.elementos[i]) }; else trazoMapa = null;
      pintarMapas(); return;
    }
    // Arrastrar dentro de la selección (con la selección, la varita o el lazo) mueve lo seleccionado de la capa.
    if ((herr === "seleccion" || herr === "varita" || herr === "lazo") && c.celdas && !ev.shiftKey && !ev.altKey) {
      const k = mascaraActualMapa(m); if (k && enMapa(m, x, y) && k.m[y * m.ancho + x]) { recordar(); t.grabado = true; t.mover = { k, base: c.celdas.slice(), dx: 0, dy: 0 }; return; }
    }
    // Varita: las casillas iguales a la pulsada (contiguas o en toda la capa); con Mayús se suman y con Alt se restan.
    if (herr === "varita") { if (c.celdas) { ponerMascaraMapa(combinarMascarasCeldas(mascaraActualMapa(m), mascaraVaritaCeldas(m, c, x, y, am.contigua), modoSel(ev))); const n = am.mascara ? am.mascara.m.reduce((s2, v) => s2 + v, 0) : 0; estado(n ? `${tr("Seleccionadas")} ${n} ${tr("casillas")}` : tr("Selección quitada.")); } trazoMapa = null; pintarMapas(); return; }
    if (herr === "lazo") { const px = pixelDelRaton(ev); t.lazo = [[px.x / m.tesela.w, px.y / m.tesela.h]]; t.previa = mascaraActualMapa(m); t.modo = modoSel(ev); pintarLienzoMapa(); return; }
    if (herr === "seleccion") { t.previa = mascaraActualMapa(m); t.modo = modoSel(ev); am.mascara = null; am.seleccion = { x: limitar(x, 0, m.ancho - 1), y: limitar(y, 0, m.alto - 1), w: 1, h: 1 }; pintarLienzoMapa(); return; }
    if (herr === "inicio") { if (enMapa(m, x, y)) cambiar(() => { app.proyecto.sistema.inicio = { ...comoObj(app.proyecto.sistema.inicio), mapa: m.id, x, y }; }); estado(`${tr("Inicio del jugador:")} ${m.nombre} (${x}, ${y})`); trazoMapa = null; return; }
    if (herr === "evento") {
      if (!enMapa(m, x, y)) { trazoMapa = null; return; }
      const e = eventoEn(m, x, y);
      if (e) { // El lienzo se repinta al elegir, así que el doble clic se detecta aquí.
        const ahora = Date.now(), doble = ultimoClic.evento === e.id && ahora - ultimoClic.t < 450; ultimoClic = { t: ahora, evento: e.id };
        if (doble) { trazoMapa = null; am.evento = e.id; abrirEditorDeEvento(m.id, e.id); return; }
        t.evento = e; am.evento = e.id; pintarMapas(); return;
      }
      cambiar(() => { am.evento = crearEvento(m, x, y).id; }); estado(tr("Evento creado. Doble clic o «Editar evento» para darle páginas y comandos.")); trazoMapa = null; return;
    }
    recordar(); t.grabado = true;
    if (herr === "colision") t.valor = m.colision[y * m.ancho + x] ? 0 : 1;
    else if (herr === "region") t.valor = ev.shiftKey ? 0 : am.region;
    else {
      if (herr !== "goma") { t.brocha = brochaActual(m); if (!t.brocha && c.celdas) { estado(tr("Añade una hoja de teselas para pintar.")); trazoMapa = null; return; } }
      if (herr === "relleno") { if (c.celdas && t.brocha) rellenarCeldas(m, c, x, y, t.brocha); refrescarCapa(m, c); return; }
      if (herr === "rect") { refrescarCapa(m, c); return; }
    }
    aplicarEnCelda(m, c, t, x, y); refrescarCapa(m, c);
  };
  let copiaRect: number[] | null = null;
  const moverEnMapa = (ev: PointerEvent): void => {
    const m = mapaActual(), c = capaActual(); if (!m || !c) return;
    const { x, y } = celdaDelRaton(ev), pos = document.getElementById("posicionMapa"); if (pos) pos.textContent = enMapa(m, x, y) ? `${x}, ${y}` : "";
    const t = trazoMapa;
    if (t?.lazo) { const px = pixelDelRaton(ev), p: [number, number] = [px.x / m.tesela.w, px.y / m.tesela.h], u = t.lazo[t.lazo.length - 1]; if (Math.hypot(p[0] - u[0], p[1] - u[1]) > 0.2) { t.lazo.push(p); pintarLienzoMapa(); } return; }
    if (t?.mover && c.celdas) {
      const dx = x - t.x0, dy = y - t.y0; if (dx === t.mover.dx && dy === t.mover.dy) return;
      t.mover.dx = dx; t.mover.dy = dy; for (let i = 0; i < t.mover.base.length; i++) c.celdas[i] = t.mover.base[i];
      ponerMascaraMapa(moverCeldasConMascara(m, c, t.mover.k, dx, dy)); refrescarCapa(m, c); return;
    }
    if (t?.elemento && c.elementos?.[am.elemento]) {
      const px = pixelDelRaton(ev), q = ev.shiftKey ? { x: m.tesela.w, y: m.tesela.h } : { x: 1, y: 1 }, dx = Math.round((px.x - t.elemento.px) / q.x) * q.x, dy = Math.round((px.y - t.elemento.py) / q.y) * q.y;
      if (!dx && !dy && !t.grabado) return;
      if (!t.grabado) { recordar(); t.grabado = true; }
      const e = clonar(t.elemento.inicio); moverElemento(e, dx, dy); c.elementos[am.elemento] = e; refrescarCapa(m, c); return;
    }
    if (!t || (x === t.ux && y === t.uy)) return;
    if (t.herr === "seleccion") { const xa = limitar(Math.min(t.x0, x), 0, m.ancho - 1), ya = limitar(Math.min(t.y0, y), 0, m.alto - 1); am.seleccion = { x: xa, y: ya, w: limitar(Math.max(t.x0, x), 0, m.ancho - 1) - xa + 1, h: limitar(Math.max(t.y0, y), 0, m.alto - 1) - ya + 1 }; }
    else if (t.herr === "evento" && t.evento) { if (enMapa(m, x, y) && !eventoEn(m, x, y)) { if (!t.grabado) { recordar(); t.grabado = true; t.evento = m.eventos.find(e => e.id === am.evento) ?? t.evento; } t.evento.x = x; t.evento.y = y; t.movido = true; } }
    else if (t.herr === "rect" && c.celdas && t.brocha) { if (!copiaRect) copiaRect = c.celdas.slice(); for (let i = 0; i < copiaRect.length; i++) c.celdas[i] = copiaRect[i]; rectDeCeldas(m, c, t.x0, t.y0, limitar(x, 0, m.ancho - 1), limitar(y, 0, m.alto - 1), t.brocha); lienzosDeCapa.delete(`${m.id}|${c.id}`); }
    else if (t.grabado) { recorrerLinea(t.ux, t.uy, x, y, (px, py) => aplicarEnCelda(m, c, t, px, py)); lienzosDeCapa.delete(`${m.id}|${c.id}`); }
    t.ux = x; t.uy = y; pintarLienzoMapa();
  };
  const subirEnMapa = (): void => {
    const t = trazoMapa, m = mapaActual(), c = capaActual(); trazoMapa = null; if (!t || !m || !c) return;
    if (t.lazo) { if (t.lazo.length >= 3) ponerMascaraMapa(combinarMascarasCeldas(t.previa ?? null, mascaraLazoCeldas(m.ancho, m.alto, t.lazo), t.modo ?? "nueva")); else if (t.modo === "nueva") ponerMascaraMapa(null); const n = am.mascara ? am.mascara.m.reduce((s2, v) => s2 + v, 0) : 0; estado(n ? `${tr("Seleccionadas")} ${n} ${tr("casillas")}` : tr("Selección quitada.")); pintarMapas(); return; }
    if (t.mover) { lienzosDeCapa.clear(); pintarMapas(); if (t.mover.dx || t.mover.dy) estado(`${tr("Movido:")} ${t.mover.dx}, ${t.mover.dy}`); return; }
    if (t.herr === "seleccion" && t.modo && t.modo !== "nueva" && am.seleccion) ponerMascaraMapa(combinarMascarasCeldas(t.previa ?? null, mascaraRectCeldas(m.ancho, m.alto, am.seleccion), t.modo));
    if (t.herr === "rect" && c.celdas && t.brocha && !copiaRect) rectDeCeldas(m, c, t.x0, t.y0, t.x0, t.y0, t.brocha);
    copiaRect = null;
    if (t.grabado || t.herr === "seleccion") { lienzosDeCapa.clear(); pintarMapas(); }
  };
  /** Voltea o gira el sello del pincel (lo elegido en la hoja pasa a ser un sello propio). */
  export const voltearSello = (como: "h" | "v" | "giro"): void => {
    const m = mapaActual(); if (!m) return;
    const b = brochaActual(m); if (!b) { estado(tr("Añade una hoja de teselas para pintar.")); return; }
    if (b.celdas.some(x => descifrar(m, x)?.auto)) { estado(tr("Las autoteselas no se voltean: sus bordes se resuelven solos.")); return; }
    am.copiada = { mapa: m.id, brocha: voltearBrocha(b, como) }; if (am.herr !== "pincel" && am.herr !== "relleno" && am.herr !== "rect") am.herr = "pincel";
    pintarMapas(); estado(tr(como === "h" ? "Sello volteado en horizontal." : como === "v" ? "Sello volteado en vertical." : "Sello girado 90°."));
  };
  /** Elementos de la capa de objetos: añadir, mover en el orden, duplicar y borrar. */
  const anadirElemento = (tipo: string): void => {
    const m = mapaActual(), c = capaActual(); if (!m || !c?.elementos) return;
    const h = hojaActual(), pieza = h && am.sel.auto < 0 ? idDePieza(m, h, am.sel.y * columnasDeHoja(h) + am.sel.x, am.sel.w, am.sel.h) : Object.keys(m.piezas)[0] ?? "";
    if ((tipo === "banda" || tipo === "esparcir" || tipo === "pieza") && !pieza) { estado(tr("Elige primero una tesela de la hoja.")); return; }
    const zona = document.getElementById("zonaMapa"), cx = zona ? Math.round((zona.scrollLeft + zona.clientWidth / 3) / am.zoom) : 16, cy = zona ? Math.round((zona.scrollTop + zona.clientHeight / 3) / am.zoom) : 16;
    cambiar(() => { const els = c.elementos as Obj[]; els.push(crearElemento(tipo, limitar(cx, 0, m.lienzo.w - 16), limitar(cy, 0, m.lienzo.h - 16), pieza)); am.elemento = els.length - 1; am.herr = "seleccion"; });
  };
  const moverEnOrden = (d: number): void => { const c = capaActual(), i = am.elemento, j = i + d; if (!c?.elementos || i < 0 || j < 0 || j >= c.elementos.length) return; cambiar(() => { const els = c.elementos as Obj[]; const [e] = els.splice(i, 1); els.splice(j, 0, e); am.elemento = j; }); };
  /** Copia la selección de la capa activa: pasa a ser el sello del pincel. */
  export const copiarDeMapa = (cortar = false): void => {
    const m = mapaActual(), c = capaActual(), k = m ? mascaraActualMapa(m) : null; if (!m || !c?.celdas || !k) { estado(tr("Primero selecciona una zona.")); return; }
    // Con la varita o el lazo, lo que queda fuera de la selección no se pinta (el sello lleva huecos).
    const b = copiarCeldasConMascara(m, c, k); if (!b) return;
    am.copiada = { mapa: m.id, brocha: b };
    if (cortar) cambiar(() => { borrarCeldasConMascara(m, c, k); });
    am.herr = "pincel"; am.seleccion = null; am.mascara = null; pintarMapas(); estado(tr("Copiado: el pincel pinta ahora ese bloque."));
  };
  export const teclaEnMapas = (ev: KeyboardEvent): void => {
    const ctrl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase(), m = mapaActual(), c = capaActual(); if (!m) return;
    if (ctrl && (k === "c" || k === "x")) { ev.preventDefault(); copiarDeMapa(k === "x"); return; }
    if (ctrl || ev.altKey) return;
    const h = HERRAMIENTAS_MAPA.find(x => x.tecla.toLowerCase() === k); if (h) { am.herr = h.id; pintarMapas(); return; }
    const objetos = c?.elementos, el0 = objetos?.[am.elemento];
    if (el0 && objetos && ev.key.startsWith("Arrow")) { ev.preventDefault(); const q = ev.shiftKey ? m.tesela.w : 1, d = { ArrowLeft: [-q, 0], ArrowRight: [q, 0], ArrowUp: [0, -q], ArrowDown: [0, q] }[ev.key] ?? [0, 0]; cambiar(() => moverElemento(el0, d[0], d[1])); return; }
    // Flechas con una selección de casillas: mueven lo seleccionado una casilla.
    const ks = mascaraActualMapa(m);
    if (!el0 && ks && c?.celdas && ev.key.startsWith("Arrow")) { ev.preventDefault(); const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key] ?? [0, 0]; cambiar(() => { ponerMascaraMapa(moverCeldasConMascara(m, c, ks, d[0], d[1])); }); return; }
    if (k === "f") { voltearSello(ev.shiftKey ? "v" : "h"); return; }
    if (k === "t") { voltearSello("giro"); return; }
    if (ev.key === "Escape") { am.seleccion = null; am.mascara = null; am.copiada = null; am.elemento = -1; pintarMapas(); }
    else if (ev.key === "+" || ev.key === "=") { am.zoom = limitar(am.zoom + 1, 1, 6); pintarMapas(); }
    else if (ev.key === "-") { am.zoom = limitar(am.zoom - 1, 1, 6); pintarMapas(); }
    else if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      const e = m.eventos.find(x => x.id === am.evento), s = am.seleccion;
      if (el0 && objetos) cambiar(() => { objetos.splice(am.elemento, 1); am.elemento = -1; });
      else if (am.herr === "evento" && e) cambiar(() => { m.eventos = m.eventos.filter(x => x !== e); am.evento = 0; });
      else if (s && c?.celdas) { const k = mascaraActualMapa(m); if (k) cambiar(() => { borrarCeldasConMascara(m, c, k); }); }
    }
  };

  // ---- Diálogos ----
  const dialogoMapa = (existente?: MapaJuego): void => {
    const p = app.proyecto, o = { nombre: existente?.nombre ?? tr("Mapa"), ancho: existente?.ancho ?? 20, alto: existente?.alto ?? 15, tw: existente?.tesela.w ?? hojaActual()?.tesela.w ?? 16, th: existente?.tesela.h ?? hojaActual()?.tesela.h ?? 16, padre: existente ? existente.padre ?? "" : mapaActual()?.id ?? "", dx: 0, dy: 0 };
    const posibles = mapasDe(p).filter(m => m !== existente).map(m => [m.id, m.nombre] as [string, string]);
    const cuerpo = el("div", { className: "campos ancho" },
      campoTexto("Nombre", o.nombre, v => { o.nombre = v || o.nombre; }, { id: "mpNombre" }), campoLista("Dentro de", o.padre, [["", tr("(raíz)")], ...posibles], v => { o.padre = v; }, { id: "mpPadre" }),
      campoNumero("Ancho en teselas", o.ancho, v => { o.ancho = limitar(Math.round(v), 1, 500); }, { id: "mpAncho", min: 1, max: 500 }), campoNumero("Alto en teselas", o.alto, v => { o.alto = limitar(Math.round(v), 1, 500); }, { id: "mpAlto", min: 1, max: 500 }),
      campoNumero("Ancho de tesela (px)", o.tw, v => { o.tw = limitar(Math.round(v), 2, 256); }, { id: "mpTw", min: 2, max: 256 }), campoNumero("Alto de tesela (px)", o.th, v => { o.th = limitar(Math.round(v), 2, 256); }, { id: "mpTh", min: 2, max: 256 }));
    if (existente) cuerpo.append(campoNumero("Desplazar el contenido en X", 0, v => { o.dx = Math.round(v); }, { id: "mpDx" }), campoNumero("Desplazar el contenido en Y", 0, v => { o.dy = Math.round(v); }, { id: "mpDy" }));
    abrirDialogo(existente ? "Propiedades del mapa" : "Mapa nuevo", cuerpo, [boton(existente ? "Aceptar" : "Crear", () => {
      cerrarDialogo();
      cambiar(() => {
        if (existente) {
          existente.nombre = o.nombre; existente.tesela = { w: o.tw, h: o.th };
          if (!cambiarPadreDeMapa(p, existente.id, o.padre || null)) estado(tr("Un mapa no puede colgar de sí mismo."));
          redimensionarMapa(existente, o.ancho, o.alto, o.dx, o.dy);
        } else { mapasDe(p).push(crearMapaJuego(p, o.nombre, o.ancho, o.alto, o.tw, o.th, o.padre || null)); am.mapa = mapasDe(p).length - 1; am.capa = ""; am.seleccion = null; }
      });
    }, { id: "mpAceptar", className: "principal" })]);
  };
  const dialogoHoja = (imagen: Mapa, nombre: string): void => {
    const o = { nombre, tw: mapaActual()?.tesela.w ?? 16, th: mapaActual()?.tesela.h ?? 16, margen: 0, sep: 0 };
    const cuerpo = el("div", { className: "campos ancho" }, campoTexto("Nombre", o.nombre, v => { o.nombre = v || o.nombre; }, { id: "hjNombre" }), el("p", { className: "nota" }, `${imagen.w} × ${imagen.h} px`),
      campoNumero("Ancho de tesela (px)", o.tw, v => { o.tw = Math.max(1, Math.round(v)); }, { id: "hjTw", min: 1 }), campoNumero("Alto de tesela (px)", o.th, v => { o.th = Math.max(1, Math.round(v)); }, { id: "hjTh", min: 1 }),
      campoNumero("Margen", 0, v => { o.margen = Math.max(0, Math.round(v)); }, { id: "hjMargen", min: 0 }), campoNumero("Separación", 0, v => { o.sep = Math.max(0, Math.round(v)); }, { id: "hjSep", min: 0 }));
    abrirDialogo("Hoja de teselas", cuerpo, [boton("Añadir", () => { cerrarDialogo(); cambiar(() => { am.hoja = crearHoja(app.proyecto, o.nombre, imagen, o.tw, o.th, o.margen, o.sep).id; am.sel = { x: 0, y: 0, w: 1, h: 1, auto: -1 }; }); }, { id: "hjAnadir", className: "principal" })]);
  };
  /** Abre un archivo «tesela-map» y lo añade al proyecto. */
  export const abrirTeselaMap = (texto: string, nombre: string): boolean => {
    try {
      const bruto = JSON.parse(texto) as unknown; let r: ResultadoTesela | null = null;
      cambiar(() => { r = importarTeselaMap(app.proyecto, bruto, nombre); am.mapa = mapasDe(app.proyecto).length - 1; am.capa = ""; });
      const res = r as ResultadoTesela | null; if (res) estado(`${tr("Mapa de TESELA abierto:")} ${res.mapa.nombre} · ${tr(res.convertido ? "convertido a capas de teselas" : "conservado como capas de objetos")}`);
      app.modulo = "mapas"; pintarTodo(); return true;
    } catch (e) { alert(`${tr("No se pudo abrir el mapa.")}\n${e instanceof SyntaxError ? tr("El archivo no es un JSON válido.") : tr((e as Error).message)}`); return false; }
  };

  /** Crear o cambiar una autotesela: nombre, tipo (suelo, pared o cascada) y animación. */
  const dialogoAutotesela = (h: Hoja, existente?: Autotesela): void => {
    const o = { nombre: existente?.nombre ?? tr("nueva"), tipo: tipoDeAuto(existente) as string, cuadros: num(existente?.cuadros, 1), ms: num(existente?.ms, 250) };
    const x = existente?.x ?? am.sel.x, y = existente?.y ?? am.sel.y;
    const cuerpo = el("div", { className: "campos ancho" }, campoTexto("Nombre", o.nombre, v => { o.nombre = v || o.nombre; }, { id: "autoNombre" }),
      campoLista("Tipo", o.tipo, TIPOS_DE_AUTO.map(t => [t.id, tr(t.nombre)] as [string, string]), v => { o.tipo = v; }, { id: "autoTipo" }),
      campoNumero("Cuadros de animación", o.cuadros, v => { o.cuadros = limitar(Math.round(v), 1, 16); }, { id: "autoCuadros", min: 1, max: 16 }), campoNumero("ms por cuadro", o.ms, v => { o.ms = limitar(Math.round(v), 30, 10000); }, { id: "autoMs", min: 30, step: 10 }),
      el("p", { className: "nota" }, `${tr("Esquina del bloque en la hoja:")} ${x}, ${y}`));
    abrirDialogo(existente ? "Autotesela" : "Autotesela nueva", cuerpo, [boton(existente ? "Aceptar" : "Crear", () => {
      const md = medidaDeAuto({ tipo: o.tipo as TipoDeAuto } as Autotesela), cascada = o.tipo === "cascada", w = md.w * (cascada ? 1 : o.cuadros), hh = md.h * (cascada ? o.cuadros : 1);
      if (x + w > columnasDeHoja(h) || y + hh > filasDeHoja(h)) { alert(`${tr("El bloque no cabe en la hoja: necesita")} ${w} × ${hh} ${tr("teselas desde la elegida.")}`); return; }
      cerrarDialogo();
      cambiar(() => {
        const a: Autotesela = existente ?? { id: idLibre(aId(o.nombre, "auto"), h.autoteselas.map(q => q.id)), nombre: o.nombre, x, y };
        a.nombre = o.nombre; if (o.tipo === "suelo") delete a.tipo; else a.tipo = o.tipo as TipoDeAuto;
        if (o.cuadros > 1) { a.cuadros = o.cuadros; a.ms = o.ms; } else { delete a.cuadros; delete a.ms; }
        if (!existente) { h.autoteselas.push(a); am.sel.auto = h.autoteselas.length - 1; }
      });
    }, { id: "autoAceptar", className: "principal" })]);
  };
  /** Animar una tesela: ella y las `cuadros − 1` que la siguen en su fila se turnan cada `ms`. */
  const dialogoAnimada = (h: Hoja): void => {
    const t = am.sel.y * columnasDeHoja(h) + am.sel.x, ya = animadasDeHoja(h).find(a => a.t === t), o = { cuadros: ya?.cuadros ?? Math.max(2, am.sel.w), ms: ya?.ms ?? 250 };
    const cuerpo = el("div", { className: "campos ancho" }, el("p", { className: "nota" }, `${tr("Tesela")} ${t} (${am.sel.x}, ${am.sel.y})`),
      campoNumero("Cuadros de animación", o.cuadros, v => { o.cuadros = limitar(Math.round(v), 2, 16); }, { id: "animCuadros", min: 2, max: 16 }), campoNumero("ms por cuadro", o.ms, v => { o.ms = limitar(Math.round(v), 30, 10000); }, { id: "animMs", min: 30, step: 10 }));
    const botones = [boton("Aceptar", () => {
      if (am.sel.x + o.cuadros > columnasDeHoja(h)) { alert(tr("Los cuadros de la animación deben caber en la misma fila de la hoja.")); return; }
      cerrarDialogo(); cambiar(() => { const lista = animadasDeHoja(h).filter(a => a.t !== t); lista.push({ t, cuadros: o.cuadros, ms: o.ms }); h.animadas = lista; });
    }, { id: "animAceptar", className: "principal" })];
    if (ya) botones.unshift(boton("Quitar animación", () => { cerrarDialogo(); cambiar(() => { const lista = animadasDeHoja(h).filter(a => a.t !== t); if (lista.length) h.animadas = lista; else delete h.animadas; }); }, { id: "animQuitar" }));
    abrirDialogo("Tesela animada", cuerpo, botones);
  };
  /** Campos de un elemento de la capa de objetos, según su tipo. */
  const camposDeElemento = (m: MapaJuego, e: Obj): HTMLElement => {
    const k = claveDeElemento(e), piezas = Object.keys(m.piezas).map(id => [id, id] as [string, string]), caja = el("div", { className: "campos", id: "camposElemento" });
    const listaNum = (v: unknown): string => (Array.isArray(v) ? v : []).map(x => String(x)).join(", "), leerNums = (t: string): number[] => t.split(/[,;\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
    const campo = (clave: string, nombre: string, tipo: "num" | "color" | "texto" | "casilla" | "lista" | "pieza" | "piezas", defecto: unknown = 0): void => {
      const v = e[clave] ?? defecto, id = `el_${clave}`;
      if (tipo === "num") caja.append(campoNumero(nombre, num(v), x => cambiar(() => { e[clave] = Math.round(x * 100) / 100; }), { id, step: clave === "alfa" || clave === "escala" ? 0.05 : 1 }));
      else if (tipo === "color") { const i = el("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cad(v)) ? cad(v) : "#26394d", id }); i.onchange = () => cambiar(() => { e[clave] = i.value; }); caja.append(el("label", { className: "campo" }, el("span", null, tr(nombre)), i)); }
      else if (tipo === "texto") caja.append(campoTexto(nombre, cad(v), x => cambiar(() => { e[clave] = x; }), { id }));
      else if (tipo === "casilla") caja.append(campoCasilla(nombre, v === true, x => cambiar(() => { e[clave] = x; }), { id }));
      else if (tipo === "lista") caja.append(campoTexto(nombre, listaNum(v), x => { const n = leerNums(x); if (n.length) cambiar(() => { e[clave] = n; }); }, { id }));
      else if (tipo === "pieza") caja.append(campoLista(nombre, cad(v), piezas.length ? piezas : [["", "—"]], x => cambiar(() => { e[clave] = x; }), { id }));
      else caja.append(campoTexto(nombre, Array.isArray(v) ? v.join(", ") : cad(v), x => { const ids = x.split(/[,;\s]+/).filter(Boolean); if (ids.length) cambiar(() => { e[clave] = ids.length > 1 ? ids : ids[0]; }); }, { id, title: tr("Una pieza o varias separadas por comas") }));
    };
    if (k === "pieza") { campo("pieza", "Pieza", "pieza"); campo("x", "X", "num"); campo("y", "Y", "num"); campo("escala", "Escala", "num", 1); campo("voltear", "Voltear", "casilla"); }
    else if (k === "banda") { campo("banda", "Piezas", "piezas"); campo("y", "Y", "num"); campo("x0", "Desde X", "num"); campo("x1", "Hasta X", "num", 640); campo("escala", "Escala", "num", 1); campo("hueco", "Hueco", "num", 1); campo("voltear_azar", "Voltear una de cada dos", "casilla"); }
    else if (k === "esparcir") { campo("esparcir", "Piezas", "piezas"); campo("zona", "Zona (x, y, ancho, alto)", "lista"); campo("n", "Cantidad", "num", 8); campo("semilla", "Semilla", "num", 1); campo("escala", "Escala", "num", 1); campo("voltear", "Voltear al azar", "casilla"); }
    else if (k === "rect") { campo("rect", "Rectángulo (x0, y0, x1, y1)", "lista"); campo("color", "Color", "color"); }
    else if (k === "degradado") { campo("degradado", "Degradado (x, y0, ancho, y1)", "lista"); campo("de", "Color de arriba", "color"); campo("a", "Color de abajo", "color"); }
    else if (k === "texto") { campo("texto", "Texto", "texto"); campo("x", "X", "num"); campo("y", "Y", "num"); campo("escala", "Escala", "num", 1); campo("color", "Color", "color"); campo("sombra", "Sombra", "casilla"); }
    else if (k === "halo") { campo("halo", "Centro (x, y)", "lista"); campo("radio", "Radio", "num", 32); campo("color", "Color", "color"); }
    campo("alfa", "Opacidad (0–1)", "num", k === "halo" ? 0.15 : 1);
    return caja;
  };

  // ---- Paneles ----
  const panelIzquierdo = (): HTMLElement => {
    const p = app.proyecto, c = el("aside", { className: "panel izquierda" }), m = mapaActual();
    const archivoMapa = el("input", { type: "file", accept: ".json,application/json", hidden: true, id: "archivoTesela" });
    archivoMapa.onchange = () => { const f = archivoMapa.files?.[0]; archivoMapa.value = ""; if (f) void f.text().then(t => abrirTeselaMap(t, f.name)); };
    c.append(el("div", null, titulo("MAPAS", boton("＋ Mapa", () => dialogoMapa(), { id: "nuevoMapa" }), boton("Abrir TESELA", () => archivoMapa.click(), { id: "abrirTesela", title: tr("Añade al proyecto un mapa «tesela-map» de TESELA Studio") })), archivoMapa));
    const arbol = el("div", { className: "lista", id: "arbolMapas" }), inicio = inicioDe(p);
    for (const { mapa, nivel } of arbolDeMapas(p)) arbol.append(el("button", { type: "button", className: `elemento${mapa === m ? " activo" : ""}`, "data-mapa": mapa.id, style: `padding-left:${6 + nivel * 12}px`, onclick: () => { am.mapa = mapasDe(p).indexOf(mapa); am.capa = ""; am.seleccion = null; am.evento = 0; pintarMapas(); } }, el("span", null, `${inicio.mapa === mapa.id ? "▶ " : ""}${mapa.nombre}`), el("small", null, `${mapa.ancho}×${mapa.alto}`)));
    if (!mapasDe(p).length) arbol.append(el("p", { className: "nota" }, tr("Aún no hay mapas. Crea uno o abre un mapa de TESELA.")));
    c.append(arbol);
    if (m) c.append(el("div", { className: "fila" }, boton("Propiedades", () => dialogoMapa(m), { id: "propiedadesMapa" }), boton("Duplicar", () => cambiar(() => { const copia = clonar(m); copia.id = idLibre(m.id, mapasDe(p).map(x => x.id)); copia.nombre = `${m.nombre} 2`; mapasDe(p).push(copia); am.mapa = mapasDe(p).length - 1; }), { id: "duplicarMapa" }),
      boton("Borrar", () => { const usos = usosEnEventos(p, { tipo: "mapa", id: m.id }), aviso = (inicio.mapa === m.id ? `\n${tr("Es el mapa donde empieza el jugador.")}` : "") + (usos.length ? `\n${tr("Lo usan estos eventos (teletransportes):")} ${usos.join("; ")}` : ""); if (confirm(`${tr("¿Borrar el mapa?")} ${m.nombre}${aviso}`)) cambiar(() => borrarMapa(p, m.id)); }, { id: "borrarMapa" })));
    // Hojas y selector de teselas.
    const archivoHoja = el("input", { type: "file", accept: "image/*", hidden: true, id: "archivoHoja" });
    archivoHoja.onchange = () => { const f = archivoHoja.files?.[0]; archivoHoja.value = ""; if (f) void leerImagen(f).then(img => dialogoHoja(img, f.name.replace(/\.[^.]+$/, ""))).catch(() => alert(tr("No se pudo leer la imagen."))); };
    c.append(el("div", null, titulo("HOJAS DE TESELAS", boton("＋ Hoja", () => archivoHoja.click(), { id: "nuevaHoja" }), boton("＋ Muestra", () => cambiar(() => { am.hoja = crearHojaDeMuestra(p).id; am.sel = { x: 0, y: 0, w: 1, h: 1, auto: -1 }; }), { id: "hojaMuestra", title: tr("Añade una hoja de ejemplo con suelos, objetos, autoteselas de suelo, pared y cascada, y teselas animadas") })), archivoHoja));
    const hojas = Object.values(hojasDe(p)).filter(esHoja), h = hojaActual();
    if (!h) { c.append(el("p", { className: "nota" }, tr("Añade una hoja (una imagen con las teselas en rejilla) o usa la de muestra."))); return c; }
    c.append(campoLista("Hoja", h.id, hojas.map(x => [x.id, x.nombre]), v => { am.hoja = v; am.sel = { x: 0, y: 0, w: 1, h: 1, auto: -1 }; am.copiada = null; pintarMapas(); }, { id: "hojaActual" }));
    const lienzo = el("canvas", { id: "lienzoHoja", className: "selector-teselas" });
    let arrastre: { x: number; y: number } | null = null;
    const celda = (ev: PointerEvent): { x: number; y: number } => { const r = lienzo.getBoundingClientRect(), z = Number(lienzo.dataset.zoom ?? 1) * r.width / lienzo.width; return { x: limitar(Math.floor(((ev.clientX - r.left) / z - h.margen) / (h.tesela.w + h.separacion)), 0, columnasDeHoja(h) - 1), y: limitar(Math.floor(((ev.clientY - r.top) / z - h.margen) / (h.tesela.h + h.separacion)), 0, filasDeHoja(h) - 1) }; };
    lienzo.onpointerdown = ev => { lienzo.setPointerCapture(ev.pointerId); arrastre = celda(ev); am.sel = { ...arrastre, w: 1, h: 1, auto: -1 }; am.copiada = null; pintarSelectorDeTeselas(); };
    lienzo.onpointermove = ev => { if (!arrastre) return; const q = celda(ev); am.sel = { x: Math.min(arrastre.x, q.x), y: Math.min(arrastre.y, q.y), w: Math.abs(q.x - arrastre.x) + 1, h: Math.abs(q.y - arrastre.y) + 1, auto: -1 }; pintarSelectorDeTeselas(); };
    lienzo.onpointerup = () => { arrastre = null; if (am.herr !== "pincel" && am.herr !== "relleno" && am.herr !== "rect") am.herr = "pincel"; pintarMapas(); };
    c.append(el("div", { className: "caja-teselas" }, lienzo));
    const autos = el("div", { className: "autoteselas", id: "autoteselas" });
    h.autoteselas.forEach((a, i) => {
      const mini = miniatura(recortar(h.imagen, rectDeTesela(h, a.y * columnasDeHoja(h) + a.x).x, rectDeTesela(h, a.y * columnasDeHoja(h) + a.x).y, h.tesela.w, h.tesela.h), 32, 32);
      autos.append(el("button", { type: "button", className: am.sel.auto === i && !am.copiada ? "activo" : "", "data-auto": a.id, title: a.nombre, onclick: () => { am.sel = { ...am.sel, auto: i }; am.copiada = null; if (am.herr !== "relleno" && am.herr !== "rect") am.herr = "pincel"; pintarMapas(); } }, mini, el("small", null, tr(a.nombre))));
    });
    c.append(titulo("AUTOTESELAS", boton("＋", () => dialogoAutotesela(h), { id: "nuevaAuto", title: tr("Define una autotesela con el bloque que empieza en la tesela elegida") }),
      boton("✎", () => { const a = h.autoteselas[am.sel.auto]; if (a) dialogoAutotesela(h, a); }, { id: "editarAuto", title: tr("Cambiar el tipo o la animación de la autotesela elegida"), disabled: am.sel.auto < 0 }),
      boton("✕", () => { const a = h.autoteselas[am.sel.auto]; if (!a) return; if (confirm(`${tr("¿Quitar la autotesela? Las celdas que la usan quedarán vacías.")} ${a.nombre}`)) cambiar(() => { const i = am.sel.auto; for (const mm of mapasDe(p)) { const hi = mm.hojas.indexOf(h.id); if (hi < 0) continue; for (const cc of mm.capas) if (cc.celdas) cc.celdas = cc.celdas.map(x => { const d = descifrar(mm, x); if (!d || !d.auto || d.hoja !== h.id) return x; return d.t === i ? 0 : d.t > i ? x - 1 : x; }); } h.autoteselas.splice(i, 1); am.sel.auto = -1; }); }, { id: "borrarAuto", title: tr("Quitar la autotesela elegida") })), autos,
      el("p", { className: "nota" }, tr("Una autotesela de suelo es un bloque de 2 × 3 teselas (suelta, esquinas interiores y parche de 2 × 2); la de pared, de 2 × 2 (borde fuera y relleno dentro); la de cascada, de 2 × 1. Al pintar, los bordes se resuelven solos. Con varios cuadros, la animación sigue hacia la derecha (hacia abajo en las cascadas).")));
    const animada = animadasDeHoja(h).find(a => a.t === am.sel.y * columnasDeHoja(h) + am.sel.x);
    c.append(titulo("TESELAS ANIMADAS", boton(animada ? "✎" : "＋", () => dialogoAnimada(h), { id: "animarTesela", title: tr("Anima la tesela elegida con las que la siguen en su fila") })),
      el("p", { className: "nota", id: "notaAnimadas" }, animadasDeHoja(h).length ? `${animadasDeHoja(h).length} ${tr("teselas animadas (marcadas en naranja en la hoja).")}` : tr("Elige una tesela y pulsa ＋: ella y las que la siguen en su fila se turnan al jugar.")));
    c.append(el("div", { className: "fila" }, boton("Borrar hoja", () => { const usos = mapasQueUsanHoja(p, h.id), enEventos = usosEnEventos(p, { tipo: "hoja", id: h.id }); if (confirm(`${tr("¿Borrar la hoja?")} ${h.nombre}${usos.length ? `\n${tr("La usan estos mapas, que perderán esas teselas:")} ${usos.join(", ")}` : ""}${enEventos.length ? `\n${tr("Y estos eventos como gráfico:")} ${enEventos.join("; ")}` : ""}`)) cambiar(() => { delete p.hojas[h.id]; am.hoja = ""; }); }, { id: "borrarHoja" })));
    return c;
  };
  /** Lista y campos de los elementos de una capa de objetos (los de TESELA), con su fondo, su repetición y su oscurecido. */
  const panelDeObjetos = (m: MapaJuego, capa: CapaMapa): HTMLElement => {
    const c = el("div", { className: "objetos-capa", id: "panelObjetos" }), els = capa.elementos ?? [];
    const fondo = el("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cad(capa.fondo)) ? cad(capa.fondo) : "#000000", id: "fondoCapa" }); fondo.onchange = () => cambiar(() => { capa.fondo = fondo.value; });
    c.append(el("div", { className: "campos" }, el("label", { className: "campo" }, el("span", null, tr("Fondo")), fondo),
      campoCasilla("Con fondo", typeof capa.fondo === "string", v => cambiar(() => { if (v) capa.fondo = fondo.value; else delete capa.fondo; }), { id: "conFondoCapa" }),
      campoNumero("Repetir cada (px)", num(capa.periodo), v => cambiar(() => { const n = Math.max(0, Math.round(v)); if (n) capa.periodo = n; else delete capa.periodo; }), { id: "periodoCapa", min: 0, title: tr("0 = no se repite; si no, la capa se repite en horizontal cada tantos píxeles") }),
      campoNumero("Oscurecer (0–0,8)", num(capa.oscurecer), v => cambiar(() => { const o = limitar(v, 0, 0.8); if (o) capa.oscurecer = o; else delete capa.oscurecer; }), { id: "oscurecerCapa", step: 0.05, min: 0, max: 0.8 })));
    c.append(titulo("ELEMENTOS", boton("↑", () => moverEnOrden(1), { id: "subirElemento", title: tr("Dibujar por encima"), disabled: am.elemento < 0 || am.elemento >= els.length - 1 }), boton("↓", () => moverEnOrden(-1), { id: "bajarElemento", title: tr("Dibujar por debajo"), disabled: am.elemento <= 0 }),
      boton("⧉", () => { const e = els[am.elemento]; if (e) cambiar(() => { const copia = clonar(e); moverElemento(copia, m.tesela.w, m.tesela.h); els.splice(am.elemento + 1, 0, copia); am.elemento++; }); }, { id: "duplicarElemento", title: tr("Duplicar el elemento"), disabled: am.elemento < 0 }),
      boton("✕", () => { if (els[am.elemento]) cambiar(() => { els.splice(am.elemento, 1); am.elemento = -1; }); }, { id: "borrarElemento", title: tr("Borrar el elemento"), disabled: am.elemento < 0 })));
    const anadir = el("div", { className: "fila anadir-elementos" });
    for (const [tipo, nombre] of [["pieza", "＋ Pieza"], ["banda", "＋ Banda"], ["esparcir", "＋ Esparcir"], ["rect", "＋ Rectángulo"], ["degradado", "＋ Degradado"], ["texto", "＋ Texto"], ["halo", "＋ Halo"]] as [string, string][]) anadir.append(boton(nombre, () => anadirElemento(tipo), { "data-anadir-elemento": tipo }));
    c.append(anadir);
    const lista = el("div", { className: "lista elementos", id: "listaElementos" });
    for (let i = els.length - 1; i >= 0; i--) { const e = els[i], k = claveDeElemento(e); lista.append(el("button", { type: "button", className: `elemento${i === am.elemento ? " activo" : ""}`, "data-elemento": String(i), onclick: () => { am.elemento = i; am.herr = "seleccion"; pintarMapas(); } }, el("span", null, `${i + 1}. ${tr(NOMBRES_ELEMENTO[k] ?? k)}`), el("small", null, k === "texto" ? cad(e.texto).slice(0, 14) : k === "pieza" ? cad(e.pieza).slice(0, 14) : ""))); }
    if (!els.length) lista.append(el("p", { className: "nota" }, tr("Capa vacía. Con el pincel se colocan piezas de la hoja; con los botones, los demás elementos de TESELA.")));
    c.append(lista);
    const e = els[am.elemento]; if (e) c.append(camposDeElemento(m, e));
    c.append(el("p", { className: "nota" }, tr("Selección (M): elige y arrastra un elemento (con Mayús, de casilla en casilla). Flechas: moverlo. Supr: borrarlo. Se dibujan en su orden, de abajo arriba.")));
    return c;
  };
  const NOMBRES_ELEMENTO: Record<string, string> = { pieza: "Pieza", banda: "Banda", esparcir: "Esparcir", rect: "Rectángulo", degradado: "Degradado", texto: "Texto", halo: "Halo" };
  const panelDerecho = (): HTMLElement => {
    const c = el("aside", { className: "panel derecha" }), m = mapaActual(); if (!m) return c;
    const capa = capaActual(), i = capa ? m.capas.indexOf(capa) : -1;
    const mover = (d: number): void => { const j = i + d; if (i < 0 || j < 0 || j >= m.capas.length) return; cambiar(() => { const [x] = m.capas.splice(i, 1); m.capas.splice(j, 0, x); }); };
    const nueva = (tipo: "teselas" | "objetos"): void => { const nombre = prompt(tr("Nombre de la capa"), tr("nueva")); if (!nombre) return; cambiar(() => { const n = crearCapaMapa(m, nombre, tipo); m.capas.splice(i + 1, 0, n); am.capa = n.id; }); };
    c.append(titulo("CAPAS", boton("＋", () => nueva("teselas"), { id: "nuevaCapaMapa", title: tr("Añadir capa de teselas") }), boton("＋ obj", () => nueva("objetos"), { id: "nuevaCapaObjetos", title: tr("Añadir capa de objetos sueltos, como las de TESELA") }),
      boton("↑", () => mover(1), { id: "subirCapaMapa", title: tr("Subir capa") }), boton("↓", () => mover(-1), { id: "bajarCapaMapa", title: tr("Bajar capa") }),
      boton("✎", () => { if (!capa) return; const n = prompt(tr("Nombre de la capa"), capa.nombre); if (n) cambiar(() => { capa.nombre = n; }); }, { id: "renombrarCapaMapa", title: tr("Renombrar capa") }),
      boton("✕", () => { if (!capa) return; if (m.capas.length < 2) { estado(tr("Debe quedar al menos una capa.")); return; } if (confirm(`${tr("¿Borrar la capa y todo lo dibujado en ella?")} ${capa.nombre}`)) cambiar(() => { m.capas.splice(i, 1); am.capa = ""; }); }, { id: "borrarCapaMapa", title: tr("Borrar capa") })));
    const lista = el("div", { className: "lista capas", id: "capasMapa" });
    for (const x of m.capas.slice().reverse()) lista.append(el("div", { className: `capa${x === capa ? " activo" : ""}`, "data-capa-mapa": x.id },
      el("button", { type: "button", className: `ojo${x.visible ? "" : " apagado"}`, "data-ojo-mapa": x.id, title: tr("Mostrar u ocultar"), onclick: () => cambiar(() => { x.visible = !x.visible; }) }, x.visible ? "●" : "○"),
      el("button", { type: "button", className: "nombre", onclick: () => { am.capa = x.id; pintarMapas(); } }, `${tr(x.nombre)}${x.tipo === "objetos" ? ` · ${tr("objetos")}` : ""}`)));
    c.append(lista);
    if (capa) c.append(el("div", { className: "campos" },
      campoNumero("Parallax", capa.parallax, v => cambiar(() => { capa.parallax = Math.round(v * 100) / 100; }), { id: "parallaxCapa", step: 0.05, title: tr("1 = se mueve con el mapa; menos de 1 = fondo lejano; más de 1 = primer plano") }),
      campoNumero("Opacidad %", Math.round(num(capa.opacidad, 1) * 100), v => cambiar(() => { const o = limitar(v, 0, 100) / 100; if (o >= 1) delete capa.opacidad; else capa.opacidad = o; }), { id: "opacidadCapaMapa", min: 0, max: 100, step: 5 }),
      campoCasilla("Por encima de los personajes", capa.encima === true || (capa.encima === undefined && capa.id === "encima"), v => cambiar(() => { capa.encima = v; }), { id: "capaEncima", title: tr("En el juego, esta capa se dibuja por delante del jugador y de los eventos") })),
      ...(capa.tipo === "objetos" ? [panelDeObjetos(m, capa)] : []));
    c.append(titulo("EVENTOS"));
    const evs = el("div", { className: "lista", id: "eventosMapa" });
    for (const e of m.eventos) evs.append(el("button", { type: "button", className: `elemento${e.id === am.evento ? " activo" : ""}`, "data-evento": String(e.id), onclick: () => { am.evento = e.id; am.herr = "evento"; pintarMapas(); } }, el("span", null, e.nombre), el("small", null, `${e.x}, ${e.y}`)));
    if (!m.eventos.length) evs.append(el("p", { className: "nota" }, tr("Con la herramienta Evento, pulsa en una casilla para crear un marcador.")));
    c.append(evs);
    const e = m.eventos.find(x => x.id === am.evento);
    if (e) c.append(el("div", { className: "campos" }, campoTexto("Nombre", e.nombre, v => { if (v) cambiar(() => { e.nombre = v; }); }, { id: "eventoNombre" }), el("span", null),
      campoNumero("X", e.x, v => cambiar(() => { e.x = limitar(Math.round(v), 0, m.ancho - 1); }), { id: "eventoX", min: 0, max: m.ancho - 1 }), campoNumero("Y", e.y, v => cambiar(() => { e.y = limitar(Math.round(v), 0, m.alto - 1); }), { id: "eventoY", min: 0, max: m.alto - 1 })),
      el("div", { className: "fila" }, boton("Editar evento", () => abrirEditorDeEvento(m.id, e.id), { id: "editarEvento", className: "principal" }), boton("Borrar evento", () => cambiar(() => { m.eventos = m.eventos.filter(x => x !== e); am.evento = 0; }), { id: "borrarEvento" })));
    c.append(el("p", { className: "nota", id: "avisoEventos" }, tr("Doble clic en un evento del mapa para editar sus páginas y comandos.")));
    const ini = inicioDe(app.proyecto), mi = mapasDe(app.proyecto).find(x => x.id === ini.mapa);
    c.append(titulo("INICIO DEL JUGADOR"), el("p", { className: "nota", id: "inicioJugador" }, mi ? `${mi.nombre} (${ini.x}, ${ini.y})` : tr("Sin fijar. Usa la herramienta Inicio y pulsa en una casilla.")));
    return c;
  };
  const centro = (): HTMLElement => {
    const m = mapaActual(), c = el("section", { className: "centro" }), barra = el("nav", { className: "herramientas", id: "herramientasMapa" });
    for (const h of HERRAMIENTAS_MAPA) barra.append(el("button", { type: "button", className: am.herr === h.id ? "activo" : "", "data-herramienta-mapa": h.id, title: `${tr(h.nombre)} (${h.tecla})`, onclick: () => { am.herr = h.id; pintarMapas(); } }, tr(h.nombre), " ", el("kbd", null, h.tecla)));
    barra.append(el("span", { className: "separador" }));
    const sello = el("canvas", { id: "selloMapa", className: "sello-mapa", width: 48, height: 48, title: tr("Sello con el que pinta el pincel") });
    barra.append(sello, boton("↔", () => voltearSello("h"), { id: "voltearSelloH", title: tr("Voltear el sello en horizontal (F)") }), boton("↕", () => voltearSello("v"), { id: "voltearSelloV", title: tr("Voltear el sello en vertical (Mayús+F)") }), boton("⟳", () => voltearSello("giro"), { id: "girarSello", title: tr("Girar el sello 90° (T)") }));
    if (m) requestAnimationFrame(() => pintarSello(sello, m));
    if (am.herr === "varita") barra.append(campoCasilla("Contigua", am.contigua, v => { am.contigua = v; }, { id: "contiguaMapa", title: tr("Sin marcar, elige todas las casillas iguales de la capa") }));
    if (am.herr === "region") barra.append(campoNumero("Región n.º", am.region, v => { am.region = limitar(Math.round(v), 1, 255); }, { id: "regionActual", min: 1, max: 255, className: "corto", title: tr("Mayús + arrastrar borra la región") }));
    barra.append(el("span", { className: "grupo" }, boton("−", () => { am.zoom = limitar(am.zoom - 1, 1, 6); pintarMapas(); }, { id: "zoomMapaMenos", title: tr("Alejar") }), el("span", { className: "zoom", id: "zoomMapa" }, `${am.zoom}×`), boton("+", () => { am.zoom = limitar(am.zoom + 1, 1, 6); pintarMapas(); }, { id: "zoomMapaMas", title: tr("Acercar") })),
      campoCasilla("Rejilla", am.rejilla, v => { am.rejilla = v; pintarLienzoMapa(); }, { id: "rejillaMapa" }), campoCasilla("Ver paso y regiones", am.verPaso, v => { am.verPaso = v; pintarLienzoMapa(); }, { id: "verPaso" }));
    if (m && m.capas.some(x => x.parallax !== 1)) { const r = el("input", { type: "range", min: "0", max: String(m.lienzo.w), value: String(am.camara), id: "camaraMapa", title: tr("Mueve la cámara para probar el parallax de las capas") }); r.oninput = () => { am.camara = Number(r.value); pintarLienzoMapa(); }; barra.append(el("label", { className: "campo" }, el("span", null, tr("Cámara")), r)); } else am.camara = 0;
    c.append(barra);
    const zona = el("div", { className: "zona-lienzo", id: "zonaMapa" });
    if (m) { const lienzo = el("canvas", { id: "lienzoMapa", className: "lienzo-mapa" }); lienzo.onpointerdown = bajarEnMapa; lienzo.onpointermove = moverEnMapa; lienzo.onpointerup = subirEnMapa; lienzo.onpointercancel = subirEnMapa; lienzo.oncontextmenu = ev => ev.preventDefault(); zona.append(el("div", { id: "cajaMapa", className: "caja-mapa" }, lienzo)); zona.onscroll = () => { const mm = mapaActual(); if (mm && (mm.lienzo.w * am.zoom > LIMITE_LIENZO || mm.lienzo.h * am.zoom > LIMITE_LIENZO || mm.lienzo.w * mm.lienzo.h * am.zoom * am.zoom > LIMITE_AREA)) pintarLienzoMapa(); }; }
    else zona.append(el("div", { className: "sin-personaje" }, el("p", null, tr("Crea un mapa con «＋ Mapa» o abre un mapa de TESELA para empezar."))));
    c.append(zona, el("footer", { className: "pie" }, el("span", { id: "estadoMapa" }, document.getElementById("estado")?.textContent ?? ""), el("span", { id: "posicionMapa" })));
    return c;
  };
  /** Vista del sello del pincel, con su volteo. */
  const pintarSello = (lienzo: HTMLCanvasElement, m: MapaJuego): void => {
    const g = lienzo.getContext("2d") as CanvasRenderingContext2D, b = brochaActual(m); g.clearRect(0, 0, lienzo.width, lienzo.height); if (!b) return;
    const w = b.w * m.tesela.w, h = b.h * m.tesela.h, esc = Math.min(lienzo.width / w, lienzo.height / h), tmp = document.createElement("canvas"); tmp.width = w; tmp.height = h;
    const t = tmp.getContext("2d") as CanvasRenderingContext2D; t.imageSmoothingEnabled = false;
    b.celdas.forEach((codigo, i) => { const d = descifrar(m, codigo), hj = d ? hojasDe(app.proyecto)[d.hoja] : undefined; if (d && esHoja(hj)) pintarCeldaEnLienzo(t, hj, d, (i % b.w) * m.tesela.w, Math.floor(i / b.w) * m.tesela.h, d.auto ? cuartosDeAuto(() => false, tipoDeAuto(hj.autoteselas[d.t])) : undefined, relojDeMapas); });
    g.imageSmoothingEnabled = false; g.drawImage(tmp, (lienzo.width - w * esc) / 2, (lienzo.height - h * esc) / 2, w * esc, h * esc);
  };
  /** Reloj de las teselas animadas del editor: solo se mueve si el mapa que se ve tiene alguna. */
  let reloj = 0;
  const hayAnimadas = (m: MapaJuego): boolean => m.hojas.some(id => { const h = hojasDe(app.proyecto)[id]; return esHoja(h) && (animadasDeHoja(h).length > 0 || h.autoteselas.some(a => num(a.cuadros) > 1)); });
  const animarMapa = (): void => {
    const m = mapaActual();
    if (app.modulo === "mapas" && m && hayAnimadas(m) && document.getElementById("lienzoMapa")) { relojDeMapas = Math.floor(performance.now()); pintarLienzoMapa(); }
    else { clearInterval(reloj); reloj = 0; }
  };
  /** Repinta el módulo de mapas entero, conservando el desplazamiento de sus paneles. */
  export const pintarMapas = (): void => {
    const c = $("otroModulo"); if (app.modulo !== "mapas") return;
    sanearMapas(); lienzosDeCapa.clear();
    const viejos = [...c.querySelectorAll<HTMLElement>(".panel, .zona-lienzo")].map(e => [e.scrollLeft, e.scrollTop]);
    vaciar(c).className = "taller mapas"; c.append(panelIzquierdo(), centro(), panelDerecho());
    [...c.querySelectorAll<HTMLElement>(".panel, .zona-lienzo")].forEach((e, i) => { if (viejos[i]) { e.scrollLeft = viejos[i][0]; e.scrollTop = viejos[i][1]; } });
    pintarSelectorDeTeselas(); pintarLienzoMapaYa();
    const m = mapaActual(); if (m && hayAnimadas(m) && !reloj) reloj = window.setInterval(animarMapa, 100);
  };
}
