// Esqueleto: cinemática, interpolación de poses, horneado de fotogramas y composición.
namespace Retablo {
  export interface Mundo { x: number; y: number; a: number; oculto: boolean }

  /** Huesos en orden jerárquico (cada padre antes que sus hijos). */
  export const ordenJerarquico = (esq: Esqueleto): Hueso[] => {
    const hechos = new Set<string>(), r: Hueso[] = [];
    let avance = true;
    while (avance) {
      avance = false;
      for (const h of esq.huesos) if (!hechos.has(h.id) && (h.padre === null || hechos.has(h.padre))) { hechos.add(h.id); r.push(h); avance = true; }
    }
    return r;
  };
  export const huesoDe = (esq: Esqueleto, id: string): Hueso | undefined => esq.huesos.find(h => h.id === id);
  export const descendientes = (esq: Esqueleto, id: string): string[] => {
    const r: string[] = [];
    const bajar = (padre: string): void => { for (const h of esq.huesos) if (h.padre === padre && !r.includes(h.id)) { r.push(h.id); bajar(h.id); } };
    bajar(id);
    return r;
  };
  const girar = (x: number, y: number, grados: number): [number, number] => {
    const r = grados * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return [x * c - y * s, x * s + y * c];
  };
  /**
   * Posición y giro de cada hueso en el lienzo para una pose.
   * El giro de un hueso arrastra a sus hijos; `dx` y `dy` se suman en coordenadas del lienzo.
   */
  export const resolverPose = (esq: Esqueleto, pose: Pose): Record<string, Mundo> => {
    const m: Record<string, Mundo> = {};
    for (const h of ordenJerarquico(esq)) {
      const p = pose[h.id] ?? {}, padre = h.padre ? m[h.padre] : undefined;
      const [ox, oy] = padre ? girar(h.x, h.y, padre.a) : [h.x, h.y];
      m[h.id] = { x: (padre ? padre.x : 0) + ox + num(p.dx), y: (padre ? padre.y : 0) + oy + num(p.dy), a: (padre ? padre.a : 0) + num(p.a), oculto: (padre ? padre.oculto : false) || p.oculto === true };
    }
    return m;
  };
  /** Posición en el lienzo de los puntos de efecto para una pose. */
  export const resolverPuntos = (esq: Esqueleto, pose: Pose): Record<string, { x: number; y: number; a: number }> => {
    const mundo = resolverPose(esq, pose), r: Record<string, { x: number; y: number; a: number }> = {};
    for (const q of esq.puntos) {
      const h = mundo[q.hueso]; if (!h) continue;
      const [ox, oy] = girar(q.x, q.y, h.a);
      r[q.id] = { x: h.x + ox, y: h.y + oy, a: h.a };
    }
    return r;
  };

  // ---- Interpolación ----
  export const aplicarCurva = (u: number, curva: Curva | undefined): number => {
    switch (curva) {
      case "lineal": return u;
      case "entrada": return u * u;
      case "salida": return 1 - (1 - u) * (1 - u);
      case "escalon": return u < 1 ? 0 : 1;
      default: return u * u * (3 - 2 * u);
    }
  };
  export const mezclarPoses = (a: Pose, b: Pose, u: number): Pose => {
    const r: Pose = {};
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const pa = a[id] ?? {}, pb = b[id] ?? {}, o: PoseHueso = {};
      const va = num(pa.a) + (num(pb.a) - num(pa.a)) * u, vx = num(pa.dx) + (num(pb.dx) - num(pa.dx)) * u, vy = num(pa.dy) + (num(pb.dy) - num(pa.dy)) * u;
      if (va) o.a = va; if (vx) o.dx = vx; if (vy) o.dy = vy;
      if ((u < 1 ? pa.oculto : pb.oculto) === true) o.oculto = true;
      r[id] = o;
    }
    return r;
  };
  /**
   * Pose de una animación en el instante t (0..1). La curva de cada clave gobierna el tramo que
   * llega hasta ella. En las animaciones en bucle, tras la última clave se vuelve a la primera.
   */
  export const poseEn = (claves: Clave[], t: number, bucle: boolean): Pose => {
    if (!claves.length) return {};
    if (claves.length === 1) return clonar(claves[0].pose);
    const primera = claves[0], ultima = claves[claves.length - 1];
    if (t <= primera.t && !(bucle && primera.t > 0)) return clonar(primera.pose);
    if (t >= ultima.t) {
      if (!bucle || ultima.t >= 1) return clonar(ultima.pose);
      const tramo = 1 - ultima.t + primera.t;
      return mezclarPoses(ultima.pose, primera.pose, aplicarCurva((t - ultima.t) / tramo, primera.curva));
    }
    if (t < primera.t) { const tramo = 1 - ultima.t + primera.t; return mezclarPoses(ultima.pose, primera.pose, aplicarCurva((t + 1 - ultima.t) / tramo, primera.curva)); }
    let i = 1; while (claves[i].t < t) i++;
    const a = claves[i - 1], b = claves[i];
    return b.t === a.t ? clonar(b.pose) : mezclarPoses(a.pose, b.pose, aplicarCurva((t - a.t) / (b.t - a.t), b.curva));
  };
  /** Instante (0..1) del fotograma i de una animación de n fotogramas. */
  export const instanteDe = (i: number, n: number, bucle: boolean): number => n <= 1 ? 0 : bucle ? i / n : i / (n - 1);
  export const poseDeFotograma = (anim: Animacion, i: number): Pose => poseEn(anim.claves, instanteDe(i, anim.fotogramas.length, anim.bucle), anim.bucle);
  /** Índice de la clave que cae justo en el fotograma i, o -1. */
  export const claveDeFotograma = (anim: Animacion, i: number): number => {
    const t = instanteDe(i, anim.fotogramas.length, anim.bucle);
    return anim.claves.findIndex(c => Math.abs(c.t - t) < 1e-4);
  };

  // ---- Cinemática inversa de dos huesos ----
  /**
   * Devuelve los ángulos absolutos (grados, 0 = hacia +x) del primer y segundo tramo para que una
   * cadena que nace en (ox, oy) con largos l1 y l2 llegue a (tx, ty). `codo` (+1 o -1) elige el lado de la flexión.
   */
  export const ikDosHuesos = (ox: number, oy: number, tx: number, ty: number, l1: number, l2: number, codo: number): [number, number] => {
    const dx = tx - ox, dy = ty - oy;
    const d = limitar(Math.hypot(dx, dy), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
    const base = Math.atan2(dy, dx);
    const alfa = Math.acos(limitar((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const a1 = base + codo * alfa;
    const kx = ox + Math.cos(a1) * l1, ky = oy + Math.sin(a1) * l1;
    const fx = ox + Math.cos(base) * d, fy = oy + Math.sin(base) * d;
    const a2 = Math.atan2(fy - ky, fx - kx);
    return [a1 * 180 / Math.PI, a2 * 180 / Math.PI];
  };

  // ---- Horneado ----
  export interface OpcionesHorneado { variante?: Variante; soloHueso?: string; sinContorno?: boolean }
  const capasVisibles = (pj: Personaje, variante: Variante): Capa[] => pj.capas.filter(c => !variante.capasOcultas.includes(c.id));
  /**
   * Dibuja el personaje en una pose. Los huesos se pintan de menor a mayor `z`; los huesos seguidos
   * con el mismo `grupo` forman una unidad que recibe un único contorno (si el contorno automático está activo).
   */
  export const hornearPose = (pj: Personaje, pose: Pose, opciones: OpcionesHorneado = {}): Mapa => {
    const variante = opciones.variante ?? varianteDe(pj), remapa = remapaDe(pj, variante);
    const destino = crearMapa(pj.lienzo.w, pj.lienzo.h);
    const mundo = resolverPose(pj.esqueleto, pose), reposo = resolverPose(pj.esqueleto, {});
    const capas = capasVisibles(pj, variante);
    const huesos = pj.esqueleto.huesos.slice().sort((a, b) => a.z - b.z);
    const contorno = remapa?.get(hexAColor(pj.contorno) & 0xffffff);
    const colorContorno = contorno === undefined ? hexAColor(pj.contorno, rgba(12, 13, 22)) : ((contorno | 0xff000000) >>> 0);
    let i = 0;
    while (i < huesos.length) {
      let j = i; while (j + 1 < huesos.length && huesos[j + 1].grupo === huesos[i].grupo) j++;
      const unidad = crearMapa(destino.w, destino.h);
      let hay = false;
      for (let k = i; k <= j; k++) {
        const h = huesos[k], pieza = pj.piezas[h.id], w = mundo[h.id], r = reposo[h.id];
        if (!pieza || !w || !r || w.oculto || (opciones.soloHueso && opciones.soloHueso !== h.id)) continue;
        for (const capa of capas) {
          const src = pieza.capas[capa.id]; if (!src) continue;
          estamparGirado(unidad, src, r.x, r.y, w.x, w.y, w.a, num(capa.opacidad, 1), remapa); hay = true;
        }
      }
      if (hay) {
        if (pj.contornoAuto && !opciones.sinContorno) pegarCopia(destino, contornoDe(unidad, colorContorno));
        pegar(destino, unidad);
      }
      i = j + 1;
    }
    return destino;
  };

  /** Qué efecto acompaña al golpe de un arma: un disparo con fogonazo, algo lanzado, magia o un tajo. */
  export const efectoDeArma = (arma: string): "disparo" | "lanzado" | "magia" | "tajo" => arma === "rifle" || arma === "pistola" || arma === "canon" ? "disparo" : arma === "lanzar" ? "lanzado" : arma === "baston" || arma === "apoyo" ? "magia" : "tajo";
  /** Momento del golpe dentro de una animación de ataque o habilidad, de 0 a 1. */
  export const MOMENTO_DEL_GOLPE = 0.55;
  const TONOS_EFECTO: Record<string, string[]> = { disparo: ["#ffffff", "#fff2a8", "#f7a531"], lanzado: ["#ffffff", "#d7dde8", "#8a94ab"], magia: ["#ffffff", "#a0f8ff", "#5a8cff"], tajo: ["#ffffff", "#d7f3ff", "#8fd6ff"] };
  /**
   * Formas del destello por tipo de efecto; la primera es la de siempre. Se eligen en el Taller para cada animación de ataque o habilidad.
   * rayos (fogonazo hacia delante), estrella (ocho rayos), cruz (cuatro rayos en aspa), anillo (onda que se abre), arco (media luna del tajo),
   * chispas (saltan alrededor), rafaga (tres fogonazos seguidos), espiral (giro mágico) y estela (rastro hacia atrás).
   */
  export const FORMAS_DESTELLO: Record<string, string[]> = {
    disparo: ["rayos", "rafaga", "estrella", "anillo", "chispas"],
    tajo: ["estrella", "arco", "cruz", "chispas", "anillo"],
    magia: ["estrella", "anillo", "espiral", "chispas", "cruz"],
    lanzado: ["estrella", "estela", "chispas", "cruz"]
  };
  export const NOMBRES_DESTELLO: Record<string, string> = { rayos: "Rayos", estrella: "Estrella", cruz: "Cruz", anillo: "Anillo", arco: "Arco", chispas: "Chispas", rafaga: "Ráfaga", espiral: "Espiral", estela: "Estela" };
  /** Número pseudoaleatorio fijo (0–1) para la k-ésima partícula: el mismo dibujo en cada fotograma y en cada equipo. */
  export const azarFijo = (k: number): number => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  /**
   * Dibuja un destello en un punto de efecto: `fase` va de 0 (recién salido) a 1 (apagándose) y `a` es el ángulo del arma en grados.
   * Sirve para el fogonazo en la boca del arma y para el impacto en el pecho de quien recibe. `forma` es una de FORMAS_DESTELLO
   * (la primera de su tipo si no se da o no existe).
   */
  export const pintarDestello = (m: Mapa, tipo: string, x: number, y: number, a: number, fase: number, tam = 5, forma?: string): void => {
    const [c0, c1, c2] = (TONOS_EFECTO[tipo] ?? TONOS_EFECTO.tajo).map(h => hexAColor(h)), r = Math.max(1, tam * (1 - fase * 0.6)), g = a * Math.PI / 180, dx = Math.cos(g), dy = Math.sin(g);
    const formas = FORMAS_DESTELLO[tipo] ?? FORMAS_DESTELLO.tajo, f = forma && formas.includes(forma) ? forma : forma && NOMBRES_DESTELLO[forma] ? forma : formas[0];
    const raya = (ang: number, largo: number, color: number, ox = 0, oy = 0): void => { const ex = Math.cos(g + ang), ey = Math.sin(g + ang); recorrerLinea(Math.round(x + ox), Math.round(y + oy), Math.round(x + ox + ex * largo), Math.round(y + oy + ey * largo), (px, py) => poner(m, px, py, color)); };
    const nucleo = (ox = 0, oy = 0): void => { if (fase < 0.7) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (Math.abs(i) + Math.abs(j) < 2) poner(m, Math.round(x + dx + ox + i), Math.round(y + dy + oy + j), i || j ? c1 : c0); };
    switch (f) {
      case "rayos": raya(0, r * 1.8, c2); raya(0.6, r, c2); raya(-0.6, r, c2); raya(0, r * 1.2, c1); nucleo(); break;
      case "rafaga": for (let k = 0; k < 3; k++) { const d = k * r * 0.9, s = 1 - k * 0.25; raya(0, r * 0.9 * s, k ? c2 : c1, dx * d, dy * d); raya(0.7, r * 0.5 * s, c2, dx * d, dy * d); raya(-0.7, r * 0.5 * s, c2, dx * d, dy * d); } nucleo(); break;
      case "cruz": for (let k = 0; k < 4; k++) raya(Math.PI / 4 + k * Math.PI / 2 + fase * 0.3, r * (0.9 + fase * 0.5), k % 2 ? c2 : c1); nucleo(); break;
      case "anillo": {
        // Onda que se abre desde el punto: un círculo de un píxel, con el núcleo al principio.
        const ra = Math.max(1.5, tam * (0.45 + fase * 0.8)), pasos = Math.max(12, Math.round(ra * 7));
        for (let k = 0; k < pasos; k++) { const an = k * Math.PI * 2 / pasos; poner(m, Math.round(x + Math.cos(an) * ra), Math.round(y + Math.sin(an) * ra), Math.sin(an) < -0.3 ? c1 : c2); }
        if (fase < 0.5) nucleo(-dx, -dy); break;
      }
      case "arco": {
        // Media luna del tajo, abierta hacia el filo: más gruesa en el centro y más clara por dentro.
        const ra = Math.max(2, tam * (0.9 + fase * 0.4));
        for (let k = -8; k <= 8; k++) { const an = g + k * 0.17, grueso = Math.round(2.4 * (1 - Math.abs(k) / 9)); for (let t = 0; t <= grueso; t++) poner(m, Math.round(x + Math.cos(an) * (ra - t)), Math.round(y + Math.sin(an) * (ra - t)), t === 0 ? c2 : t === grueso ? c0 : c1); }
        break;
      }
      case "chispas": for (let k = 0; k < 7; k++) { const an = azarFijo(k) * Math.PI * 2, d = tam * (0.35 + fase * 0.9) * (0.6 + azarFijo(k + 9) * 0.6), px = x + Math.cos(an) * d, py = y + Math.sin(an) * d + fase * fase * 3; poner(m, Math.round(px), Math.round(py), k % 3 ? c1 : c0); if (fase < 0.6) poner(m, Math.round(px - Math.cos(an)), Math.round(py - Math.sin(an)), c2); } nucleo(); break;
      case "espiral": for (let k = 0; k < 14; k++) { const an = k * 0.75 + fase * 2, d = (k / 14) * tam * (1 + fase * 0.4); poner(m, Math.round(x + Math.cos(an) * d), Math.round(y + Math.sin(an) * d), k < 4 ? c0 : k < 9 ? c1 : c2); } break;
      case "estela": for (let k = 0; k < Math.round(r * 2); k++) { poner(m, Math.round(x - dx * k), Math.round(y - dy * k), k < 2 ? c0 : k < r ? c1 : c2); if (k % 2) poner(m, Math.round(x - dx * k - dy), Math.round(y - dy * k + dx), c2); } nucleo(); break;
      default: for (let k = 0; k < 8; k++) raya(k * Math.PI / 4 + fase, (k % 2 ? r * 0.6 : r) * (0.6 + fase * 0.6), k % 2 ? c2 : c1); nucleo(); break;
    }
  };
  /** Fotogramas en los que una animación de plantilla lleva destello generado (el del golpe y el siguiente), con su fase. */
  export const faseDeDestello = (anim: Animacion, i: number): number => {
    const mov = anim.plantilla?.movimiento, n = anim.fotogramas.length; if (anim.efectos !== true || (mov !== "ataque" && mov !== "habilidad") || n < 2) return -1;
    const golpe = Math.min(n - 1, Math.round(MOMENTO_DEL_GOLPE * (n - 1))); return i === golpe ? 0 : i === golpe + 1 ? 0.6 : -1;
  };

  /** Fotograma compuesto y listo para mostrar o exportar. */
  export const componerFotograma = (pj: Personaje, anim: Animacion, i: number, opciones: OpcionesHorneado & { sinRetoque?: boolean } = {}): Mapa => {
    const f = anim.fotogramas[limitar(i, 0, anim.fotogramas.length - 1)];
    const variante = opciones.variante ?? varianteDe(pj), remapa = remapaDe(pj, variante);
    if (anim.origen === "esqueleto") {
      const m = hornearPose(pj, poseDeFotograma(anim, i), { ...opciones, variante });
      if (opciones.sinRetoque) return m;
      if (f.borrado) for (let k = 0; k < m.u.length; k++) if (f.borrado.u[k] >>> 24) m.u[k] = 0;
      if (f.retoque) pegar(m, f.retoque, 0, 0, 1, remapa);
      // Destello generado en el punto de efecto del arma (boca o punta), si la animación lo pide.
      const fase = faseDeDestello(anim, i);
      if (fase >= 0) { const arma = cad(anim.plantilla?.arma, pj.arma), pts = puntosDeFotograma(pj, anim, i), pt = pts.boca ?? pts.punta ?? pts.filo; if (pt) pintarDestello(m, anim.plantilla?.movimiento === "habilidad" && efectoDeArma(arma) === "tajo" ? "magia" : efectoDeArma(arma), pt.x, pt.y, pt.a, fase, Math.max(3, Math.round(pj.lienzo.h / 14)), cad(anim.formaDestello) || undefined); }
      return m;
    }
    const m = crearMapa(pj.lienzo.w, pj.lienzo.h);
    for (const capa of capasVisibles(pj, variante)) { const src = f.capas?.[capa.id]; if (src) pegar(m, src, 0, 0, num(capa.opacidad, 1), remapa); }
    // Retoque aparte de una animación libre (una hoja importada): lo borrado oculta lo de debajo y el retoque va encima, con los colores de la variante.
    if (!opciones.sinRetoque) { if (f.borrado) for (let k = 0; k < m.u.length; k++) if (f.borrado.u[k] >>> 24) m.u[k] = 0; if (f.retoque) pegar(m, f.retoque, 0, 0, 1, remapa); }
    return m;
  };
  /**
   * ¿Se retoca aparte esta animación libre? En los personajes importados (sin esqueleto), lo que se pinta va al retoque del fotograma, encima
   * de lo importado: así se conserva al volver a importar la hoja, al cambiar de opción o de paleta (se tiñe con la variante) y al cambiar de arma.
   */
  export const retocaAparte = (pj: Personaje | undefined, a: Animacion | undefined): boolean => !!pj && !!a && a.origen === "libre" && pj.retoqueAparte === true;
  /** Retrato o icono compuesto para una variante. */
  export const componerEstampa = (pj: Personaje, e: Estampa, variante?: Variante): Mapa => {
    const v = variante ?? varianteDe(pj), remapa = remapaDe(pj, v), m = crearMapa(e.w, e.h);
    for (const capa of capasVisibles(pj, v)) { const src = e.capas[capa.id]; if (src) pegar(m, src, 0, 0, num(capa.opacidad, 1), remapa); }
    return m;
  };
  /** Puntos de efecto de un fotograma (solo en animaciones de esqueleto). */
  export const puntosDeFotograma = (pj: Personaje, anim: Animacion, i: number): Record<string, { x: number; y: number; a: number }> =>
    anim.origen === "esqueleto" ? resolverPuntos(pj.esqueleto, poseDeFotograma(anim, i)) : {};

  /** Convierte una animación de esqueleto en fotogramas libres: lo horneado y el retoque pasan a ser píxeles normales. */
  export const convertirEnLibre = (pj: Personaje, anim: Animacion): void => {
    if (anim.origen !== "esqueleto") return;
    const capa = pj.capas[0].id;
    const compuestos = anim.fotogramas.map((_f, i) => componerFotograma(pj, anim, i, { variante: { ...varianteDe(pj), rampas: {} } }));
    anim.fotogramas.forEach((f, i) => { f.capas = { [capa]: compuestos[i] }; delete f.retoque; delete f.borrado; });
    anim.origen = "libre"; anim.claves = []; delete anim.plantilla;
  };

  /** Fija la pose completa de un fotograma como clave (la crea o la sustituye). */
  export const fijarClave = (anim: Animacion, i: number, pose: Pose, curva?: Curva): void => {
    const t = instanteDe(i, anim.fotogramas.length, anim.bucle), k = claveDeFotograma(anim, i);
    const limpia: Pose = {};
    for (const [id, p] of Object.entries(pose)) { const o: PoseHueso = {}; if (num(p.a)) o.a = Math.round(num(p.a) * 100) / 100; if (num(p.dx)) o.dx = Math.round(num(p.dx) * 100) / 100; if (num(p.dy)) o.dy = Math.round(num(p.dy) * 100) / 100; if (p.oculto) o.oculto = true; if (Object.keys(o).length) limpia[id] = o; }
    if (k >= 0) { anim.claves[k].pose = limpia; if (curva) anim.claves[k].curva = curva; }
    else { anim.claves.push({ t, pose: limpia, curva: curva ?? "suave" }); anim.claves.sort((a, b) => a.t - b.t); }
  };

  // ---- Papeles de las animaciones ----
  const ALIAS: Record<string, string[]> = {
    reposo: ["reposo", "idle", "stand", "wait", "espera"], andar: ["andar", "walk", "caminar"], correr: ["correr", "run", "dash"],
    ataque: ["ataque", "attack", "atk", "atacar"], habilidad: ["habilidad", "skill", "cast", "magic", "spell"], golpe: ["golpe", "hit", "hurt", "damage", "dano"],
    muerte: ["muerte", "death", "die", "dead"], victoria: ["victoria", "victory", "win"], guardia: ["guardia", "guard", "defend", "block"],
    andar_abajo: ["andar_abajo", "walk_down"], andar_arriba: ["andar_arriba", "walk_up"], andar_izquierda: ["andar_izquierda", "walk_left"], andar_derecha: ["andar_derecha", "walk_right"],
    reposo_abajo: ["reposo_abajo", "idle_down"], reposo_arriba: ["reposo_arriba", "idle_up"]
  };
  /** Busca la animación que cumple un papel (por plantilla, identificador o etiqueta). */
  export const animacionDeRol = (pj: Personaje, rol: string): Animacion | undefined => {
    const alias = ALIAS[rol] ?? [rol], direccional = /_(abajo|arriba|izquierda|derecha|down|up|left|right)$/;
    const exacta = pj.animaciones.find(a => a.plantilla?.movimiento === rol) ?? pj.animaciones.find(a => alias.includes(a.id.toLowerCase()) || alias.includes(a.etiqueta.toLowerCase()));
    if (exacta) return exacta;
    return pj.animaciones.find(a => alias.some(s => (a.id.toLowerCase().startsWith(s) || a.etiqueta.toLowerCase().startsWith(s)) && (rol.includes("_") || !direccional.test(a.id.toLowerCase()))));
  };
}
