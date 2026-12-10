// Pantalla del juego: pinta el motor en un canvas y lo conecta al teclado, a la pantalla táctil, al sonido y a la partida guardada.
// No depende del editor: lo usan la prueba de juego y el juego exportado.
namespace Retablo {
  export let juegoActual: Juego | null = null;
  /** Pinta un mapa de píxeles en un canvas (del tamaño exacto del mapa). */
  export const mapaACanvas = (m: Mapa, canvas?: HTMLCanvasElement): HTMLCanvasElement => {
    const c = canvas ?? document.createElement("canvas");
    if (c.width !== m.w) c.width = m.w; if (c.height !== m.h) c.height = m.h;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D, datos = ctx.createImageData(m.w, m.h);
    datos.data.set(m.d); ctx.putImageData(datos, 0, 0);
    return c;
  };
  // ---- Capas de teselas por trozos ----
  const lienzosDeImagen = new WeakMap<Mapa, HTMLCanvasElement>(), numerosDeImagen = new WeakMap<Mapa, number>();
  let siguienteImagen = 1;
  /** Lienzo de una imagen (una hoja de teselas), con memoria mientras la imagen exista. */
  export const lienzoDeImagen = (m: Mapa): HTMLCanvasElement => { let c = lienzosDeImagen.get(m); if (!c) { c = mapaACanvas(m); lienzosDeImagen.set(m, c); } return c; };
  const numeroDeImagen = (m: Mapa): number => { let n = numerosDeImagen.get(m); if (!n) { n = siguienteImagen++; numerosDeImagen.set(m, n); } return n; };
  /** Lado de un trozo de capa, en teselas. */
  export const LADO_TROZO = 16;
  /** Celda animada de un trozo: se vuelve a pintar sola, sin repintar el resto del trozo, cuando cambia el cuadro. */
  interface CeldaViva { h: Hoja; d: CeldaDescifrada; x: number; y: number; cuartos?: [number, number][] }
  /** Trozo de capa: `lienzo` con lo fijo y, si tiene teselas animadas, `vivo` con ellas en el cuadro `fase`. */
  interface Trozo { firma: string; fase: string; animado: boolean; lienzo: HTMLCanvasElement | null; vivas: CeldaViva[]; vivo: HTMLCanvasElement | null }
  interface ContextoDeMapa { clave: string; texto: string; margen: number; ritmos: { ms: number; cuadros: number }[] }
  /**
   * Pinta capas de teselas por trozos de 16 × 16 casillas. Cada trozo se dibuja una vez y se guarda;
   * se rehace solo cuando cambian sus casillas (o las vecinas, por las autoteselas), y solo se pintan los que se ven.
   */
  export class PintorDeCapas {
    private trozos = new Map<string, Trozo>();
    private contextos = new WeakMap<MapaJuego, ContextoDeMapa>();
    /** Trozos dibujados desde que se creó: sirve para medir. */
    dibujados = 0;
    /** Veces que se han vuelto a pintar solo las celdas animadas de un trozo. */
    repintados = 0;
    constructor(private maximo = 320) { }
    vaciar(): void { this.trozos.clear(); }
    get guardados(): number { return this.trozos.size; }
    /** Lo que, además de las casillas, decide el dibujo de un mapa: sus hojas, medidas, autoteselas y animaciones. */
    private contexto(p: Proyecto, m: MapaJuego, clave: string): ContextoDeMapa {
      let texto = `${m.tesela.w}x${m.tesela.h}`, margen = 1; const ritmos: { ms: number; cuadros: number }[] = [];
      for (const id of m.hojas) {
        const h = hojasDe(p)[id]; if (!esHoja(h)) { texto += "|-"; continue; }
        texto += `|${numeroDeImagen(h.imagen)},${h.tesela.w},${h.tesela.h},${h.margen},${h.separacion}`;
        for (const a of h.autoteselas) { texto += `;${a.x},${a.y},${cad(a.tipo)},${num(a.cuadros)},${num(a.ms)}`; if (num(a.cuadros) > 1) ritmos.push({ ms: num(a.ms, 250), cuadros: num(a.cuadros) }); }
        for (const a of animadasDeHoja(h)) { texto += `;a${a.t},${a.cuadros},${a.ms}`; ritmos.push({ ms: a.ms, cuadros: a.cuadros }); }
        margen = Math.max(margen, Math.ceil(h.tesela.w / m.tesela.w), Math.ceil(h.tesela.h / m.tesela.h));
      }
      return { clave, texto, margen, ritmos };
    }
    /** Dibuja lo fijo del trozo (tx, ty) de la capa y aparta sus celdas animadas. El lienzo es null si no hay nada fijo. */
    private dibujar(p: Proyecto, m: MapaJuego, c: CapaMapa, tx: number, ty: number, margen: number, ms: number): { lienzo: HTMLCanvasElement | null; animado: boolean; vivas: CeldaViva[]; vivo: HTMLCanvasElement | null } {
      const celdas = c.celdas as number[], x0 = tx * LADO_TROZO, y0 = ty * LADO_TROZO, x1 = Math.min(m.ancho, x0 + LADO_TROZO), y1 = Math.min(m.alto, y0 + LADO_TROZO), tw = m.tesela.w, th = m.tesela.h;
      let lienzo: HTMLCanvasElement | null = null, g: CanvasRenderingContext2D | null = null; const vivas: CeldaViva[] = [];
      for (let y = Math.max(0, y0 - margen + 1); y < y1; y++) for (let x = Math.max(0, x0 - margen + 1); x < x1; x++) {
        const codigo = celdas[y * m.ancho + x]; if (!codigo) continue;
        const d = descifrar(m, codigo); if (!d) continue;
        const h = hojasDe(p)[d.hoja]; if (!esHoja(h)) continue;
        // Las casillas de fuera del trozo solo cuentan si su tesela es más grande que la casilla y llega a entrar.
        if ((x < x0 || y < y0) && (x + Math.ceil(h.tesela.w / tw) <= x0 || y + Math.ceil(h.tesela.h / th) <= y0)) continue;
        const cuartos = d.auto ? cuartosDeCelda(m, c, x, y, p) : undefined;
        if (d.auto ? num(h.autoteselas[d.t]?.cuadros) > 1 : animadasDeHoja(h).some(a => a.t === d.t)) { vivas.push({ h, d, x: (x - x0) * tw, y: (y - y0) * th, cuartos }); continue; }
        if (!g) { lienzo = lienzoDeTrozo((x1 - x0) * tw, (y1 - y0) * th); g = lienzo.getContext("2d") as CanvasRenderingContext2D; }
        pintarCeldaEnLienzo(g, h, d, (x - x0) * tw, (y - y0) * th, cuartos, ms);
      }
      this.dibujados++;
      const vivo = vivas.length ? lienzoDeTrozo((x1 - x0) * tw, (y1 - y0) * th) : null;
      if (vivo) this.pintarVivas(vivo, vivas, ms);
      return { lienzo, animado: vivas.length > 0, vivas, vivo };
    }
    /** Repinta solo las celdas animadas de un trozo en el cuadro del instante `ms`. */
    private pintarVivas(vivo: HTMLCanvasElement, vivas: CeldaViva[], ms: number): void {
      const g = vivo.getContext("2d") as CanvasRenderingContext2D; g.clearRect(0, 0, vivo.width, vivo.height); this.repintados++;
      for (const v of vivas) pintarCeldaEnLienzo(g, v.h, v.d, v.x, v.y, v.cuartos, ms);
    }
    /**
     * Pinta la capa de modo que el píxel (0, 0) del mapa caiga en (ox, oy) del lienzo, ampliada `escala` veces,
     * y solo lo que entra en el recuadro (0, 0, W, H). `fijo` evita volver a comprobar las casillas (el mapa no cambia mientras se juega).
     * `ms` es el instante de las teselas animadas.
     */
    pintar(g: CanvasRenderingContext2D, p: Proyecto, m: MapaJuego, c: CapaMapa, ox: number, oy: number, escala: number, W: number, H: number, fijo = false, ms = 0): void {
      const r = this.rango(p, m, c, ox, oy, escala, W, H, fijo, ms); if (!r) return;
      for (let ty = r.tc; ty <= r.td; ty++) for (let tx = r.ta; tx <= r.tb; tx++) {
        const t = this.trozo(p, m, c, tx, ty, r.ctx, fijo, r.fase, ms);
        if (t.lienzo) g.drawImage(t.lienzo, ox + tx * r.lw, oy + ty * r.lh, t.lienzo.width * escala, t.lienzo.height * escala);
        if (t.vivo) g.drawImage(t.vivo, ox + tx * r.lw, oy + ty * r.lh, t.vivo.width * escala, t.vivo.height * escala);
      }
    }
    /**
     * Prepara por adelantado hasta `maximo` trozos de alrededor de lo que se ve, para que al desplazarse no haya que dibujar
     * varios de golpe en el mismo cuadro (eso era el peor cuadro del juego en los mapas grandes). Devuelve cuántos preparó.
     */
    precalentar(p: Proyecto, m: MapaJuego, c: CapaMapa, ox: number, oy: number, escala: number, W: number, H: number, ms = 0, maximo = 1): number {
      const r = this.rango(p, m, c, ox, oy, escala, W, H, true, ms); if (!r) return 0;
      const tx1 = Math.ceil(m.ancho / LADO_TROZO) - 1, ty1 = Math.ceil(m.alto / LADO_TROZO) - 1; let hechos = 0;
      for (let anillo = 1; anillo <= 2 && hechos < maximo; anillo++) for (let ty = Math.max(0, r.tc - anillo); ty <= Math.min(ty1, r.td + anillo) && hechos < maximo; ty++) for (let tx = Math.max(0, r.ta - anillo); tx <= Math.min(tx1, r.tb + anillo) && hechos < maximo; tx++) {
        if (tx >= r.ta && tx <= r.tb && ty >= r.tc && ty <= r.td) continue;
        if (this.trozos.has(`${m.id}|${c.id}|${tx}|${ty}`)) continue;
        this.trozo(p, m, c, tx, ty, r.ctx, true, r.fase, ms); hechos++;
      }
      return hechos;
    }
    /** Trozos que se ven, con el contexto del mapa y la fase de las animaciones. */
    private rango(p: Proyecto, m: MapaJuego, c: CapaMapa, ox: number, oy: number, escala: number, W: number, H: number, fijo: boolean, ms: number): { ta: number; tb: number; tc: number; td: number; lw: number; lh: number; ctx: ContextoDeMapa; fase: string } | null {
      if (!c.celdas) return null;
      let ctx = this.contextos.get(m); const clave = `${m.ancho}x${m.alto}|${m.hojas.join(",")}`;
      if (!ctx || !fijo || ctx.clave !== clave) { ctx = this.contexto(p, m, clave); this.contextos.set(m, ctx); }
      const lw = LADO_TROZO * m.tesela.w * escala, lh = LADO_TROZO * m.tesela.h * escala;
      let fase = ""; for (const r of ctx.ritmos) fase += `${Math.floor(ms / r.ms) % r.cuadros},`;
      return { ta: Math.max(0, Math.floor(-ox / lw)), tb: Math.min(Math.ceil(m.ancho / LADO_TROZO) - 1, Math.floor((W - 1 - ox) / lw)), tc: Math.max(0, Math.floor(-oy / lh)), td: Math.min(Math.ceil(m.alto / LADO_TROZO) - 1, Math.floor((H - 1 - oy) / lh)), lw, lh, ctx, fase };
    }
    /** El trozo (tx, ty): el guardado si sigue valiendo, o uno nuevo. */
    private trozo(p: Proyecto, m: MapaJuego, c: CapaMapa, tx: number, ty: number, ctx: ContextoDeMapa, fijo: boolean, fase: string, ms: number): Trozo {
      const celdas = c.celdas as number[], an = m.ancho, margen = ctx.margen, k = `${m.id}|${c.id}|${tx}|${ty}`; let t = this.trozos.get(k);
      if (!t || !fijo || (t.animado && t.fase !== fase)) {
        // Firma del trozo: sus casillas y las del borde, que deciden las autoteselas.
        let h1 = 2166136261, h2 = 5381, vacio = true;
        const xa = Math.max(0, tx * LADO_TROZO - margen), xb = Math.min(an, (tx + 1) * LADO_TROZO + 1), ya = Math.max(0, ty * LADO_TROZO - margen), yb = Math.min(m.alto, (ty + 1) * LADO_TROZO + 1);
        for (let y = ya; y < yb; y++) for (let x = xa, i = y * an + xa; x < xb; x++, i++) { const v = celdas[i]; if (v) vacio = false; h1 = Math.imul(h1 ^ v, 16777619); h2 = (Math.imul(h2, 33) + v) | 0; }
        const firma = `${h1}|${h2}|${ctx.texto}`;
        if (!t || t.firma !== firma) t = { firma, fase, ...(vacio ? { lienzo: null, animado: false, vivas: [], vivo: null } : this.dibujar(p, m, c, tx, ty, margen, ms)) };
        else if (t.animado && t.fase !== fase && t.vivo) { this.pintarVivas(t.vivo, t.vivas, ms); t.fase = fase; }
        this.trozos.delete(k); this.trozos.set(k, t);
        if (this.trozos.size > this.maximo) { const viejo = this.trozos.keys().next().value; if (viejo !== undefined) this.trozos.delete(viejo); }
      }
      return t;
    }
  }
  const lienzoDeTrozo = (w: number, h: number): HTMLCanvasElement => { const l = document.createElement("canvas"); l.width = w; l.height = h; (l.getContext("2d") as CanvasRenderingContext2D).imageSmoothingEnabled = false; return l; };
  /** Dibuja una celda en un lienzo: tesela normal (con su volteo o giro), animada, o autotesela ya resuelta. */
  export const pintarCeldaEnLienzo = (g: CanvasRenderingContext2D, h: Hoja, d: CeldaDescifrada, dx: number, dy: number, cuartos?: [number, number][], ms = 0): void => {
    const img = lienzoDeImagen(h.imagen), w = h.tesela.w, hh = h.tesela.h;
    if (!d.auto) {
      const r = rectDeTesela(h, teselaAnimada(h, d.t, ms));
      if (!d.volteo) { g.drawImage(img, r.x, r.y, w, hh, dx, dy, w, hh); return; }
      g.save(); g.translate(dx + w / 2, dy + hh / 2); g.scale(d.volteo & VOLTEO_H ? -1 : 1, d.volteo & VOLTEO_V ? -1 : 1); if (d.volteo & GIRO_90 && w === hh) g.rotate(Math.PI / 2);
      g.drawImage(img, r.x, r.y, w, hh, -w / 2, -hh / 2, w, hh); g.restore(); return;
    }
    const a = h.autoteselas[d.t]; if (!a || !cuartos) return;
    const o = origenDeAuto(h, a, ms), qw = w >> 1, qh = hh >> 1;
    cuartos.forEach(([qx, qy], i) => g.drawImage(img, o.x + (qx >> 1) * (w + h.separacion) + (qx & 1) * qw, o.y + (qy >> 1) * (hh + h.separacion) + (qy & 1) * qh, qw, qh, dx + (i & 1) * qw, dy + (i >> 1) * qh, qw, qh));
  };
  const pintorDeJuego = new PintorDeCapas(640);
  /** Trozos que ha dibujado el pintor del juego (enteros y solo sus celdas animadas) y cuántos guarda: sirve para medir. */
  export const medidasDelPintorDeJuego = (): { dibujados: number; repintados: number; guardados: number } => ({ dibujados: pintorDeJuego.dibujados, repintados: pintorDeJuego.repintados, guardados: pintorDeJuego.guardados });
  const lienzos = new Map<string, HTMLCanvasElement>(), textos = new Map<string, HTMLCanvasElement>();
  /** Escala de la fuente de píxel para un tamaño de letra (11 = tamaño natural). */
  export const escalaDeFuente = (tam: number): number => Math.max(1, Math.round(num(tam, 11) / 11));
  /**
   * Lienzo de un texto de una línea, con memoria por cadena. Con la fuente de píxel (la de siempre) es un mapa de bits propio,
   * igual en todos los equipos; con la fuente «suave», la del sistema.
   */
  const lienzoDeTexto = (t: string, tam: number, color: string, pixel: boolean): HTMLCanvasElement => {
    const k = `${tam}|${color}|${pixel}|${t}`; let c = textos.get(k);
    if (c) return c;
    if (textos.size > 600) textos.clear();
    if (pixel) { c = mapaACanvas(mapaDeTexto(t, hexAColor(color, rgba(244, 246, 248)), escalaDeFuente(tam))); textos.set(k, c); return c; }
    c = document.createElement("canvas"); const g = c.getContext("2d") as CanvasRenderingContext2D, fuente = `${tam}px sans-serif`;
    g.font = fuente; c.width = Math.max(1, Math.ceil(g.measureText(t).width) + 2); c.height = Math.ceil(tam * 1.4);
    g.font = fuente; g.textBaseline = "top"; g.fillStyle = color; g.fillText(t, 1, 1);
    textos.set(k, c); return c;
  };
  const anchoDeTexto = (t: string, tam: number, pixel: boolean): number => pixel ? anchoTextoPixel(t, escalaDeFuente(tam)) : lienzoDeTexto(t, tam, "#ffffff", pixel).width - 2;
  /** Alto de un renglón en las ventanas del juego. */
  export const pasoDeTexto = (tam: number, pixel: boolean): number => pixel ? (INTERLINEA + 3) * escalaDeFuente(tam) : Math.round(tam * 1.4);
  interface Estilo { fondo: string; borde: string; texto: string; opacidad: number; fuente: string; tamano: number; posicion: string; retrato: string }
  const estiloDe = (p: Proyecto): Estilo => ({ ...ESTILO_DIALOGO, ...comoObj(p.sistema.dialogo) }) as Estilo;
  const ventana = (g: CanvasRenderingContext2D, e: Estilo, x: number, y: number, w: number, h: number): void => {
    g.globalAlpha = limitar(num(e.opacidad, 0.9), 0.2, 1); g.fillStyle = e.fondo; g.fillRect(x, y, w, h); g.globalAlpha = 1;
    g.fillStyle = e.borde; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h); g.fillStyle = "#0c0d16"; g.fillRect(x + 1, y + h, w, 1); g.fillRect(x + w, y + 1, 1, h);
  };
  const escribir = (g: CanvasRenderingContext2D, e: Estilo, t: string, x: number, y: number, color = e.texto): void => {
    if (!t) return; const pixel = e.fuente !== "suave";
    // Las letras de la fuente de píxel llevan arriba dos filas para las tildes de las mayúsculas.
    g.drawImage(lienzoDeTexto(t, e.tamano, color, pixel), Math.round(x) - (pixel ? 0 : 1), Math.round(y) - (pixel ? escalaDeFuente(e.tamano) : 1));
  };
  /** Medidas de la caja de diálogo: dónde va y cuánto ancho queda para el texto (depende de si hay retrato). */
  export const geometriaDeDialogo = (p: Proyecto, W: number, H: number, retrato: string): { x: number; y: number; w: number; h: number; lado: number; tx: number; ancho: number } => {
    const e = estiloDe(p), pixel = e.fuente !== "suave", paso = pasoDeTexto(e.tamano, pixel), alto = Math.max(40, paso * 4 + 12), w = W - 16, x = 8, y = e.posicion === "arriba" ? 8 : e.posicion === "centro" ? Math.round((H - alto) / 2) : H - alto - 8;
    const lado = caraDeRetrato(p, retrato) ? Math.min(alto - 8, 48) : 0, derecha = e.retrato === "derecha";
    return { x, y, w, h: alto, lado, tx: x + 6 + (derecha ? 0 : lado ? lado + 4 : 0), ancho: w - 12 - (lado ? lado + 4 : 0) };
  };
  const caras = new Map<string, Mapa | null>();
  /** Retrato de un personaje para el diálogo (null si no tiene). */
  const caraDeRetrato = (p: Proyecto, id: string): Mapa | null => {
    if (!id) return null; const pj = p.personajes.find(v => v.id === id); if (!pj) return null;
    const k = `${id}|${caras.size > 64 ? caras.clear() : ""}`; if (!caras.has(k)) { const c = componerEstampa(pj, pj.retrato); caras.set(k, estaVacio(c) ? null : c); }
    return caras.get(k) ?? null;
  };
  export const olvidarCaras = (): void => caras.clear();
  /** Páginas de un mensaje (de cuatro líneas), maquetadas con la fuente de píxel. Se guardan en el propio mensaje. */
  export const paginasDeMensaje = (p: Proyecto, m: Obj & { texto: string; retrato: string }, W: number, H: number): TrozoDeTexto[][][] => {
    const e = estiloDe(p), esc = escalaDeFuente(e.tamano), geo = geometriaDeDialogo(p, W, H, m.retrato), clave = `${m.texto}|${geo.ancho}|${esc}`;
    if (m._clavePaginas !== clave) {
      const lineas = maquetarTexto(leerCodigos(m.texto), geo.ancho, esc), paginas: TrozoDeTexto[][][] = [];
      for (let i = 0; i < lineas.length; i += 4) paginas.push(lineas.slice(i, i + 4));
      m._paginas = paginas.length ? paginas : [[[]]]; m._clavePaginas = clave;
    }
    return m._paginas as TrozoDeTexto[][][];
  };
  /**
   * Caja de diálogo con retrato, nombre y texto. La usan el juego y la vista previa del editor.
   * El texto admite colores, iconos y pausas; si no cabe en cuatro líneas, se ve por páginas (`pagina`), con una flecha cuando hay más.
   */
  export const dibujarDialogo = (g: CanvasRenderingContext2D, p: Proyecto, W: number, H: number, m: Obj & { texto: string; nombre: string; retrato: string; visibles: number; pagina?: number }, t = 0): { x: number; y: number; w: number; h: number } => {
    const e = estiloDe(p), pixel = e.fuente !== "suave", geo = geometriaDeDialogo(p, W, H, m.retrato), { x, y, w } = geo, alto = geo.h, paso = pasoDeTexto(e.tamano, pixel), esc = escalaDeFuente(e.tamano);
    ventana(g, e, x, y, w, alto);
    const cara = caraDeRetrato(p, m.retrato), lado = geo.lado, derecha = e.retrato === "derecha";
    if (cara && lado) { g.imageSmoothingEnabled = false; g.drawImage(mapaACanvas(cara), derecha ? x + w - lado - 4 : x + 4, y + alto - lado - 4, lado, lado); }
    if (m.nombre) { const an = anchoDeTexto(m.nombre, e.tamano, pixel) + 10, ny = y - paso - 3; ventana(g, e, x + 4, ny, an, paso + 4); escribir(g, e, m.nombre, x + 9, ny + 2, "#fbd480"); }
    const paginas = paginasDeMensaje(p, m, W, H), n = limitar(Math.floor(num(m.pagina)), 0, paginas.length - 1), lineas = paginas[n], total = letrasDe(lineas);
    if (pixel) {
      const lienzo = crearMapa(Math.max(1, geo.ancho + 2 * esc), Math.max(1, paso * 4 + esc * 2));
      dibujarLineas(lienzo, lineas, 0, 0, hexAColor(e.texto, rgba(244, 246, 248)), esc, m.visibles, INTERLINEA + 3);
      g.drawImage(mapaACanvas(lienzo), geo.tx, y + 6 - esc);
    } else {
      // Fuente del sistema: sin colores ni iconos; se ven las letras en el mismo orden.
      let quedan = Math.floor(m.visibles);
      lineas.forEach((l, i) => { const texto = l.filter(z => "c" in z || "icono" in z).map(z => "c" in z ? z.c : "*").join(""), ver = texto.slice(0, Math.max(0, quedan)); quedan -= texto.length; escribir(g, e, ver, geo.tx, y + 6 + i * paso); });
    }
    if (m.visibles >= total && n < paginas.length - 1 && Math.floor(t / 20) % 2 === 0) escribir(g, e, "\u25bc", x + w - 12 - (derecha ? lado + 4 : 0), y + alto - paso, "#fbd480");
    return { x, y, w, h: alto };
  };
  const lista0 = (g: CanvasRenderingContext2D, e: Estilo, x: number, y: number, w: number, filas: string[], indice: number, derecha: string[] = []): void => lista(g, e, x, y, w, filas, indice, derecha);
  const lista = (g: CanvasRenderingContext2D, e: Estilo, x: number, y: number, w: number, filas: string[], indice: number, derecha: string[] = []): void => {
    const paso = pasoDeTexto(e.tamano, e.fuente !== "suave"); ventana(g, e, x, y, w, filas.length * paso + 10);
    filas.forEach((f, i) => { escribir(g, e, `${i === indice ? "▶" : " "} ${f}`, x + 5, y + 5 + i * paso, i === indice ? "#fbd480" : e.texto); if (derecha[i]) escribir(g, e, derecha[i], x + w - 6 - anchoDeTexto(derecha[i], e.tamano, e.fuente !== "suave"), y + 5 + i * paso); });
  };
  /** Cuántas veces se amplían las teselas en el juego (los personajes no se amplían). */
  export const escalaDeMapa = (p: Proyecto): number => limitar(Math.round(num(p.ajustes.escalaMapa, 1)), 1, 4);
  const esEncima = (c: CapaMapa): boolean => c.encima === true || (c.encima === undefined && c.id === "encima");
  /** Con quién habla ahora el jugador (el evento cuyo diálogo está abierto), o null. */
  const conversacion = (j: Juego): Movil | null => { const it = j.principal; if (!it || !j.ui.mensaje || !it.ev) return null; return j.eventos.find(v => v.id === it.ev && v.grafico.tipo === "personaje") ?? null; };
  /** Desplazamiento lateral de cada personaje para que dos vecinos de la misma fila no se monten (con sprites más anchos que la casilla). */
  const desplazados = new Map<Movil, number>(), anchosDeCuerpo = new Map<string, Caja | null>();
  const separarVecinos = (j: Juego, todos: Movil[], pos: (v: Movil) => [number, number]): void => {
    desplazados.clear();
    const cuerpo = (v: Movil): Caja | null => {
      const f = j.fotograma(v); if (!f) return null;
      const k = `${f.pj.id}|${f.anim.id}|${f.i}`; if (!anchosDeCuerpo.has(k)) { if (anchosDeCuerpo.size > 400) anchosDeCuerpo.clear(); const variante = varianteDe(f.pj); anchosDeCuerpo.set(k, calcularCaja(componerFotograma(f.pj, f.anim, f.i, { variante: { ...variante, capasOcultas: [...variante.capasOcultas, "arma", "efecto"] } }))); }
      const c = anchosDeCuerpo.get(k); if (!c) return null;
      const ax = f.pj.ancla.x; return f.espejo ? { ...c, x: 2 * ax - (c.x + c.w) } : c;
    };
    const quietos = todos.filter(v => v.prioridad === "igual" && v.paso === 0 && v.grafico.tipo === "personaje" && !v.borrado && (v.id === 0 || v.pagina));
    for (const a of quietos) for (const b of quietos) {
      if (a === b || a.y !== b.y || b.x !== a.x + 1) continue;
      const ca = cuerpo(a), cb = cuerpo(b), fa = j.fotograma(a), fb = j.fotograma(b); if (!ca || !cb || !fa || !fb) continue;
      // Borde derecho del de la izquierda y borde izquierdo del de la derecha, en píxeles de pantalla.
      const tw = pos(b)[0] - pos(a)[0], derA = ca.x + ca.w - fa.pj.ancla.x, izqB = cb.x - fb.pj.ancla.x, solape = derA - (tw + izqB) + 1;
      if (solape > 0) { const d = Math.min(Math.ceil(solape / 2), Math.round(tw / 3)); desplazados.set(a, num(desplazados.get(a)) - d); desplazados.set(b, num(desplazados.get(b)) + d); }
    }
  };
  /** Lluvia, nieve o tormenta: partículas que salen del reloj del juego (no hace falta guardarlas). */
  const pintarClima = (g: CanvasRenderingContext2D, j: Juego, W: number, H: number): void => {
    const c = j.clima; if (c.tipo === "ninguno") return;
    const n = Math.round(c.fuerza * (c.tipo === "nieve" ? 9 : 14)), t = j.t;
    g.fillStyle = c.tipo === "nieve" ? "#f4f6f8" : "#b6ecf6"; g.globalAlpha = c.tipo === "nieve" ? 0.9 : 0.6;
    for (let i = 0; i < n; i++) {
      const sx = (i * 9301 + 49297) % 233280 / 233280, sy = (i * 4831 + 1237) % 7919 / 7919, vel = c.tipo === "nieve" ? 0.6 + sx : 4 + sx * 3;
      const y = ((sy * H + t * vel) % (H + 20)) - 10, x = ((sx * W + (c.tipo === "nieve" ? Math.sin(t * 0.03 + i) * 8 : -t * vel * 0.3)) % W + W) % W;
      if (c.tipo === "nieve") g.fillRect(Math.round(x), Math.round(y), i % 3 ? 1 : 2, i % 3 ? 1 : 2); else g.fillRect(Math.round(x), Math.round(y), 1, 4 + (i % 3));
    }
    g.globalAlpha = 1;
    if (c.tipo === "tormenta") { g.globalAlpha = 0.25; g.fillStyle = "#0c0d16"; g.fillRect(0, 0, W, H); const ciclo = t % 240; if (ciclo < 6) { g.globalAlpha = ciclo < 3 ? 0.6 : 0.3; g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H); } g.globalAlpha = 1; }
  };
  /** Una imagen de «Mostrar imagen», con su escala y su opacidad. */
  const pintarImagen = (g: CanvasRenderingContext2D, p: Proyecto, im: ImagenEnPantalla, W: number, H: number): void => {
    const datos = comoObj(comoObj(p.imagenes)[im.imagen]).imagen; if (!(datos instanceof Mapa)) return;
    const l = lienzoDeImagen(datos), w = datos.w * im.escala / 100, h = datos.h * im.escala / 100;
    g.globalAlpha = im.opacidad / 100; g.drawImage(l, Math.round(im.centro ? W / 2 + im.x - w / 2 : im.x), Math.round(im.centro ? H / 2 + im.y - h / 2 : im.y), w, h); g.globalAlpha = 1;
  };
  /** Pinta un cuadro del juego en un contexto de tamaño lógico W × H. */
  export const pintarJuego = (g: CanvasRenderingContext2D, j: Juego, W: number, H: number): void => {
    const p = j.p, m = j.mapa, esc = escalaDeMapa(p), tw = m.tesela.w * esc, th = m.tesela.h * esc, e = estiloDe(p), ui0 = j.ui;
    g.imageSmoothingEnabled = false; g.fillStyle = "#0c0d16"; g.fillRect(0, 0, W, H);
    const pos = (v: Movil): [number, number] => { const f = v.paso > 0 ? v.paso / v.pasoTotal : 0; return [(v.x - v.dx * f) * tw, (v.y - v.dy * f) * th]; };
    const [jx, jy] = pos(j.jugador), mw = m.ancho * tw, mh = m.alto * th;
    const tb = j.temblor, sacudida = tb.quedan > 0 ? Math.round(Math.sin(j.t * tb.velocidad * 0.35) * tb.fuerza * Math.min(1, tb.quedan / 10)) : 0;
    const cx = (mw <= W ? Math.round((mw - W) / 2) : Math.round(limitar(jx + tw / 2 - W / 2, 0, mw - W))) + sacudida, cy = mh <= H ? Math.round((mh - H) / 2) : Math.round(limitar(jy + th / 2 - H / 2, 0, mh - H));
    const capa = (c: CapaMapa): void => {
      if (!c.visible) return;
      // Las capas de objetos de TESELA llevan su fondo, se pueden repetir en horizontal y oscurecer.
      if (!c.celdas && typeof c.fondo === "string" && /^#[0-9a-f]{6}$/i.test(c.fondo)) { g.fillStyle = c.fondo; g.fillRect(0, 0, W, H); }
      g.globalAlpha = limitar(num(c.opacidad, 1) * (1 - num(c.oscurecer)), 0, 1);
      const ox = -Math.round(cx * c.parallax);
      if (c.celdas) { pintorDeJuego.pintar(g, p, m, c, ox, -cy, esc, W, H, true, j.t * 1000 / TICKS_POR_SEGUNDO); if (c.parallax === 1) pintorDeJuego.precalentar(p, m, c, ox, -cy, esc, W, H, j.t * 1000 / TICKS_POR_SEGUNDO, 1); }
      else {
        const k = `c|${m.id}|${c.id}`; let l = lienzos.get(k); if (!l) { l = mapaACanvas(componerCapaDeObjetos(p, m, c, false)); lienzos.set(k, l); }
        const periodo = Math.floor(num(c.periodo)) * esc;
        if (periodo > 0) for (let x = ox % periodo - periodo; x < W; x += periodo) g.drawImage(l, x, -cy, l.width * esc, l.height * esc);
        else g.drawImage(l, ox, -cy, l.width * esc, l.height * esc);
      }
      g.globalAlpha = 1;
    };
    const sprite = (v: Movil): void => {
      if (v.borrado || (v.id !== 0 && !v.pagina)) return; const [x, y] = pos(v);
      if (v.grafico.tipo === "tesela") { const h = hojasDe(p)[cad(v.grafico.hoja)]; if (!esHoja(h)) return; const r = rectDeTesela(h, num(v.grafico.tesela)), k = `h|${h.id}`; let l = lienzos.get(k); if (!l) { l = mapaACanvas(h.imagen); lienzos.set(k, l); } g.drawImage(l, r.x, r.y, r.w, r.h, Math.round(x - cx), Math.round(y - cy + th - r.h * esc), r.w * esc, r.h * esc); return; }
      const f = j.fotograma(v); if (!f) return;
      // Mientras el jugador habla con alguien, su arma no se dibuja (así no tapa a quien tiene delante).
      const sinArma = v.id === 0 && !!conversacion(j) && f.pj.capas.some(c => c.id === "arma");
      const k = `p|${f.pj.id}|${f.anim.id}|${f.i}|${sinArma}`; let l = lienzos.get(k);
      if (!l) { const variante = varianteDe(f.pj); l = mapaACanvas(componerFotograma(f.pj, f.anim, f.i, sinArma ? { variante: { ...variante, capasOcultas: [...variante.capasOcultas, "arma"] } } : undefined)); lienzos.set(k, l); }
      const px = Math.round(x - cx + tw / 2 + num(desplazados.get(v))), py = Math.round(y - cy + th);
      if (f.espejo) { g.save(); g.translate(px, 0); g.scale(-1, 1); g.drawImage(l, -f.pj.ancla.x, py - f.pj.ancla.y); g.restore(); } else g.drawImage(l, px - f.pj.ancla.x, py - f.pj.ancla.y);
    };
    for (const c of m.capas) if (!esEncima(c)) capa(c);
    // En combate con el mapa de fondo, se ve el mapa oscurecido, sin los personajes del mapa detrás de la formación.
    if (!ui0.combate) {
      const todos = [...j.eventos, j.jugador], conversa = conversacion(j);
      separarVecinos(j, todos, pos);
      for (const v of todos) if (v.prioridad === "debajo") sprite(v);
      // A la misma altura, de arriba abajo; quien habla con el jugador va por delante de él, para que su arma no lo tape.
      for (const v of todos.filter(o => o.prioridad === "igual").sort((a, b) => pos(a)[1] - pos(b)[1] || (a === conversa ? 1 : b === conversa ? -1 : 0))) sprite(v);
      for (const v of todos) if (v.prioridad === "encima") sprite(v);
    }
    for (const c of m.capas) if (esEncima(c)) capa(c);
    pintarClima(g, j, W, H);
    for (const n of Object.keys(j.imagenes).map(Number).sort((a, b) => a - b)) pintarImagen(g, p, j.imagenes[n], W, H);
    if (j.pantalla.fuerza > 0) { g.globalAlpha = j.pantalla.fuerza; g.fillStyle = j.pantalla.tinte; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (j.pantalla.destello > 0) { g.globalAlpha = j.pantalla.destello * 0.5; g.fillStyle = "#d9475a"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (j.pantalla.fundido > 0) { g.globalAlpha = j.pantalla.fundido; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (j.temporizador.activo && !ui0.combate) { const s = Math.ceil(j.temporizador.ticks / TICKS_POR_SEGUNDO), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, w = anchoDeTexto(t, e.tamano, e.fuente !== "suave") + 12; ventana(g, e, W - w - 6, 6, w, pasoDeTexto(e.tamano, e.fuente !== "suave") + 6); escribir(g, e, t, W - w, 9, s <= 10 ? "#ff8a7a" : e.texto); }
    // Ventanas.
    const ui = j.ui, paso = pasoDeTexto(e.tamano, e.fuente !== "suave"), nombre = (l: ListaDatos, id: number): string => fichaDe(p, l, id)?.nombre ?? "?";
    let caja = { x: 8, y: H - 8, w: W - 16, h: 0 };
    // En combate, los mensajes de las páginas de tropa se pintan encima del combate (más abajo).
    if (ui.mensaje && !ui.combate) caja = dibujarDialogo(g, p, W, H, ui.mensaje, j.t);
    // Elecciones y número: junto a la caja del mensaje (en combate, encima del combate).
    const ventanasDeDialogo = (): void => {
      if (ui.elecciones) { const w = Math.min(W - 16, Math.max(70, ...ui.elecciones.opciones.map(o => anchoDeTexto(o, e.tamano, e.fuente !== "suave") + 28))), h = ui.elecciones.opciones.length * paso + 10; lista(g, e, W - 8 - w, caja.y - h - 4 < 0 ? caja.y + caja.h + 4 : caja.y - h - 4, w, ui.elecciones.opciones, ui.elecciones.indice); }
      if (ui.numero) { const n = ui.numero, s = String(n.valor).padStart(n.cifras, "0"), w = n.cifras * 10 + 14; ventana(g, e, W - 8 - w, caja.y - paso - 16, w, paso + 12); for (let i = 0; i < n.cifras; i++) escribir(g, e, s[i], W - 8 - w + 8 + i * 10, caja.y - paso - 10, i === n.cursor ? "#fbd480" : e.texto); }
    };
    if (!ui.combate) ventanasDeDialogo();
    if (ui.tienda) {
      const t = ui.tienda, vende = t.modo === "vender", arts = vende ? j.enVenta() : t.articulos;
      ventana(g, e, 8, 8, W - 16, paso + 8); escribir(g, e, `${tr(vende ? "Vender" : "Comprar")}  ◀ ▶`, 14, 12); const oro = `${j.oro} ${tr("de oro")}`; escribir(g, e, oro, W - 14 - anchoDeTexto(oro, e.tamano, e.fuente !== "suave"), 12, "#fbd480");
      lista(g, e, 8, paso + 20, W - 16, arts.length ? arts.map(a => `${nombre(a.lista, a.id)}${vende ? ` ×${num((a.lista === "equipo" ? j.equipo : j.objetos)[a.id])}` : ""}`) : [tr("(nada)")], t.indice, arts.map(a => String(vende ? Math.floor(num(fichaDe(p, a.lista, a.id)?.precio) / 2) : num(fichaDe(p, a.lista, a.id)?.precio))));
    }
    if (ui.menu) {
      const me = ui.menu, gm = j.grupo[me.actor], actor = gm ? fichaDe(p, "actores", gm.actor) : undefined, pie = (t: string): void => { if (t) { ventana(g, e, 8, H - paso - 18, W - 16, paso + 10); escribir(g, e, t, 14, H - paso - 13); } };
      if (me.pantalla === "raiz") { lista(g, e, 8, 8, 104, Juego.OPCIONES_MENU.map(tr), me.indice); ventana(g, e, 120, 8, W - 128, j.grupo.length * paso + 10 + paso); j.grupo.forEach((x, i) => { const a = j.atributos(x); escribir(g, e, `${nombre("actores", x.actor)}  ${tr("Nv")} ${x.nivel}  ${tr("PV")} ${x.pv}/${a.pv}  ${tr("PM")} ${x.pm}/${a.pm}`, 126, 13 + i * paso); }); escribir(g, e, `${j.oro} ${tr("de oro")}`, 126, 13 + j.grupo.length * paso, "#fbd480"); }
      else if (me.pantalla === "objetos") { const ids = Object.keys(j.objetos).map(Number); lista(g, e, 8, 8, W - 16, ids.length ? ids.map(id => nombre("objetos", id)) : [tr("(nada)")], me.elegido ? -1 : me.indice, ids.map(id => `×${j.objetos[id]}`)); pie(cad(fichaDe(p, "objetos", ids[me.indice])?.descripcion)); }
      else if (me.pantalla === "habilidades" && gm && actor) {
        const hs = j.habilidadesDe(gm), a = j.atributos(gm); ventana(g, e, 8, 8, W - 16, paso + 8); escribir(g, e, `◀ ${actor.nombre} ▶  ${tr("PM")} ${gm.pm}/${a.pm}`, 14, 12, "#fbd480");
        lista(g, e, 8, paso + 20, W - 16, hs.length ? hs.map(h => h.nombre) : [tr("(nada)")], me.elegido ? -1 : me.indice, hs.map(h => `${num(h.coste)} ${tr("PM")}`)); pie(cad(hs[me.indice]?.descripcion));
      }
      else if (me.pantalla === "guardar" || me.pantalla === "cargar") {
        // Ranuras de guardado: mapa, nivel del primero del grupo, oro y fecha.
        const lista = j.alListar(); ventana(g, e, 8, 8, W - 16, paso + 8); escribir(g, e, tr(me.pantalla === "guardar" ? "¿En qué ranura guardar?" : "¿Qué partida cargar?"), 14, 12, "#fbd480");
        lista0(g, e, 8, paso + 20, W - 16, Array.from({ length: RANURAS_DE_GUARDADO }, (_x, i) => { const r = lista[i]; return r ? `${tr("Ranura")} ${i + 1}: ${mapasDe(p).find(mm => mm.id === r.mapa)?.nombre ?? r.mapa} · ${tr("Nv")} ${r.nivel} · ${r.oro} ${tr("de oro")}` : `${tr("Ranura")} ${i + 1}: ${tr("(vacía)")}`; }), me.indice, Array.from({ length: RANURAS_DE_GUARDADO }, (_x, i) => { const r = lista[i]; return r && r.fecha ? new Date(r.fecha).toLocaleDateString(idioma === "en" ? "en-GB" : "es-ES") : ""; }));
      }
      else if (me.pantalla === "opciones") {
        const o = j.opciones, barra = (v: number): string => `${"■".repeat(Math.round(v / 10))}${"□".repeat(10 - Math.round(v / 10))} ${v}%`;
        lista0(g, e, 8, 8, W - 16, Juego.FILAS_OPCIONES.map(tr), me.indice, [barra(o.musica), barra(o.efectos), "", ""]);
        pie(tr(me.indice < 2 ? "◀ ▶ para cambiar el volumen" : me.indice === 2 ? "Intro: entrar o salir de la pantalla completa" : "Intro: volver a la pantalla del título"));
      }
      else if (gm && actor) {
        const a = j.atributos(gm); ventana(g, e, 8, 8, W - 16, paso * 6 + 12); escribir(g, e, `◀ ${actor.nombre} ▶  ${tr("Nv")} ${gm.nivel}`, 14, 13, "#fbd480");
        if (me.pantalla === "equipo") {
          [`${tr("Arma")}: ${gm.arma ? nombre("equipo", gm.arma) : "—"}`, `${tr("Armadura")}: ${gm.armadura ? nombre("equipo", gm.armadura) : "—"}`].forEach((t, i) => escribir(g, e, `${i === me.indice ? "▶" : " "} ${t}`, 14, 13 + (i + 1) * paso, i === me.indice ? "#fbd480" : e.texto));
          escribir(g, e, `${tr("Ataque")} ${a.atq}  ${tr("Defensa")} ${a.def}  ${tr("Magia")} ${a.mag}  ${tr("Velocidad")} ${a.vel}`, 14, 13 + 4 * paso);
          if (me.lista) {
            // Lista de piezas con la comparación: cuánto sube o baja cada atributo con la pieza marcada.
            const hueco = me.indice === 0 ? "arma" : "armadura", ids = [0, ...j.equipables(hueco)], marcada = ids[me.lista - 1] ?? 0, b = j.atributosCon(gm, hueco, marcada), w = Math.min(W - 40, 260);
            lista0(g, e, W - 8 - w, 8 + paso * 2, w, ids.map(id => id ? `${nombre("equipo", id)} ×${num(j.equipo[id])}` : tr("(quitar)")), me.lista - 1);
            const dif = (k: "atq" | "def" | "mag" | "vel", t: string): string => { const d = b[k] - a[k]; return `${tr(t)} ${b[k]}${d ? ` (${d > 0 ? "+" : ""}${d})` : ""}`; };
            pie(`${dif("atq", "Ataque")}  ${dif("def", "Defensa")}  ${dif("mag", "Magia")}  ${dif("vel", "Velocidad")}`);
          }
        }
        else { escribir(g, e, `${tr("PV")} ${gm.pv}/${a.pv}   ${tr("PM")} ${gm.pm}/${a.pm}   ${tr("Exp")} ${gm.exp}`, 14, 13 + paso); ATRIBUTOS.slice(2).forEach((k, i) => escribir(g, e, `${tr(NOMBRES_ATRIBUTO[k])} ${a[k]}`, 14 + (i % 2) * 120, 13 + (2 + Math.floor(i / 2)) * paso)); escribir(g, e, `${nombre("clases", num(actor.clase))} · ${habilidadesDeActor(p, actor, gm.nivel).map(h => h.nombre).join(", ")}`, 14, 13 + 4 * paso); }
      }
      if (me.elegido) { const w = Math.min(W - 16, 220); lista(g, e, W - 8 - w, Math.round(H / 2) - 20, w, j.grupo.map(x => nombre("actores", x.actor)), me.objetivo, j.grupo.map(x => `${tr("PV")} ${x.pv}/${j.atributos(x).pv}`)); }
    }
    if (ui.combate) { pintarCombate(g, j, ui.combate, W, H); if (ui.mensaje) caja = dibujarDialogo(g, p, W, H, ui.mensaje, j.t); ventanasDeDialogo(); }
    if (ui.finDeJuego) {
      g.globalAlpha = 0.85; g.fillStyle = "#0c0d16"; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      const t = tr("Fin del juego"), esc2 = escalaDeFuente(e.tamano) * 2, m2 = mapaDeTexto(t, rgba(217, 71, 90), esc2, rgba(0, 0, 0)); g.drawImage(mapaACanvas(m2), Math.round((W - m2.w) / 2), Math.round(H * 0.3));
      const w = Math.min(W - 32, 180); lista(g, e, Math.round((W - w) / 2), Math.round(H * 0.55), w, [tr("Cargar partida"), tr("Volver al título")], ui.finDeJuego.indice);
    }
    if (ui.aviso) { const w = anchoDeTexto(ui.aviso, e.tamano, e.fuente !== "suave") + 14, y = ui.menu ? H - paso * 2 - 30 : 4; ventana(g, e, Math.round((W - w) / 2), y, w, paso + 8); escribir(g, e, ui.aviso, Math.round((W - w) / 2) + 7, y + 4, "#fbd480"); }
  };

  // ---- Combate ----
  type Tira = { cuadros: HTMLCanvasElement[]; ms: number[]; bucle: boolean; puntos: Record<string, { x: number; y: number; a: number }>[] };
  const tiras = new Map<string, Tira>();
  /** Fotogramas de un movimiento con un arma, ya como lienzos. Se guardan: generarlos cuesta. */
  const tiraDe = (pj: Personaje, mov: string, arma: string): Tira => {
    const k = `${pj.id}|${mov}|${arma}`; let t = tiras.get(k);
    if (!t) { let f = fotogramasConArma(pj, mov, arma); if (!f.mapas.length && mov !== "reposo") f = fotogramasConArma(pj, "reposo", arma); t = { cuadros: f.mapas.map(m => mapaACanvas(m)), ms: f.ms, bucle: f.bucle, puntos: f.puntos }; tiras.set(k, t); }
    return t;
  };
  export const olvidarTiras = (): void => { tiras.clear(); };
  /** Pinta el fondo de combate de un grupo. Lo usa también la vista previa de la base de datos. */
  export const pintarFondoDeCombate = (g: CanvasRenderingContext2D, p: Proyecto, grupo: Ficha | undefined, W: number, H: number): void => {
    const f = fondoDeGrupo(grupo), horizonte = Math.round(H * 0.42);
    if (f.tipo === "mapa") { g.globalAlpha = 0.62; g.fillStyle = "#0c0d16"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; return; }
    const cielo = g.createLinearGradient(0, 0, 0, horizonte); cielo.addColorStop(0, f.cielo); cielo.addColorStop(1, mezclarHex(f.cielo, "#ffffff", 0.35)); g.fillStyle = cielo; g.fillRect(0, 0, W, horizonte);
    g.fillStyle = f.suelo; g.fillRect(0, horizonte, W, H - horizonte);
    const h = hojasDe(p)[f.hoja];
    if (f.tipo === "teselas" && esHoja(h)) { const r = rectDeTesela(h, f.tesela), esc = escalaDeMapa(p), k = `h|${h.id}`; let l = lienzos.get(k); if (!l) { l = mapaACanvas(h.imagen); lienzos.set(k, l); } for (let y = horizonte; y < H; y += r.h * esc) for (let x = 0; x < W; x += r.w * esc) g.drawImage(l, r.x, r.y, r.w, r.h, x, y, r.w * esc, r.h * esc); }
    else { g.fillStyle = mezclarHex(f.suelo, "#000000", 0.25); for (let i = 0; i < 6; i++) g.fillRect(0, horizonte + Math.round((H - horizonte) * (i / 6) ** 1.6), W, 1); }
    g.fillStyle = mezclarHex(f.suelo, "#000000", 0.4); g.fillRect(0, horizonte, W, 2);
  };
  const mezclarHex = (a: string, b: string, t: number): string => { const n = (h: string): number[] => /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : [0, 0, 0], x = n(a), y = n(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`; };
  /** Dónde cae en pantalla un punto de efecto de un luchador (la boca del arma, el pecho…), con su giro. */
  const puntoDeLuchador = (p: Proyecto, c: Combate, l: Luchador, nombres: string[], defecto: [number, number]): { x: number; y: number; a: number } => {
    const pj = p.personajes.find(x => x.id === l.personaje), x0 = l.x + (l.avance ? (l.aliado ? -18 : 18) : 0), espejo = pj ? (l.aliado ? pj.mira !== "izquierda" : pj.mira === "izquierda") : l.aliado, haciaDerecha = !l.aliado;
    if (pj) { const t = tiraDe(pj, l.anim ? l.anim.mov : "reposo", l.arma), n = t.puntos.length, i = n ? (l.anim ? Math.min(n - 1, Math.floor(l.anim.t / l.anim.fin * n)) : 0) : 0, pts = t.puntos[i] ?? {}, pt = nombres.map(k => pts[k]).find(v => v);
      if (pt) return { x: x0 + (espejo ? -(pt.x - pj.ancla.x) : pt.x - pj.ancla.x), y: l.y + pt.y - pj.ancla.y, a: espejo ? 180 - pt.a : pt.a }; }
    void c; return { x: x0 + (haciaDerecha ? defecto[0] : -defecto[0]), y: l.y + defecto[1], a: haciaDerecha ? 0 : 180 };
  };
  const COLORES_EFECTO: Record<string, string[]> = { disparo: ["#ffffff", "#fff2a8", "#f7a531"], lanzado: ["#ffffff", "#d7dde8", "#8a94ab"], magia: ["#ffffff", "#a0f8ff", "#5a8cff"], tajo: ["#ffffff", "#d7f3ff", "#8fd6ff"], cura: ["#ffffff", "#b6f5c4", "#4fc27a"] };
  /**
   * Efectos del combate, de píxeles sueltos con `fillRect` (unas pocas decenas por efecto y cuadro): fogonazo con humo, proyectil con estela,
   * impacto con rayos, onda y chispas (un tajo deja además su raya; la magia, destellos en cruz; lo lanzado, polvo) y cura con un anillo a los
   * pies y destellos que suben. Las partículas salen de `azarFijo`, así que cada efecto se ve igual en cada partida y no cuesta nada sortearlas.
   */
  const pintarEfectoDeCombate = (g: CanvasRenderingContext2D, p: Proyecto, c: Combate, e: EfectoDeCombate): void => {
    const [c0, c1, c2] = COLORES_EFECTO[e.tipo] ?? COLORES_EFECTO.tajo, u = e.t / e.fin, cuadro = (x: number, y: number, w: number, h: number, color: string): void => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), w, h); };
    const origen = puntoDeLuchador(p, c, e.de, ["boca", "punta", "filo"], [16, -26]), destino = puntoDeLuchador(p, c, e.a, ["pecho", "cabeza"], [0, -24]), semilla = Math.round(e.a.x * 3 + e.a.y * 7);
    if (e.clase === "fogonazo") {
      const r = 6 * (1 - u * 0.5), dx = Math.cos(origen.a * Math.PI / 180), dy = Math.sin(origen.a * Math.PI / 180);
      for (let k = 0; k < r * 2; k++) cuadro(origen.x + dx * k, origen.y + dy * k - (k < r ? 1 : 0), 1, k < r ? 3 : 1, k < r * 0.6 ? c0 : k < r * 1.3 ? c1 : c2);
      cuadro(origen.x - 1, origen.y - 2, 3, 5, c1); cuadro(origen.x, origen.y - 1, 2, 3, c0);
      // Humo: bocanadas grises que suben, crecen y se deshacen.
      g.globalAlpha = 0.5 * (1 - u); for (let k = 0; k < 3; k++) { const s = 1 + Math.round(u * 2 + k * 0.5); cuadro(origen.x + dx * (3 + k * 3) + (azarFijo(semilla + k) - 0.5) * 3, origen.y + dy * (3 + k * 3) - u * 7 - k, s, s, "#c2cad6"); } g.globalAlpha = 1;
    } else if (e.clase === "proyectil") {
      const pos = (t: number): [number, number] => [origen.x + (destino.x - origen.x) * t, origen.y + (destino.y - origen.y) * t - (e.tipo === "lanzado" ? Math.sin(t * Math.PI) * 18 : 0)];
      const [x, y] = pos(u), vx = destino.x - origen.x, vy = destino.y - origen.y, l = Math.hypot(vx, vy) || 1, cola = e.tipo === "disparo" ? 9 : 4;
      for (let k = 0; k < cola; k++) cuadro(x - vx / l * k, y - vy / l * k, e.tipo === "disparo" ? 1 : 2, e.tipo === "disparo" ? 1 : 2, k < 2 ? c0 : k < cola / 2 ? c1 : c2);
      if (e.tipo !== "disparo") cuadro(x - 1, y - 1, 3, 3, c0);
      // Estela: partículas que se quedan atrás y se apagan.
      g.globalAlpha = 0.7; for (let k = 1; k <= 4; k++) { const t = u - k * 0.07; if (t <= 0) break; const [px, py] = pos(t); cuadro(px + (azarFijo(semilla + k + e.t) - 0.5) * 3, py + (azarFijo(semilla + k * 5 + e.t) - 0.5) * 3, 1, 1, k < 3 ? c1 : c2); } g.globalAlpha = 1;
    } else if (e.clase === "impacto") {
      const r = 3 + u * 9; g.globalAlpha = 1 - u * 0.7;
      for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4 + (e.tipo === "tajo" ? 0.4 : 0), largo = k % 2 ? r * 0.6 : r; for (let s = r * 0.35; s < largo; s++) cuadro(destino.x + Math.cos(an) * s, destino.y + Math.sin(an) * s, 1, 1, s < r * 0.6 ? c0 : k % 2 ? c2 : c1); }
      if (u < 0.4) cuadro(destino.x - 2, destino.y - 2, 4, 4, c0);
      // Onda: un anillo achatado que se abre y se apaga.
      const ro = 3 + u * 15; g.globalAlpha = Math.max(0, 0.85 - u); for (let k = 0; k < 24; k++) { const an = k * Math.PI / 12; cuadro(destino.x + Math.cos(an) * ro, destino.y + Math.sin(an) * ro * 0.55, 1, 1, k % 3 ? c1 : c0); }
      // Chispas que saltan y caen; el tajo deja su raya; la magia, destellos en cruz; lo lanzado, polvo.
      g.globalAlpha = 1 - u * 0.8;
      for (let k = 0; k < 9; k++) { const an = azarFijo(semilla + k) * Math.PI * 2, v = 6 + azarFijo(semilla + k + 31) * 9, px = destino.x + Math.cos(an) * v * u * 1.5, py = destino.y + Math.sin(an) * v * u * 1.5 + u * u * 12; if (e.tipo === "lanzado") cuadro(px, py, 2, 2, k % 2 ? "#c2cad6" : "#8a94ab"); else if (e.tipo === "magia" && k % 3 === 0) { cuadro(px - 1, py, 3, 1, c0); cuadro(px, py - 1, 1, 3, c0); } else cuadro(px, py, 1, 1, k % 2 ? c0 : c1); }
      if (e.tipo === "tajo" && u < 0.6) for (let s = -10; s <= 10; s++) cuadro(destino.x + s, destino.y - s * 0.8, 1, 1, Math.abs(s) < 4 ? c0 : c1);
      g.globalAlpha = 1;
    } else {
      g.globalAlpha = 1 - u * 0.6; for (let k = 0; k < 5; k++) { const x = destino.x + Math.sin(k * 2.4) * 9, y = destino.y + 8 - u * 22 - k * 4; cuadro(x - 1, y, 3, 1, k % 2 ? c1 : c2); cuadro(x, y - 1, 1, 3, k % 2 ? c1 : c2); }
      // Anillo a los pies que se cierra, y chispitas que suben.
      const pies = { x: e.a.x, y: e.a.y }, ra = 14 * (1 - u * 0.6); for (let k = 0; k < 20; k++) { const an = k * Math.PI / 10; cuadro(pies.x + Math.cos(an) * ra, pies.y + Math.sin(an) * ra * 0.3, 1, 1, k % 2 ? c1 : c0); }
      for (let k = 0; k < 6; k++) cuadro(destino.x + (azarFijo(semilla + k) - 0.5) * 20, destino.y + 14 - ((u * 30 + azarFijo(semilla + k + 7) * 20) % 30), 1, 1, c0);
      g.globalAlpha = 1;
    }
  };
  const pintarLuchador = (g: CanvasRenderingContext2D, p: Proyecto, c: Combate, l: Luchador): void => {
    const pj = p.personajes.find(x => x.id === l.personaje), x = Math.round(l.x + (l.avance ? (l.aliado ? -18 : 18) : 0)), y = Math.round(l.y);
    g.globalAlpha = 0.3; g.fillStyle = "#000"; g.beginPath(); g.ellipse(x, y, 12, 3, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    if (!pj) { if (l.pv > 0) { g.fillStyle = l.aliado ? "#5ec8e0" : "#d9475a"; g.fillRect(x - 8, y - 28, 16, 28); } return; }
    const mov = l.anim ? l.anim.mov : l.pv <= 0 ? "muerte" : l.defiende ? "guardia" : "reposo", t = tiraDe(pj, mov, l.arma), n = t.cuadros.length; if (!n) return;
    let i = 0;
    if (l.anim) i = Math.min(n - 1, Math.floor(l.anim.t / l.anim.fin * n)); else if (l.pv <= 0) i = n - 1;
    else { const total = t.ms.reduce((s, v) => s + v, 0) || 1; let ms = (c.t * 1000 / TICKS_POR_SEGUNDO) % total; while (i < n - 1 && ms >= t.ms[i]) { ms -= t.ms[i]; i++; } }
    const espejo = l.aliado ? pj.mira !== "izquierda" : pj.mira === "izquierda";
    if (espejo) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(t.cuadros[i], -pj.ancla.x, y - pj.ancla.y); g.restore(); } else g.drawImage(t.cuadros[i], x - pj.ancla.x, y - pj.ancla.y);
  };
  export const pintarCombate = (g: CanvasRenderingContext2D, j: Juego, c: Combate, W: number, H: number): void => {
    const p = j.p, e = estiloDe(p), pixel = e.fuente !== "suave", paso = pasoDeTexto(e.tamano, pixel);
    pintarFondoDeCombate(g, p, c.grupo, W, H);
    for (const l of [...c.enemigos, ...c.aliados].sort((a, b) => a.y - b.y)) pintarLuchador(g, p, c, l);
    for (const l of c.enemigos) if (l.pv > 0) { const w = 28, f = limitar(l.pv / Math.max(1, l.base.pv), 0, 1); g.fillStyle = "#0c0d16"; g.fillRect(l.x - w / 2 - 1, l.y + 4, w + 2, 4); g.fillStyle = f > 0.5 ? "#7fd6a0" : f > 0.2 ? "#fbd480" : "#ff9d8a"; g.fillRect(l.x - w / 2, l.y + 5, Math.max(1, Math.round(w * f)), 2); }
    // Cursor de objetivo o de quien elige.
    const marcado = c.fase === "objetivo" ? c.candidatos[c.indice] : c.eligiendo;
    if (marcado) { const sube = Math.floor(c.t / 12) % 2; escribir(g, e, "▼", marcado.x - 4, marcado.y - 62 - sube, "#fbd480"); }
    for (const ef of c.efectos) pintarEfectoDeCombate(g, p, c, ef);
    for (const f of c.flotantes) { g.globalAlpha = f.t > 38 ? Math.max(0, (50 - f.t) / 12) : 1; escribir(g, e, f.texto, f.x - anchoDeTexto(f.texto, e.tamano, pixel) / 2, f.y - Math.min(f.t, 20) * 0.6, f.color); g.globalAlpha = 1; }
    // Ventana del grupo.
    // Con más de cuatro miembros, la ventana del grupo va en dos columnas (así no tapa la formación).
    const columnas = c.aliados.length > 4 ? 2 : 1, porColumna = Math.ceil(c.aliados.length / columnas), filas = Math.max(porColumna, c.opciones().length), alto = filas * paso + 10, y0 = H - alto - 4, xg = 112, enLista = c.fase === "lista", anchoCol = (W - xg - 8) / columnas;
    if (!enLista) ventana(g, e, xg, y0, W - xg - 8, alto);
    if (!enLista) c.aliados.forEach((l, k) => { const a = c.atributos(l), color = l.pv <= 0 ? "#8a94ab" : l === c.eligiendo ? "#fbd480" : e.texto, est = l.estados.map(s => fichaDe(p, "estados", s.id)?.nombre ?? "").join(" ");
      const i = k % porColumna, x0 = xg + Math.floor(k / porColumna) * anchoCol, derecha = x0 + anchoCol - 6;
      escribir(g, e, l.nombre, x0 + 6, y0 + 5 + i * paso, color); const d = columnas > 1 ? `${l.pv}/${a.pvmax}` : `${tr("PV")} ${l.pv}/${a.pvmax}  ${tr("PM")} ${l.pm}/${a.pmmax}`; escribir(g, e, d, derecha - anchoDeTexto(d, e.tamano, pixel), y0 + 5 + i * paso, color);
      if (est && columnas === 1) escribir(g, e, est, x0 + 14 + anchoDeTexto(l.nombre, e.tamano, pixel), y0 + 5 + i * paso, "#c79bff"); });
    if (c.fase === "orden" || c.fase === "lista" || c.fase === "objetivo") lista(g, e, 8, y0, 100, c.opciones().map(tr), c.fase === "orden" ? c.indice : -1);
    if (enLista) { const ver = filas, desde = limitar(c.indice - 2, 0, Math.max(0, c.renglones.length - ver)), rs = c.renglones.slice(desde, desde + ver), vacias = Array.from({ length: Math.max(0, ver - Math.max(1, rs.length)) }, () => ""); lista(g, e, xg, y0, W - xg - 8, [...(rs.length ? rs.map(r => r.texto) : [tr("(nada)")]), ...vacias], c.indice - desde, rs.map(r => r.derecha)); const d = cad(c.renglones[c.indice]?.ficha.descripcion); if (d && !c.mensaje) { ventana(g, e, 8, 4, W - 16, paso + 8); escribir(g, e, d, 14, 8); } }
    const arriba = c.fase === "objetivo" && marcado ? marcado.nombre : c.fase === "fin" ? "" : c.mensaje;
    if (arriba) { const w = anchoDeTexto(arriba, e.tamano, pixel) + 16; ventana(g, e, Math.round((W - w) / 2), 4, w, paso + 8); escribir(g, e, arriba, Math.round((W - w) / 2) + 8, 8); }
    if (c.fase === "fin") lista(g, e, 24, 24, W - 48, c.lineas, -1);
  };

  // ---- Montaje ----
  export interface OpcionesDeMontaje { clave: string; alTecla?: (ev: KeyboardEvent) => boolean; alCuadro?: () => boolean; reservado?: () => number; tactil?: boolean; alTitulo?: () => void; claveVieja?: string }
  export interface Montaje { juego: Juego; lienzo: HTMLCanvasElement; mandos: HTMLElement; parar: () => void; ajustar: () => void }
  const TECLAS: Record<string, string> = { ArrowUp: "arriba", ArrowDown: "abajo", ArrowLeft: "izquierda", ArrowRight: "derecha", w: "arriba", s: "abajo", a: "izquierda", d: "derecha", Enter: "ok", " ": "ok", z: "ok", Escape: "cancelar", x: "cancelar", Backspace: "cancelar" };
  const crear = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string, texto = ""): HTMLElementTagNameMap[K] => { const e = document.createElement(etiqueta); if (clase) e.className = clase; if (texto) e.textContent = texto; return e; };
  /**
   * Pone un juego en marcha dentro de `zona`: crea el lienzo y los mandos táctiles, escucha el teclado y arranca el bucle.
   * `alTecla` puede atender una tecla antes que el juego; `alCuadro` devuelve false para parar; `reservado` son los píxeles de ancho que ocupa otro panel.
   */
  export const montarJuego = (j: Juego, zona: HTMLElement, o: OpcionesDeMontaje): Montaje => {
    const p = j.p, pa = comoObj(p.ajustes.pantalla), W = limitar(num(pa.w, 480), 160, 1920), H = limitar(num(pa.h, 270), 120, 1080);
    juegoActual = j; lienzos.clear(); tiras.clear(); pintorDeJuego.vaciar(); olvidarCaras();
    const lienzo = crear("canvas", ""); lienzo.id = "lienzoJuego"; lienzo.width = W; lienzo.height = H; const g = lienzo.getContext("2d") as CanvasRenderingContext2D;
    // Opciones del jugador (volumen de la música y de los efectos), guardadas en el navegador.
    try { const op = JSON.parse(localStorage.getItem(`${o.clave}_opciones`) ?? "null") as { musica?: number; efectos?: number } | null; if (op) j.opciones = { musica: limitar(num(op.musica, 80), 0, 100), efectos: limitar(num(op.efectos, 80), 0, 100) }; } catch { /* Sin almacenamiento, valen las de siempre. */ }
    // Música con fundido: la que suena baja en medio segundo antes de que entre la nueva.
    const musica = new Audio(); musica.loop = true; let volumenMusica = 0.8, fundido = 0;
    const ajustarMusica = (): void => { musica.volume = limitar(volumenMusica * j.opciones.musica / 100, 0, 1); };
    const ponerMusica = (datos: string, volumen: number): void => {
      clearInterval(fundido);
      const empezar = (): void => { musica.pause(); if (!datos) return; musica.src = datos; volumenMusica = limitar(volumen / 100, 0, 1); ajustarMusica(); void musica.play().catch(() => undefined); };
      if (musica.paused || !musica.src) { empezar(); return; }
      if (musica.src === datos) { volumenMusica = limitar(volumen / 100, 0, 1); ajustarMusica(); return; }
      const inicial = musica.volume; let paso = 0;
      fundido = window.setInterval(() => { paso++; musica.volume = Math.max(0, inicial * (1 - paso / 10)); if (paso >= 10) { clearInterval(fundido); empezar(); } }, 50);
    };
    j.alAudio = (tipo, archivo, volumen) => {
      const datos = cad(comoObj(comoObj(p.audio)[archivo]).datos);
      if (tipo === "musica") ponerMusica(datos, volumen);
      else if (datos) { const s = new Audio(datos); s.volume = limitar(volumen / 100 * j.opciones.efectos / 100, 0, 1); void s.play().catch(() => undefined); }
    };
    j.alOpciones = op => { j.opciones = { ...op }; ajustarMusica(); try { localStorage.setItem(`${o.clave}_opciones`, JSON.stringify(op)); } catch { /* Las opciones no se recuerdan, pero valen para esta partida. */ } };
    // Ranuras de guardado: la 1 usa la clave de siempre (así las partidas de antes siguen ahí).
    const claveDe = (r: number): string => r <= 1 ? o.clave : `${o.clave}_${r}`;
    j.alGuardar = (est, ranura = 1) => { try { localStorage.setItem(claveDe(ranura), JSON.stringify({ ...est, fecha: Date.now() })); } catch { j.ui.aviso = tr("No se pudo guardar la partida."); } };
    j.alCargar = (ranura = 1) => { try { const t = localStorage.getItem(claveDe(ranura)) ?? (ranura <= 1 && o.claveVieja ? localStorage.getItem(o.claveVieja) : null); return t ? JSON.parse(t) as EstadoGuardado : null; } catch { return null; } };
    j.alListar = () => Array.from({ length: RANURAS_DE_GUARDADO }, (_x, i) => { const e = j.alCargar(i + 1); return e ? { ranura: i + 1, mapa: cad(e.mapa), nivel: num(comoObj(e.grupo?.[0]).nivel, 1), oro: num(e.oro), fecha: num(e.fecha) } : null; });
    j.alPantallaCompleta = () => { try { if (document.fullscreenElement) void document.exitFullscreen(); else void zona.requestFullscreen(); } catch { j.ui.aviso = tr("Este navegador no permite la pantalla completa."); } };
    j.alTitulo = () => { o.alTitulo?.(); };
    // Mandos táctiles. Se usan eventos de puntero, y de toque donde no los haya.
    const mando = (texto: string, tecla: string, clase: string): HTMLButtonElement => {
      const b = crear("button", `mando ${clase}`, texto); b.type = "button"; b.dataset.mando = tecla;
      const bajar = (ev: Event): void => { ev.preventDefault(); j.teclas.add(tecla); j.pulsar(tecla); if ((DIRECCIONES as readonly string[]).includes(tecla)) j.mantener = tecla; }, soltar = (): void => { j.teclas.delete(tecla); if (j.mantener === tecla) j.mantener = ""; };
      if (typeof PointerEvent === "function") { b.onpointerdown = bajar; b.onpointerup = b.onpointerleave = b.onpointercancel = soltar; }
      else { b.ontouchstart = bajar; b.ontouchend = b.ontouchcancel = soltar; b.onmousedown = bajar; b.onmouseup = b.onmouseleave = soltar; }
      return b;
    };
    const tactil = o.tactil ?? (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches), mandos = crear("div", `mandos${tactil ? "" : " oculto"}`); mandos.id = "mandosJuego";
    const cruceta = crear("div", "cruceta"), botones = crear("div", "botones");
    cruceta.append(mando("▲", "arriba", "m-arriba"), mando("◀", "izquierda", "m-izquierda"), mando("▶", "derecha", "m-derecha"), mando("▼", "abajo", "m-abajo")); botones.append(mando("✕", "cancelar", "m-b"), mando("OK", "ok", "m-a")); mandos.append(cruceta, botones);
    zona.prepend(lienzo); zona.append(mandos);
    // Escala entera; solo se reduce si la pantalla es más pequeña que el juego.
    const ajustar = (): void => { const libre = zona.clientWidth - (o.reservado?.() ?? 0), cabe = Math.min(libre / W, zona.clientHeight / H), z = cabe >= 1 ? Math.floor(cabe) : Math.max(0.25, cabe); lienzo.style.width = `${W * z}px`; lienzo.style.height = `${H * z}px`; };
    const pulsadas: string[] = [];
    const alBajar = (ev: KeyboardEvent): void => {
      if (o.alTecla?.(ev)) return;
      const t = ev.target as HTMLElement | null; if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      const k = TECLAS[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key]; if (!k) return;
      ev.preventDefault(); if (ev.repeat) return;
      j.teclas.add(k); j.pulsar(k); if ((DIRECCIONES as readonly string[]).includes(k)) { pulsadas.push(k); j.mantener = k; }
    };
    const alSubir = (ev: KeyboardEvent): void => { const k = TECLAS[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key]; j.teclas.delete(k); const i = pulsadas.lastIndexOf(k); if (i >= 0) pulsadas.splice(i, 1); j.mantener = pulsadas[pulsadas.length - 1] ?? ""; };
    const alPerderFoco = (): void => { pulsadas.length = 0; j.mantener = ""; j.teclas.clear(); };
    document.addEventListener("keydown", alBajar, true); document.addEventListener("keyup", alSubir, true); window.addEventListener("resize", ajustar); window.addEventListener("blur", alPerderFoco);
    let vivo = true, previo = performance.now(), resto = 0;
    const parar = (): void => { if (!vivo) return; vivo = false; clearInterval(fundido); musica.pause(); lienzo.remove(); mandos.remove(); document.removeEventListener("keydown", alBajar, true); document.removeEventListener("keyup", alSubir, true); window.removeEventListener("resize", ajustar); window.removeEventListener("blur", alPerderFoco); if (juegoActual === j) juegoActual = null; lienzos.clear(); tiras.clear(); textos.clear(); pintorDeJuego.vaciar(); };
    const cuadro = (ahora: number): void => {
      if (!vivo) return; requestAnimationFrame(cuadro);
      resto = Math.min(resto + ahora - previo, 250); previo = ahora;
      for (; resto >= 1000 / TICKS_POR_SEGUNDO; resto -= 1000 / TICKS_POR_SEGUNDO) j.tick();
      if (o.alCuadro && !o.alCuadro()) return;
      pintarJuego(g, j, W, H);
    };
    ajustar(); requestAnimationFrame(cuadro);
    return { juego: j, lienzo, mandos, parar, ajustar };
  };
  /** Clave de las partidas guardadas: por el identificador del proyecto (la de antes, por nombre, se sigue leyendo en la ranura 1). */
  export const claveDePartida = (p: Proyecto): string => `retablo_partida_${p.id}`;
  export const claveViejaDePartida = (p: Proyecto): string => `retablo_partida_${aId(p.nombre, "proyecto")}`;
  /**
   * Pantalla del título: «Nueva partida», «Continuar» (la partida guardada más reciente) y, si se da `salir`, «Salir».
   * Se maneja con el teclado, el ratón o el dedo. La usan el juego exportado y la prueba de juego.
   */
  export const mostrarTitulo = (zona: HTMLElement, p: Proyecto, o: { clave: string; claveVieja?: string; titulo?: string; alEmpezar: (partida: EstadoGuardado | null) => void; salir?: () => void }): (() => void) => {
    const leer = (k: string): EstadoGuardado | null => { try { const t = localStorage.getItem(k); return t ? JSON.parse(t) as EstadoGuardado : null; } catch { return null; } };
    const partidas = Array.from({ length: RANURAS_DE_GUARDADO }, (_x, i) => leer(i ? `${o.clave}_${i + 1}` : o.clave) ?? (i === 0 && o.claveVieja ? leer(o.claveVieja) : null)).filter(e => e !== null) as EstadoGuardado[];
    const ultima = partidas.sort((a, b) => num(b.fecha) - num(a.fecha))[0] ?? null;
    const titulo = crear("div", "titulo"); titulo.id = "titulo"; const nombre = crear("h1", "", o.titulo || p.nombre);
    const opciones: HTMLButtonElement[] = []; let indice = 0;
    const marcar = (): void => opciones.forEach((b, i) => b.classList.toggle("activo", i === indice));
    const cerrar = (): void => { document.removeEventListener("keydown", teclas, true); titulo.remove(); };
    const opcion = (texto: string, id: string, f: () => void): void => { const b = crear("button", "", tr(texto)); b.type = "button"; b.id = id; b.onclick = () => { cerrar(); f(); }; opciones.push(b); };
    opcion("Nueva partida", "nuevaPartida", () => o.alEmpezar(null));
    if (ultima) { opcion("Continuar", "continuarPartida", () => o.alEmpezar(ultima)); indice = 1; }
    if (o.salir) opcion("Salir", "salirTitulo", o.salir);
    const teclas = (ev: KeyboardEvent): void => {
      if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); indice = (indice + (ev.key === "ArrowUp" ? opciones.length - 1 : 1)) % opciones.length; marcar(); }
      else if (ev.key === "Enter" || ev.key === " " || ev.key.toLowerCase() === "z") { ev.preventDefault(); opciones[indice].click(); }
    };
    document.addEventListener("keydown", teclas, true);
    titulo.append(nombre, ...opciones); zona.append(titulo); marcar();
    return cerrar;
  };
}
