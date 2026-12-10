// Lienzo de edición: dibuja la vista del personaje y aplica las herramientas de píxel y de esqueleto.
namespace Retablo {
  export const HERRAMIENTAS: { id: Herramienta; nombre: string; tecla: string }[] = [
    { id: "lapiz", nombre: "Lápiz", tecla: "B" }, { id: "goma", nombre: "Goma", tecla: "E" }, { id: "relleno", nombre: "Relleno", tecla: "G" },
    { id: "linea", nombre: "Línea", tecla: "L" }, { id: "rect", nombre: "Rectángulo", tecla: "R" }, { id: "cuentagotas", nombre: "Cuentagotas", tecla: "I" },
    { id: "seleccion", nombre: "Selección", tecla: "M" }, { id: "varita", nombre: "Varita", tecla: "W" }, { id: "lazo", nombre: "Lazo", tecla: "Q" },
    { id: "mover", nombre: "Mover", tecla: "V" }, { id: "transformar", nombre: "Transformar", tecla: "T" }, { id: "hueso", nombre: "Hueso", tecla: "H" }
  ];

  /** Tamaño del lienzo que se edita ahora. */
  export const tamanoVista = (): { w: number; h: number } => {
    const pj = pjActual(), e = estampaActual();
    return e ? { w: e.w, h: e.h } : pj ? { w: pj.lienzo.w, h: pj.lienzo.h } : { w: 64, h: 64 };
  };
  const tenir = (m: Mapa, tinte: number, alfa: number): Mapa => {
    const r = crearMapa(m.w, m.h);
    for (let i = 0; i < m.u.length; i++) { const c = m.u[i], a = c >>> 24; if (a) r.u[i] = ((mezclar(c | 0xff000000, tinte, 0.55) & 0xffffff) | (Math.round(a * alfa) << 24)) >>> 0; }
    return r;
  };
  /** Imagen que se ve en el lienzo (sin guías): lo que está compuesto más la selección flotante. */
  export const componerVista = (conCebolla = true): Mapa => {
    const pj = pjActual(), t = tamanoVista(), vista = crearMapa(t.w, t.h);
    if (!pj) return vista;
    if (app.modo === "piezas") {
      if (app.aislar && app.hueso) { pegar(vista, hornearPose(pj, {}), 0, 0, 0.28); pegar(vista, hornearPose(pj, {}, { soloHueso: app.hueso, sinContorno: true })); }
      else pegar(vista, hornearPose(pj, {}));
    } else if (app.modo === "animacion") {
      const a = animActual();
      if (a) {
        const n = a.fotogramas.length;
        if (conCebolla && n > 1) {
          if (app.cebollaAntes && (app.foto > 0 || a.bucle)) pegar(vista, tenir(compuesto(pj, a, (app.foto - 1 + n) % n), rgba(240, 80, 90), 0.42));
          if (app.cebollaDespues && (app.foto < n - 1 || a.bucle)) pegar(vista, tenir(compuesto(pj, a, (app.foto + 1) % n), rgba(70, 150, 250), 0.42));
        }
        pegar(vista, compuesto(pj, a, app.foto));
      }
    } else { const e = estampaActual(); if (e) pegar(vista, componerEstampa(pj, e)); }
    if (app.flotante) pegar(vista, app.flotante.mapa, app.flotante.x, app.flotante.y);
    return vista;
  };

  let pendiente = false;
  /** Pide repintar el lienzo en el siguiente cuadro. */
  export const pintarLienzo = (): void => {
    if (pendiente) return; pendiente = true;
    requestAnimationFrame(() => { pendiente = false; pintarLienzoYa(); });
  };
  const fuera = document.createElement("canvas");
  export const pintarLienzoYa = (): void => {
    const lienzo = $<HTMLCanvasElement>("lienzo"), ctx = lienzo.getContext("2d") as CanvasRenderingContext2D;
    const t = tamanoVista(), z = app.zoom, pj = pjActual();
    if (lienzo.width !== t.w * z || lienzo.height !== t.h * z) { lienzo.width = t.w * z; lienzo.height = t.h * z; lienzo.style.width = `${t.w * z}px`; lienzo.style.height = `${t.h * z}px`; }
    lienzo.style.backgroundSize = `${z * 2}px ${z * 2}px`; lienzo.style.backgroundPosition = `0 0, 0 ${z}px, ${z}px ${-z}px, ${-z}px 0`;
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    $("sinPersonaje").classList.toggle("oculto", !!pj);
    lienzo.classList.toggle("oculto", !pj);
    if (!pj) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mapaACanvas(componerVista(), fuera), 0, 0, t.w * z, t.h * z);
    if (app.rejilla && z >= 6) {
      ctx.strokeStyle = "rgba(160,180,210,0.13)"; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 1; x < t.w; x++) { ctx.moveTo(x * z + 0.5, 0); ctx.lineTo(x * z + 0.5, t.h * z); }
      for (let y = 1; y < t.h; y++) { ctx.moveTo(0, y * z + 0.5); ctx.lineTo(t.w * z, y * z + 0.5); }
      ctx.stroke();
    }
    const dePersonaje = app.modo === "piezas" || app.modo === "animacion";
    if (dePersonaje) {
      // Línea del suelo y marca del ancla.
      ctx.strokeStyle = "rgba(245,200,80,0.55)"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(0, pj.ancla.y * z + 0.5); ctx.lineTo(t.w * z, pj.ancla.y * z + 0.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#f5c850"; ctx.fillRect(pj.ancla.x * z - 1, pj.ancla.y * z - 5, 3, 10);
    }
    if (app.simetria) {
      const eje = ejeSimetria(); ctx.strokeStyle = "rgba(120,220,255,0.5)"; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(eje * z + 0.5, 0); ctx.lineTo(eje * z + 0.5, t.h * z); ctx.stroke(); ctx.setLineDash([]);
    }
    if (dePersonaje && (app.verHuesos || app.herramienta === "hueso") && pj.esqueleto.huesos.length && (app.modo === "piezas" || enRetoque())) pintarHuesos(ctx, pj, z);
    const s = app.seleccion, k = app.mascara;
    if (k && !app.flotante) {
      // Selección con forma: «hormigas» por el borde de la máscara.
      const bordes = bordesDe(k);
      for (const [color, raya] of [["#000", [] as number[]], ["#fff", [4, 4]]] as [string, number[]][]) {
        ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.setLineDash(raya); ctx.beginPath();
        for (const [x0, y0, x1, y1] of bordes) { ctx.moveTo(x0 * z + 0.5, y0 * z + 0.5); ctx.lineTo(x1 * z + 0.5, y1 * z + 0.5); }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    } else if (s) {
      ctx.lineWidth = 1; ctx.strokeStyle = "#000"; ctx.setLineDash([]); ctx.strokeRect(s.x * z + 0.5, s.y * z + 0.5, s.w * z - 1, s.h * z - 1);
      ctx.strokeStyle = app.flotante ? "#ffd166" : "#fff"; ctx.setLineDash([4, 4]); ctx.strokeRect(s.x * z + 0.5, s.y * z + 0.5, s.w * z - 1, s.h * z - 1); ctx.setLineDash([]);
    }
    if (trazoLazo && trazoLazo.length > 1) {
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(trazoLazo[0][0] * z, trazoLazo[0][1] * z);
      for (const [x, y] of trazoLazo) ctx.lineTo(x * z, y * z);
      ctx.stroke(); ctx.setLineDash([]);
    }
    // Asas de la transformación libre: esquinas para escalar y un punto arriba para girar.
    const f = app.flotante;
    if (f && app.herramienta === "transformar") {
      const a = asasDe(f, z);
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.centro[0], a.caja.y); ctx.lineTo(a.giro[0], a.giro[1]); ctx.stroke();
      for (const [x, y] of [...a.esquinas, a.giro]) { ctx.fillStyle = "#0d1320"; ctx.fillRect(x - 4, y - 4, 8, 8); ctx.strokeStyle = "#ffd166"; ctx.strokeRect(x - 3.5, y - 3.5, 7, 7); }
    }
  };
  /** Bordes de la máscara, guardados mientras la máscara no cambie. */
  let bordesGuardados: { k: Mascara; b: number[][] } | null = null;
  const bordesDe = (k: Mascara): number[][] => { if (!bordesGuardados || bordesGuardados.k !== k) bordesGuardados = { k, b: bordesDeMascara(k) }; return bordesGuardados.b; };
  /** Posición en pantalla de las asas de un trozo flotante. */
  const asasDe = (f: Flotante, z: number): { caja: Caja; esquinas: [number, number][]; giro: [number, number]; centro: [number, number] } => {
    const caja = { x: f.x * z, y: f.y * z, w: f.mapa.w * z, h: f.mapa.h * z }, centro: [number, number] = [caja.x + caja.w / 2, caja.y + caja.h / 2];
    return { caja, centro, esquinas: [[caja.x, caja.y], [caja.x + caja.w, caja.y], [caja.x, caja.y + caja.h], [caja.x + caja.w, caja.y + caja.h]], giro: [centro[0], caja.y - 18] };
  };
  const poseVista = (): Pose => { const a = animActual(); return app.modo === "animacion" && a && a.origen === "esqueleto" ? poseDeFotograma(a, app.foto) : {}; };
  const pintarHuesos = (ctx: CanvasRenderingContext2D, pj: Personaje, z: number): void => {
    const pose = poseVista(), mundo = resolverPose(pj.esqueleto, pose);
    ctx.lineWidth = 2; ctx.lineCap = "round";
    for (const h of pj.esqueleto.huesos) {
      if (!h.padre) continue; const a = mundo[h.padre], b = mundo[h.id]; if (!a || !b) continue;
      ctx.strokeStyle = h.id === app.hueso || h.padre === app.hueso ? "rgba(255,170,90,0.95)" : "rgba(120,220,255,0.6)";
      ctx.beginPath(); ctx.moveTo(a.x * z, a.y * z); ctx.lineTo(b.x * z, b.y * z); ctx.stroke();
    }
    for (const h of pj.esqueleto.huesos) {
      const p = mundo[h.id]; if (!p) continue; const activo = h.id === app.hueso;
      ctx.beginPath(); ctx.arc(p.x * z, p.y * z, activo ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = activo ? "#ff8a3c" : "#0d1320"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = activo ? "#fff" : "#78dcff"; ctx.stroke();
    }
    const puntos = resolverPuntos(pj.esqueleto, pose);
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 1.5;
    for (const q of Object.values(puntos)) { ctx.beginPath(); ctx.moveTo(q.x * z - 4, q.y * z); ctx.lineTo(q.x * z + 4, q.y * z); ctx.moveTo(q.x * z, q.y * z - 4); ctx.lineTo(q.x * z, q.y * z + 4); ctx.stroke(); }
  };

  // ---- Selección flotante y portapapeles ----
  /** Fija en la capa la selección flotante, si la hay. */
  export const soltarFlotante = (): void => {
    const f = app.flotante; if (!f) return;
    app.flotante = null; app.mascara = null;
    const obj = objetivo(); if (!obj) return;
    const actual = obj.leer(), m = actual ? clonarMapa(actual) : crearMapa(obj.w, obj.h);
    pegarCopia(m, f.mapa, f.x, f.y); obj.escribir(m);
    invalidar();
  };
  interface Edicion { m: Mapa; obj: Objetivo; borrado: Mapa | null }
  /** Prepara la capa actual para modificarla: guarda el paso de deshacer y trabaja sobre una copia. */
  const empezarEdicion = (): Edicion | null => {
    const obj = objetivo();
    if (!obj) { estado(tr(app.modo === "piezas" ? "Elige un hueso y una capa para dibujar su pieza." : "No hay ninguna capa donde pintar.")); return null; }
    recordar();
    const actual = obj.leer(), m = actual ? clonarMapa(actual) : crearMapa(obj.w, obj.h); obj.escribir(m);
    let borrado: Mapa | null = null;
    if (obj.borrado) { const b = obj.borrado.leer(); borrado = b ? clonarMapa(b) : crearMapa(obj.w, obj.h); obj.borrado.escribir(borrado); }
    return { m, obj, borrado };
  };
  const terminarEdicion = (e: Edicion): void => { olvidarCaja(e.m); invalidar(); pintarTodo(); };
  const enSeleccion = (x: number, y: number): boolean => {
    const k = app.mascara; if (k && !app.flotante) return x >= 0 && y >= 0 && x < k.w && y < k.h && k.m[y * k.w + x] === 1;
    const s = app.seleccion; return !s || (x >= s.x && y >= s.y && x < s.x + s.w && y < s.y + s.h);
  };
  /** Pone una selección con forma (o la quita), con su caja como selección rectangular. */
  export const ponerMascara = (k: Mascara | null): void => { app.mascara = k; app.seleccion = k ? { ...k.caja } : null; };
  export const ejeSimetria = (): number => { const pj = pjActual(); return estampaActual() ? tamanoVista().w / 2 : pj ? pj.ancla.x : 0; };
  const pixel = (e: Edicion, x: number, y: number, c: number): void => {
    if (!dentro(e.m, x, y) || !enSeleccion(x, y)) return;
    const i = y * e.m.w + x; e.m.u[i] = c;
    if (c === 0 && e.borrado) e.borrado.u[i] = 0xff000000;
  };
  const punto = (e: Edicion, x: number, y: number, c: number): void => {
    const n = app.pincel, o = Math.floor((n - 1) / 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      pixel(e, x - o + i, y - o + j, c);
      if (app.simetria) pixel(e, Math.round(2 * ejeSimetria()) - 1 - (x - o + i), y - o + j, c);
    }
  };
  const cajaDeCapa = (): Caja | null => { const m = objetivo()?.leer(); return m ? calcularCaja(m) : null; };
  /** Levanta la selección (o toda la capa) como flotante. */
  const levantar = (): boolean => {
    if (app.flotante) return true;
    const k = app.mascara, region = k ? k.caja : app.seleccion ?? cajaDeCapa();
    if (!region) { estado(tr("No hay nada que mover en esta capa.")); return false; }
    const e = empezarEdicion(); if (!e) return false;
    const trozo = k ? recortarMascara(e.m, k) : recortar(e.m, region.x, region.y, region.w, region.h);
    if (estaVacio(trozo)) { estado(tr("No hay nada que mover en esta capa.")); }
    if (k) borrarMascara(e.m, k); else borrarRect(e.m, region.x, region.y, region.w, region.h);
    olvidarCaja(e.m);
    app.flotante = { mapa: trozo, x: region.x, y: region.y }; app.seleccion = { ...region };
    invalidar();
    return true;
  };
  export const copiar = (): void => {
    if (app.flotante) { app.portapapeles = { ...app.flotante }; estado(tr("Copiado.")); return; }
    const m = objetivo()?.leer(), k = app.mascara, region = k ? k.caja : app.seleccion ?? (m ? calcularCaja(m) : null);
    if (!m || !region) { estado(tr("No hay nada que copiar.")); return; }
    app.portapapeles = { mapa: k ? recortarMascara(m, k) : recortar(m, region.x, region.y, region.w, region.h), x: region.x, y: region.y };
    estado(tr("Copiado."));
  };
  /** Copia lo que se ve dentro de la selección (todas las capas compuestas). */
  export const copiarVisible = (): boolean => {
    const s = app.seleccion; if (!s) { estado(tr("Primero selecciona una zona.")); return false; }
    const vista = componerVista(false);
    app.portapapeles = { mapa: app.mascara ? recortarMascara(vista, app.mascara) : recortar(vista, s.x, s.y, s.w, s.h), x: s.x, y: s.y };
    estado(tr("Copiado."));
    return true;
  };
  export const borrarSeleccion = (): void => {
    if (app.flotante) { app.flotante = null; app.seleccion = null; app.mascara = null; invalidar(); pintarTodo(); return; }
    const s = app.seleccion; if (!s) return;
    const e = empezarEdicion(); if (!e) return;
    for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) pixel(e, x, y, 0);
    terminarEdicion(e);
  };
  export const cortar = (): void => { copiar(); if (app.portapapeles) borrarSeleccion(); };
  export const pegarPortapapeles = (): void => {
    const p = app.portapapeles; if (!p) { estado(tr("El portapapeles está vacío.")); return; }
    soltarFlotante();
    const obj = objetivo(); if (!obj) { estado(tr("No hay ninguna capa donde pintar.")); return; }
    recordar();
    const x = limitar(p.x, 0, Math.max(0, obj.w - p.mapa.w)), y = limitar(p.y, 0, Math.max(0, obj.h - p.mapa.h));
    app.flotante = { mapa: p.mapa, x, y }; app.seleccion = { x, y, w: p.mapa.w, h: p.mapa.h }; app.herramienta = "mover";
    invalidar(); pintarTodo(); estado(tr("Pegado: arrástralo a su sitio. Intro o Esc para fijarlo."));
  };
  export const seleccionarTodo = (): void => { soltarFlotante(); const t = tamanoVista(); app.mascara = null; app.seleccion = { x: 0, y: 0, w: t.w, h: t.h }; pintarLienzo(); };
  export const deseleccionar = (): void => { soltarFlotante(); app.seleccion = null; app.mascara = null; pintarTodo(); };
  /** Invierte la selección: lo que no estaba seleccionado pasa a estarlo. */
  export const invertirSeleccion = (): void => {
    soltarFlotante(); const t = tamanoVista(), k = app.mascara ?? (app.seleccion ? mascaraRect(t.w, t.h, app.seleccion) : null);
    const m = new Uint8Array(t.w * t.h); for (let i = 0; i < m.length; i++) m[i] = k ? k.m[i] ^ 1 : 1;
    ponerMascara(crearMascara(t.w, t.h, m)); pintarLienzo();
  };
  // ---- Transformación libre ----
  /** Prepara el trozo flotante para transformarlo (lo levanta si hace falta). */
  const prepararTransformacion = (): Flotante | null => {
    if (!levantar() || !app.flotante) return null;
    const f = app.flotante;
    if (!f.original) { f.original = f.mapa; f.ox = f.x; f.oy = f.y; f.sx = 1; f.sy = 1; f.giro = 0; }
    return f;
  };
  /** Aplica escala y giro al trozo flotante, desde el original (no se acumulan pérdidas). */
  export const transformarFlotante = (sx: number, sy: number, giro: number): void => {
    const f = prepararTransformacion(); if (!f || !f.original) return;
    // El centro del trozo se queda donde está.
    const cx = f.x + f.mapa.w / 2, cy = f.y + f.mapa.h / 2, r = transformarTrozo(f.original, sx, sy, giro), x = Math.round(cx - r.mapa.w / 2), y = Math.round(cy - r.mapa.h / 2);
    app.flotante = { ...f, mapa: r.mapa, x, y, sx, sy, giro };
    app.seleccion = { x, y, w: r.mapa.w, h: r.mapa.h };
    pintarLienzo(); pintarHerramientas();
  };
  /** Voltea la selección flotante, la selección o la capa entera. */
  export const espejar = (eje: "h" | "v"): void => {
    const voltear = eje === "h" ? espejoH : espejoV;
    if (app.mascara && !app.flotante) levantar();
    if (app.flotante) { const f = app.flotante; app.flotante = f.original ? { ...f, original: voltear(f.original), mapa: voltear(f.mapa) } : { ...f, mapa: voltear(f.mapa) }; pintarLienzo(); return; }
    const e = empezarEdicion(); if (!e) return;
    const t = app.seleccion ?? { x: 0, y: 0, w: e.m.w, h: e.m.h }, trozo = voltear(recortar(e.m, t.x, t.y, t.w, t.h));
    borrarRect(e.m, t.x, t.y, t.w, t.h); pegarCopia(e.m, trozo, t.x, t.y);
    terminarEdicion(e);
  };
  /** Mueve la selección con las flechas. */
  export const empujar = (dx: number, dy: number): void => {
    if (!levantar() || !app.flotante) return;
    app.flotante = { ...app.flotante, x: app.flotante.x + dx, y: app.flotante.y + dy };
    if (app.seleccion) app.seleccion = { ...app.seleccion, x: app.seleccion.x + dx, y: app.seleccion.y + dy };
    pintarLienzo();
  };
  export const elegirHerramienta = (h: Herramienta): void => {
    if (h !== "mover" && h !== "transformar") soltarFlotante();
    app.herramienta = h;
    if (h === "transformar" && pjActual() && objetivo()) prepararTransformacion();
    pintarHerramientas(); pintarLienzo();
  };

  // ---- Esqueleto con el ratón ----
  /** Hueso cuya articulación está más cerca del punto (en píxeles de lienzo), o "" si ninguno está cerca. */
  const huesoCerca = (pj: Personaje, x: number, y: number): string => {
    const mundo = resolverPose(pj.esqueleto, poseVista()), radio = Math.max(2.5, 12 / app.zoom);
    let mejor = "", dist = radio;
    for (const h of pj.esqueleto.huesos) { const p = mundo[h.id]; if (!p) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < dist || (d === dist && h.id === app.hueso)) { dist = d; mejor = h.id; } }
    return mejor;
  };
  // ---- Ratón ----
  interface Trazo {
    herramienta: Herramienta; x0: number; y0: number; ux: number; uy: number;
    edicion?: Edicion; base?: Mapa; relleno?: boolean;
    flot?: { x: number; y: number }; sel?: Caja | null; previa?: Mascara | null; modoSel?: "nueva" | "unir" | "restar";
    transformar?: { como: "mover" | "escalar" | "girar"; f: Flotante; esquina: number; a0: number };
    hueso?: { id: string; inicio: Personaje | null; pose: Pose; grabado: boolean; fx: number; fy: number; solo: boolean; trasladar: boolean };
  }
  let trazo: Trazo | null = null, trazoLazo: [number, number][] | null = null;
  /** Mayús suma a la selección y Alt la resta. */
  const modoDeSeleccion = (ev: PointerEvent | MouseEvent): "nueva" | "unir" | "restar" => ev.shiftKey ? "unir" : ev.altKey ? "restar" : "nueva";
  const juntar = (t: Trazo, k: Mascara | null): Mascara | null => t.modoSel === "unir" ? combinarMascaras(t.previa ?? null, k, "unir") : t.modoSel === "restar" ? combinarMascaras(t.previa ?? null, k, "restar") : k;
  const posicion = (ev: PointerEvent, exacta = false): { x: number; y: number } => {
    const c = $<HTMLCanvasElement>("lienzo"), r = c.getBoundingClientRect(), t = tamanoVista();
    const fx = (ev.clientX - r.left) * t.w / r.width, fy = (ev.clientY - r.top) * t.h / r.height;
    return exacta ? { x: fx, y: fy } : { x: Math.floor(fx), y: Math.floor(fy) };
  };
  const tomarColor = (x: number, y: number): void => {
    const c = leer(componerVista(false), x, y);
    if (c >>> 24) { app.color = c; pintarPaleta(); estado(`${tr("Color tomado:")} ${colorAHex(c, true)}`); }
  };
  const alBajar = (ev: PointerEvent): void => {
    if (!pjActual()) return;
    ev.preventDefault();
    const lienzo = $<HTMLCanvasElement>("lienzo"); lienzo.setPointerCapture(ev.pointerId);
    const { x, y } = posicion(ev);
    let h = app.herramienta;
    if (ev.button === 2 || (ev.altKey && h !== "hueso" && h !== "mover" && h !== "seleccion" && h !== "varita" && h !== "lazo" && h !== "transformar")) h = "cuentagotas";
    trazo = { herramienta: h, x0: x, y0: y, ux: x, uy: y };
    if (h === "cuentagotas") { tomarColor(x, y); return; }
    if (h === "seleccion" || h === "lazo" || h === "varita") {
      soltarFlotante(); const t = tamanoVista();
      trazo.modoSel = modoDeSeleccion(ev); trazo.sel = app.seleccion; trazo.previa = app.mascara ?? (app.seleccion ? mascaraRect(t.w, t.h, app.seleccion) : null);
      if (h === "varita") {
        // En el retoque se elige sobre lo que se ve; en las demás capas, sobre la capa.
        const capa = objetivo()?.leer(), fuente = enRetoque() || !capa ? componerVista(false) : capa;
        ponerMascara(juntar(trazo, mascaraVarita(fuente, x, y, app.tolerancia, app.contigua)));
        trazo = null; estado(app.mascara ? `${tr("Seleccionados")} ${app.mascara.m.reduce((s2, v) => s2 + v, 0)} ${tr("píxeles")}` : tr("Selección quitada.")); pintarTodo(); return;
      }
      if (h === "lazo") { const e = posicion(ev, true); trazoLazo = [[e.x, e.y]]; }
      else if (trazo.modoSel === "nueva") ponerMascara(null);
      pintarLienzo(); return;
    }
    if (h === "transformar") {
      const f = app.flotante?.original ? app.flotante : prepararTransformacion(); if (!f) { trazo = null; return; }
      const e = posicion(ev, true), z = app.zoom, a = asasDe(f, z), px = e.x * z, py = e.y * z, cerca = (q: [number, number]): boolean => Math.abs(q[0] - px) <= 7 && Math.abs(q[1] - py) <= 7;
      const esquina = a.esquinas.findIndex(cerca), dentroCaja = px >= a.caja.x && py >= a.caja.y && px <= a.caja.x + a.caja.w && py <= a.caja.y + a.caja.h;
      const como = esquina >= 0 ? "escalar" : cerca(a.giro) || !dentroCaja ? "girar" : "mover";
      trazo.transformar = { como, f: { ...f }, esquina, a0: Math.atan2(py - a.centro[1], px - a.centro[0]) };
      trazo.flot = { x: f.x, y: f.y }; pintarLienzo(); return;
    }
    if (h === "mover") {
      const f = app.flotante;
      if (f && !(x >= f.x && y >= f.y && x < f.x + f.mapa.w && y < f.y + f.mapa.h)) { soltarFlotante(); app.seleccion = null; trazo = null; pintarTodo(); return; }
      if (!levantar() || !app.flotante) { trazo = null; return; }
      trazo.flot = { x: app.flotante.x, y: app.flotante.y }; pintarLienzo(); return;
    }
    if (h === "hueso") { bajarHueso(ev, trazo); return; }
    soltarFlotante();
    const e = empezarEdicion(); if (!e) { trazo = null; return; }
    trazo.edicion = e;
    const c = h === "goma" ? 0 : app.color;
    if (h === "lapiz" || h === "goma") punto(e, x, y, c);
    else if (h === "relleno") {
      if (e.obj.borrado) {
        // En el retoque se rellena la zona que se ve (horneado + retoque) y se pinta encima.
        const ref = componerVista(false), centinela = leer(ref, x, y) === 0xff010203 ? 0xff030201 : 0xff010203;
        for (const i of rellenar(ref, x, y, centinela, app.seleccion)) e.m.u[i] = app.color;
      } else rellenar(e.m, x, y, app.color, app.seleccion);
    } else { trazo.base = clonarMapa(e.m); trazo.relleno = ev.shiftKey; punto(e, x, y, c); }
    olvidarCaja(e.m); invalidar(); pintarLienzo();
  };
  const bajarHueso = (ev: PointerEvent, t: Trazo): void => {
    const pj = pjActual() as Personaje, a = animActual();
    const valido = app.modo === "piezas" || (app.modo === "animacion" && a?.origen === "esqueleto");
    if (!valido || !pj.esqueleto.huesos.length) { estado(tr("La herramienta de hueso funciona en «Piezas» y en las animaciones de esqueleto.")); trazo = null; return; }
    const exacta = posicion(ev, true), id = huesoCerca(pj, exacta.x, exacta.y) || app.hueso;
    if (!id) { trazo = null; return; }
    soltarFlotante();
    if (id !== app.hueso) { app.hueso = id; pintarTodo(); }
    t.hueso = { id, inicio: null, pose: poseVista(), grabado: false, fx: exacta.x, fy: exacta.y, solo: ev.altKey, trasladar: ev.shiftKey };
  };
  const moverHuesoRaton = (ev: PointerEvent, t: Trazo): void => {
    const pj = pjActual() as Personaje, th = t.hueso; if (!th) return;
    const p = posicion(ev, true);
    if (app.modo === "piezas") {
      const dx = Math.round(p.x - th.fx), dy = Math.round(p.y - th.fy);
      if (!th.grabado) { if (!dx && !dy) return; recordar(); th.grabado = true; th.inicio = clonar(pj); }
      const inicio = th.inicio as Personaje;
      pj.esqueleto = clonar(inicio.esqueleto); pj.piezas = clonar(inicio.piezas);
      moverHueso(pj, th.id, dx, dy, th.solo);
      estado(`${th.id}: ${dx >= 0 ? "+" : ""}${dx}, ${dy >= 0 ? "+" : ""}${dy}`);
    } else {
      const anim = animActual() as Animacion, mundo = resolverPose(pj.esqueleto, th.pose)[th.id]; if (!mundo) return;
      const pose = clonar(th.pose), ph: PoseHueso = { ...(pose[th.id] ?? {}) };
      if (th.trasladar) { ph.dx = num(th.pose[th.id]?.dx) + Math.round(p.x - th.fx); ph.dy = num(th.pose[th.id]?.dy) + Math.round(p.y - th.fy); }
      else {
        if (Math.hypot(p.x - mundo.x, p.y - mundo.y) < 1) return;
        let d = (Math.atan2(p.y - mundo.y, p.x - mundo.x) - Math.atan2(th.fy - mundo.y, th.fx - mundo.x)) * 180 / Math.PI;
        while (d > 180) d -= 360; while (d < -180) d += 360;
        if (Math.hypot(th.fx - mundo.x, th.fy - mundo.y) < 1) d = 0;
        ph.a = Math.round(num(th.pose[th.id]?.a) + d);
      }
      if (!th.grabado) { recordar(); th.grabado = true; }
      pose[th.id] = ph; fijarClave(anim, app.foto, pose);
      estado(`${th.id}: ${Math.round(num(ph.a))}° · ${num(ph.dx)}, ${num(ph.dy)}`);
    }
    invalidar(); pintarLienzo();
  };
  /** Arrastre con la herramienta Transformar: mover, escalar desde una esquina o girar alrededor del centro. */
  const moverTransformacion = (ev: PointerEvent, t: Trazo): void => {
    const tr0 = t.transformar; if (!tr0 || !app.flotante) return;
    const e = posicion(ev, true), z = app.zoom, f0 = tr0.f, a = asasDe(f0, z), px = e.x * z, py = e.y * z;
    if (tr0.como === "mover") {
      const nx = (t.flot?.x ?? f0.x) + Math.round(e.x - t.x0 - 0.5), ny = (t.flot?.y ?? f0.y) + Math.round(e.y - t.y0 - 0.5);
      app.flotante = { ...app.flotante, x: nx, y: ny }; app.seleccion = { x: nx, y: ny, w: app.flotante.mapa.w, h: app.flotante.mapa.h }; pintarLienzo(); return;
    }
    if (tr0.como === "girar") {
      let d = (Math.atan2(py - a.centro[1], px - a.centro[0]) - tr0.a0) * 180 / Math.PI + num(f0.giro);
      if (ev.shiftKey) d = Math.round(d / 15) * 15;
      app.flotante = { ...f0 }; transformarFlotante(num(f0.sx, 1), num(f0.sy, 1), Math.round(((d % 360) + 360) % 360)); return;
    }
    // Escalar: la esquina contraria queda quieta en la medida; se calcula la escala nueva por la distancia al centro.
    const ow = (f0.original as Mapa).w, oh = (f0.original as Mapa).h, dx = Math.abs(px - a.centro[0]) * 2 / z, dy = Math.abs(py - a.centro[1]) * 2 / z;
    const rad = num(f0.giro) * Math.PI / 180, cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    // Con giro, la caja crece con las dos medidas; se aproxima deshaciendo el giro de la caja.
    const ex = cos > sin ? dx / Math.max(1e-6, cos + sin * oh / ow) : dy / Math.max(1e-6, sin + cos * oh / ow), ey = cos > sin ? dy / Math.max(1e-6, cos + sin * ow / oh) : dx / Math.max(1e-6, sin + cos * ow / oh);
    let sx = Math.max(1 / ow, ex / ow) * Math.sign(num(f0.sx, 1) || 1), sy = Math.max(1 / oh, ey / oh) * Math.sign(num(f0.sy, 1) || 1);
    if (ev.shiftKey) { const s2 = Math.max(Math.abs(sx), Math.abs(sy)); sx = s2 * Math.sign(sx); sy = s2 * Math.sign(sy); }
    app.flotante = { ...f0 }; transformarFlotante(Math.round(sx * 100) / 100, Math.round(sy * 100) / 100, num(f0.giro));
  };
  const alMover = (ev: PointerEvent): void => {
    const { x, y } = posicion(ev);
    const pos = document.getElementById("posicion"); if (pos) pos.textContent = `${x}, ${y}`;
    const t = trazo; if (!t) return;
    if (t.herramienta === "hueso") { moverHuesoRaton(ev, t); return; }
    if (t.herramienta === "lazo" && trazoLazo) { const e = posicion(ev, true), u = trazoLazo[trazoLazo.length - 1]; if (Math.hypot(e.x - u[0], e.y - u[1]) >= 0.5) { trazoLazo.push([e.x, e.y]); pintarLienzo(); } return; }
    if (t.herramienta === "transformar" && t.transformar) { moverTransformacion(ev, t); return; }
    if (x === t.ux && y === t.uy) return;
    if (t.herramienta === "cuentagotas") { tomarColor(x, y); }
    else if (t.herramienta === "seleccion") {
      const v = tamanoVista(), xa = limitar(Math.min(t.x0, x), 0, v.w - 1), ya = limitar(Math.min(t.y0, y), 0, v.h - 1), xb = limitar(Math.max(t.x0, x), 0, v.w - 1), yb = limitar(Math.max(t.y0, y), 0, v.h - 1);
      const caja = { x: xa, y: ya, w: xb - xa + 1, h: yb - ya + 1 };
      if (t.modoSel === "nueva") { app.mascara = null; app.seleccion = caja; } else ponerMascara(juntar(t, mascaraRect(v.w, v.h, caja)));
    } else if (t.herramienta === "mover" && t.flot && app.flotante) {
      const nx = t.flot.x + x - t.x0, ny = t.flot.y + y - t.y0;
      app.flotante = { ...app.flotante, x: nx, y: ny }; app.seleccion = { x: nx, y: ny, w: app.flotante.mapa.w, h: app.flotante.mapa.h };
    } else if (t.edicion) {
      const e = t.edicion, c = t.herramienta === "goma" ? 0 : app.color;
      if (t.herramienta === "lapiz" || t.herramienta === "goma") recorrerLinea(t.ux, t.uy, x, y, (px, py) => punto(e, px, py, c));
      else if (t.base && (t.herramienta === "linea" || t.herramienta === "rect")) {
        e.m.d.set(t.base.d);
        if (t.herramienta === "linea") recorrerLinea(t.x0, t.y0, x, y, (px, py) => punto(e, px, py, c));
        else {
          const xa = Math.min(t.x0, x), xb = Math.max(t.x0, x), ya = Math.min(t.y0, y), yb = Math.max(t.y0, y), lleno = t.relleno || ev.shiftKey;
          for (let py = ya; py <= yb; py++) for (let px = xa; px <= xb; px++) if (lleno || px === xa || px === xb || py === ya || py === yb) punto(e, px, py, c);
        }
      }
      olvidarCaja(e.m); invalidar();
    }
    t.ux = x; t.uy = y;
    pintarLienzo();
  };
  const alSubir = (): void => {
    const t = trazo; if (!t) return; trazo = null;
    if (t.herramienta === "seleccion") { if (!app.seleccion && t.sel) estado(tr("Selección quitada.")); pintarTodo(); return; }
    if (t.herramienta === "lazo") {
      const v = tamanoVista(), puntos = trazoLazo ?? []; trazoLazo = null;
      ponerMascara(puntos.length > 2 ? juntar(t, mascaraLazo(v.w, v.h, puntos)) : t.modoSel === "nueva" ? null : t.previa ?? null);
      pintarTodo(); return;
    }
    if (t.herramienta === "transformar") { pintarTodo(); return; }
    if (t.edicion) { terminarEdicion(t.edicion); return; }
    if (t.hueso?.grabado) { sanear(); invalidar(); pintarTodo(); return; }
    pintarLienzo();
  };
  export const conectarLienzo = (): void => {
    const lienzo = $<HTMLCanvasElement>("lienzo");
    lienzo.addEventListener("pointerdown", alBajar);
    lienzo.addEventListener("pointermove", alMover);
    lienzo.addEventListener("pointerup", alSubir);
    lienzo.addEventListener("pointercancel", alSubir);
    lienzo.addEventListener("contextmenu", ev => ev.preventDefault());
    $("zonaLienzo").addEventListener("wheel", ev => {
      if (!ev.ctrlKey && !ev.altKey) return;
      ev.preventDefault(); cambiarZoom(ev.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  };
  export const ZOOMS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32];
  export const cambiarZoom = (paso: number): void => {
    const i = ZOOMS.reduce((mejor, z, k) => Math.abs(z - app.zoom) < Math.abs(ZOOMS[mejor] - app.zoom) ? k : mejor, 0);
    app.zoom = ZOOMS[limitar(i + paso, 0, ZOOMS.length - 1)]; pintarHerramientas(); pintarLienzo();
  };
  /** Elige el zoom mayor con el que el lienzo cabe en su zona. */
  export const ajustarZoom = (): void => {
    const zona = $("zonaLienzo"), t = tamanoVista();
    const max = Math.min((zona.clientWidth - 24) / t.w, (zona.clientHeight - 24) / t.h);
    app.zoom = ZOOMS.filter(z => z <= max).pop() ?? 1;
  };
}
