// Operaciones sobre personajes que usa la interfaz: mover huesos, colores clave, retratos, lienzo y hojas añadidas.
namespace Retablo {
  /** Mueve un hueso en la pose de reposo. Con `soloArticulacion` no arrastra ni su arte ni a sus hijos. */
  export const moverHueso = (pj: Personaje, id: string, dx: number, dy: number, soloArticulacion: boolean): void => {
    const h = huesoDe(pj.esqueleto, id); if (!h || (!dx && !dy)) return;
    h.x += dx; h.y += dy;
    if (soloArticulacion) {
      for (const hijo of pj.esqueleto.huesos) if (hijo.padre === id) { hijo.x -= dx; hijo.y -= dy; }
      for (const q of pj.esqueleto.puntos) if (q.hueso === id) { q.x -= dx; q.y -= dy; }
      return;
    }
    for (const hid of [id, ...descendientes(pj.esqueleto, id)]) {
      const pieza = pj.piezas[hid]; if (!pieza) continue;
      for (const k of Object.keys(pieza.capas)) pieza.capas[k] = desplazar(pieza.capas[k], dx, dy);
    }
  };

  /** Aplica una función a todos los mapas de píxeles del personaje (cada uno se sustituye por lo que devuelva). */
  export const recorrerMapas = (pj: Personaje, f: (m: Mapa) => Mapa): void => {
    const grupo = (g: Record<string, Mapa> | undefined): void => { if (g) for (const k of Object.keys(g)) g[k] = f(g[k]); };
    for (const pz of Object.values(pj.piezas)) grupo(pz.capas);
    for (const a of pj.animaciones) for (const fo of a.fotogramas) { grupo(fo.capas); if (fo.retoque) fo.retoque = f(fo.retoque); }
    grupo(pj.retrato.capas); grupo(pj.icono.capas);
  };
  /** Cambia un color clave. En la variante base repinta todo el personaje; en las demás solo guarda la sustitución. */
  export const cambiarColorRampa = (pj: Personaje, rampa: Rampa, i: number, hex: string): void => {
    const variante = varianteDe(pj), nuevo = hexAColor(hex, 0); if (!nuevo) return;
    const limpio = colorAHex(nuevo);
    if (variante.id !== pj.variantes[0].id) { const cs = (variante.rampas[rampa.id] ?? rampa.colores).slice(); while (cs.length < rampa.colores.length) cs.push(rampa.colores[cs.length]); cs[i] = limpio; variante.rampas[rampa.id] = cs; return; }
    const viejo = hexAColor(rampa.colores[i], 0);
    if (viejo && (viejo & 0xffffff) !== (nuevo & 0xffffff)) {
      recorrerMapas(pj, m => { const c = clonarMapa(m); return sustituirColor(c, viejo, nuevo) ? c : m; });
      pj.paleta.colores = pj.paleta.colores.map(c => (hexAColor(c, 0) & 0xffffff) === (viejo & 0xffffff) ? limpio : c);
      if ((hexAColor(pj.contorno) & 0xffffff) === (viejo & 0xffffff)) pj.contorno = limpio;
    }
    rampa.colores[i] = limpio;
  };

  /** Rellena un retrato o icono con la cabeza del personaje, ampliada sin suavizar. */
  export const generarEstampa = (pj: Personaje, e: Estampa): void => {
    const a = animacionDeRol(pj, "reposo") ?? pj.animaciones[0];
    const variante: Variante = { ...varianteDe(pj), rampas: {} };
    const capasDe = (capa: string): Mapa => {
      // Cada capa del personaje va a su capa del retrato, para que las variantes sigan funcionando.
      const solo: Variante = { ...variante, capasOcultas: pj.capas.filter(k => k.id !== capa).map(k => k.id) };
      return a ? componerFotograma(pj, a, 0, { variante: solo, sinContorno: true }) : hornearPose(pj, {}, { variante: solo, sinContorno: true });
    };
    const entero = a ? componerFotograma(pj, a, 0, { variante }) : hornearPose(pj, {}, { variante });
    const caja = calcularCaja(entero); if (!caja) return;
    // Zona de la cabeza: el tercio superior en un cuadrado centrado en ella.
    const cabeza = resolverPuntos(pj.esqueleto, a && a.origen === "esqueleto" ? poseDeFotograma(a, 0) : {})["cabeza"], hc = resolverPose(pj.esqueleto, {})["cabeza"];
    let alturaCabeza = Math.max(8, caja.h * 0.55), cx = caja.x + caja.w / 2, arriba = caja.y - 1;
    if (cabeza && hc) { alturaCabeza = Math.max(8, (hc.y - cabeza.y) * 1.2); cx = hc.x + 1; arriba = Math.round(cabeza.y); }
    const lienzoMin = Math.min(e.w, e.h), escala = Math.max(1, Math.round(lienzoMin / alturaCabeza)), lado = Math.floor(lienzoMin / escala);
    // Si la cabeza no cabe entera (iconos), el recorte se centra en la cara.
    if (lado < alturaCabeza) { arriba += Math.round((alturaCabeza - lado) * 0.62); cx += Math.round(lado * 0.12); }
    const x0 = Math.round(cx - lado / 2), ox = Math.floor((e.w - lado * escala) / 2), oy = e.h - lado * escala;
    e.capas = {};
    const colocar = (m: Mapa): Mapa => { const r = crearMapa(e.w, e.h), t = recortar(m, x0, arriba, lado, lado); pegarCopia(r, escalar(t, lado * escala, lado * escala), ox, oy); return r; };
    if (a && a.origen !== "esqueleto" && pj.capas.length === 1) { e.capas[pj.capas[0].id] = colocar(entero); return; }
    for (const capa of pj.capas) { const m = colocar(capasDe(capa.id)); if (!estaVacio(m)) e.capas[capa.id] = m; }
    // El contorno automático no pertenece a ninguna capa: va a la primera, por debajo.
    if (pj.contornoAuto) {
      const todo = colocar(entero), base = pj.capas[0].id, fondo = crearMapa(e.w, e.h);
      const junto = crearMapa(e.w, e.h); for (const m of Object.values(e.capas)) pegar(junto, m);
      for (let i = 0; i < todo.u.length; i++) if ((todo.u[i] >>> 24) && !(junto.u[i] >>> 24)) fondo.u[i] = todo.u[i];
      if (e.capas[base]) pegar(fondo, e.capas[base]);
      if (!estaVacio(fondo)) e.capas[base] = fondo;
    }
  };

  /** Añade a un personaje las animaciones de una hoja, alineando las anclas. */
  export const anadirHoja = (pj: Personaje, imagen: Mapa, hoja: HojaImportada, capa: string): void => {
    const tmp = importarPersonaje(imagen, hoja, "tmp", "tmp"), dx = pj.ancla.x - tmp.ancla.x, dy = pj.ancla.y - tmp.ancla.y;
    for (const a of tmp.animaciones) {
      a.id = idLibre(a.id, pj.animaciones.map(x => x.id)); a.etiqueta = idLibre(a.etiqueta, pj.animaciones.map(x => x.etiqueta));
      for (const f of a.fotogramas) { const m = f.capas?.["base"]; f.capas = m ? { [capa]: redimensionarLienzo(m, pj.lienzo.w, pj.lienzo.h, dx, dy) } : {}; }
      pj.animaciones.push(a);
    }
  };

  /**
   * Vuelve a importar una hoja sobre un personaje (por ejemplo, tras retocarla fuera): las animaciones libres con el mismo nombre o etiqueta cambian
   * sus fotogramas en la capa `capa` y conservan el retoque de cada fotograma; las que no existían se añaden. Alinea las anclas como «Añadir».
   */
  export const reemplazarHoja = (pj: Personaje, imagen: Mapa, hoja: HojaImportada, capa: string): { sustituidas: number; nuevas: number } => {
    const tmp = importarPersonaje(imagen, hoja, "tmp", "tmp"), dx = pj.ancla.x - tmp.ancla.x, dy = pj.ancla.y - tmp.ancla.y; let sustituidas = 0, nuevas = 0;
    const mismo = (x: Animacion, y: Animacion): boolean => [x.id, x.etiqueta, x.nombre].some(u => [y.id, y.etiqueta, y.nombre].some(v => u.toLowerCase() === v.toLowerCase()));
    for (const a of tmp.animaciones) {
      const fotos = a.fotogramas.map(f => { const m = f.capas?.["base"]; return { ms: f.ms, m: m ? redimensionarLienzo(m, pj.lienzo.w, pj.lienzo.h, dx, dy) : undefined }; });
      const vieja = pj.animaciones.find(x => x.origen === "libre" && mismo(x, a));
      if (!vieja) {
        a.id = idLibre(a.id, pj.animaciones.map(x => x.id)); a.etiqueta = idLibre(a.etiqueta, pj.animaciones.map(x => x.etiqueta));
        a.fotogramas = fotos.map(f => ({ ms: f.ms, capas: f.m ? { [capa]: f.m } : {} })); pj.animaciones.push(a); nuevas++; continue;
      }
      fotos.forEach((f, i) => { const fo = vieja.fotogramas[i] ?? (vieja.fotogramas[i] = { ms: f.ms }); fo.ms = f.ms; fo.capas = { ...(fo.capas ?? {}) }; if (f.m) fo.capas[capa] = f.m; else delete fo.capas[capa]; });
      // Los fotogramas que sobran se quitan, salvo los que tienen retoque.
      while (vieja.fotogramas.length > fotos.length) { const u = vieja.fotogramas[vieja.fotogramas.length - 1]; if ((u.retoque && !estaVacio(u.retoque)) || (u.borrado && !estaVacio(u.borrado))) break; vieja.fotogramas.pop(); }
      vieja.bucle = a.bucle; sustituidas++;
    }
    return { sustituidas, nuevas };
  };
  /** Funde el retoque de una animación libre en una capa (y lo borrado con la goma, en todas): pasa a ser píxeles normales. Devuelve cuántos fotogramas cambian. */
  export const fijarRetoque = (pj: Personaje, a: Animacion, capa: string): number => {
    let n = 0;
    for (const f of a.fotogramas) {
      const b = f.borrado, r = f.retoque, capas = (f.capas ??= {});
      if (b && !estaVacio(b)) { for (const k of Object.keys(capas)) { const c = clonarMapa(capas[k]); for (let i = 0; i < c.u.length; i++) if (b.u[i] >>> 24) c.u[i] = 0; capas[k] = c; } n++; }
      if (r && !estaVacio(r)) { const c = capas[capa] ? clonarMapa(capas[capa]) : crearMapa(pj.lienzo.w, pj.lienzo.h); pegar(c, r); capas[capa] = c; if (!(b && !estaVacio(b))) n++; }
      delete f.retoque; delete f.borrado;
    }
    return n;
  };
  /** Cambia el tamaño del lienzo del personaje, desplazando todo su contenido. */
  export const redimensionarPersonaje = (pj: Personaje, w: number, h: number, dx: number, dy: number): void => {
    const f = (m: Mapa): Mapa => redimensionarLienzo(m, w, h, dx, dy);
    for (const pz of Object.values(pj.piezas)) for (const k of Object.keys(pz.capas)) pz.capas[k] = f(pz.capas[k]);
    for (const a of pj.animaciones) for (const fo of a.fotogramas) { if (fo.capas) for (const k of Object.keys(fo.capas)) fo.capas[k] = f(fo.capas[k]); if (fo.retoque) fo.retoque = f(fo.retoque); if (fo.borrado) fo.borrado = f(fo.borrado); }
    for (const hueso of pj.esqueleto.huesos) if (!hueso.padre) { hueso.x += dx; hueso.y += dy; }
    pj.lienzo = { ...pj.lienzo, w, h }; pj.ancla = { ...pj.ancla, x: pj.ancla.x + dx, y: pj.ancla.y + dy };
  };
  /** Da a un personaje sin esqueleto los huesos estándar (sin arte), a la medida de su primer fotograma. */
  export const anadirEsqueleto = (pj: Personaje): void => {
    const a = animacionDeRol(pj, "reposo") ?? pj.animaciones[0], caja = a ? calcularCaja(componerFotograma(pj, a, 0)) : null;
    const alto = limitar(caja ? pj.ancla.y - caja.y : pj.lienzo.h - 6, 12, pj.lienzo.h);
    const molde = crearManiqui({ id: "molde", nombre: "molde", w: pj.lienzo.w, h: pj.lienzo.h, alto, proporcion: "chibi", peinado: "calvo", mangas: "sin", pantalon: "corto", arma: "punos" });
    const dx = pj.ancla.x - molde.ancla.x, dy = pj.ancla.y - molde.ancla.y;
    for (const h of molde.esqueleto.huesos) if (!h.padre) { h.x += dx; h.y += dy; }
    pj.esqueleto = molde.esqueleto; pj.piezas = {};
  };

  /**
   * Pone los fotogramas de una hoja como una capa de las animaciones libres que ya existen,
   * en orden: el primer fotograma de la hoja va al primero del personaje, y así sucesivamente.
   * Devuelve cuántos fotogramas se han colocado.
   */
  export const anadirHojaComoCapa = (pj: Personaje, imagen: Mapa, hoja: HojaImportada, capa: string): number => {
    const destinos: Fotograma[] = [];
    for (const a of pj.animaciones) if (a.origen === "libre") destinos.push(...a.fotogramas);
    const n = Math.min(destinos.length, hoja.celdas.length);
    for (let i = 0; i < n; i++) (destinos[i].capas ??= {})[capa] = redimensionarLienzo(extraerCelda(imagen, hoja.celdas[i]), pj.lienzo.w, pj.lienzo.h);
    return n;
  };
  /** Parte una animación libre en dos: los fotogramas desde `i` pasan a una animación nueva, que se devuelve. */
  export const dividirAnimacion = (pj: Personaje, anim: Animacion, i: number): Animacion | null => {
    if (anim.origen !== "libre" || i <= 0 || i >= anim.fotogramas.length) return null;
    const id = idLibre(anim.id, pj.animaciones.map(a => a.id));
    const nueva: Animacion = { ...clonar(anim), id, nombre: id, etiqueta: idLibre(anim.etiqueta, pj.animaciones.map(a => a.etiqueta)), fotogramas: anim.fotogramas.splice(i) };
    pj.animaciones.splice(pj.animaciones.indexOf(anim) + 1, 0, nueva);
    return nueva;
  };

  // ---- Lienzo a la medida del contenido ----
  /** Caja que ocupa lo que dibuja el personaje en todas sus animaciones, aunque se salga del lienzo actual. Puede tener coordenadas negativas. */
  export const cajaDeContenido = (pj: Personaje, margen = 64): Caja | null => {
    const c = clonar(pj) as Personaje; redimensionarPersonaje(c, pj.lienzo.w + margen * 2, pj.lienzo.h + margen * 2, margen, margen);
    let caja: Caja | null = null; for (const a of c.animaciones) for (let i = 0; i < a.fotogramas.length; i++) caja = unirCajas(caja, calcularCaja(componerFotograma(c, a, i)));
    return caja ? { x: caja.x - margen, y: caja.y - margen, w: caja.w, h: caja.h } : null;
  };
  /**
   * Cambia el lienzo para que quepa todo lo que dibujan las animaciones (un arma larga levantada, por ejemplo), con un borde libre.
   * El ancla sigue en su sitio respecto al dibujo. Devuelve el tamaño nuevo, o null si no hay nada dibujado.
   */
  export const ajustarLienzoAlContenido = (pj: Personaje, borde = 2): { w: number; h: number; dx: number; dy: number } | null => {
    const caja = cajaDeContenido(pj); if (!caja) return null;
    // El ancla tiene que quedar dentro del lienzo.
    const x0 = Math.min(caja.x, pj.ancla.x), y0 = Math.min(caja.y, pj.ancla.y), x1 = Math.max(caja.x + caja.w, pj.ancla.x), y1 = Math.max(caja.y + caja.h, pj.ancla.y);
    const r = { w: limitar(x1 - x0 + borde * 2, 8, 512), h: limitar(y1 - y0 + borde * 2, 8, 512), dx: borde - x0, dy: borde - y0 };
    if (r.w !== pj.lienzo.w || r.h !== pj.lienzo.h || r.dx || r.dy) redimensionarPersonaje(pj, r.w, r.h, r.dx, r.dy);
    return r;
  };

  // ---- Esqueleto a la medida de una hoja importada ----
  /**
   * Mide la silueta del primer fotograma de reposo y coloca los huesos estándar sobre ella.
   * De pie mide cuello, cadera y piernas. Tumbada (el cuerpo se aleja del ancla hacia un lado) sigue ese eje, con los pies en el extremo más cercano al ancla.
   * Cada píxel va a la pieza del hueso que tiene más cerca. En reposo, las piezas recomponen el fotograma tal cual.
   */
  export const ajustarEsqueletoAHoja = (pj: Personaje): { proporcion: Proporcion; cuello: number; cadera: number; piezas: number } | null => {
    const a = animacionDeRol(pj, "reposo") ?? pj.animaciones[0], foto = a ? componerFotograma(pj, a, 0) : null, caja = foto ? calcularCaja(foto) : null; if (!foto || !caja || Math.max(caja.w, caja.h) < 12) return null;
    const lleno = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < foto.w && y < foto.h && (foto.u[y * foto.w + x] >>> 24) > 127;
    const tramos = (y: number): [number, number][] => { const r: [number, number][] = []; let ini = -1; for (let x = caja.x; x <= caja.x + caja.w; x++) { const l = x < caja.x + caja.w && lleno(x, y); if (l && ini < 0) ini = x; if (!l && ini >= 0) { r.push([ini, x - 1]); ini = -1; } } return r; };
    const pies = caja.y + caja.h, alto = caja.h;
    let nPix = 0, sx = 0, sy = 0;
    for (let y = caja.y; y < pies; y++) for (let x = caja.x; x < caja.x + caja.w; x++) if (lleno(x, y)) { sx += x + 0.5; sy += y + 0.5; nPix++; }
    if (nPix < 12) return null;
    const cx = sx / nPix, cy = sy / nPix;
    let xx = 0, yy = 0, xy = 0;
    for (let y = caja.y; y < pies; y++) for (let x = caja.x; x < caja.x + caja.w; x++) if (lleno(x, y)) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    // Tumbada: la silueta se extiende a lo ancho (una muerte en el suelo). De pie, aunque el arma salga hacia un lado, el cuerpo sigue siendo más alto que ancho.
    const tumbado = xx > yy * 2 && caja.w > caja.h;
    let cuello = caja.y + Math.round(alto * 0.4), cadera = caja.y + Math.round(alto * 0.6), proporcion: Proporcion = "media", medida = alto;
    let porEje = false, pMin = 0, pCuello = 0, ax = 1, ay = 0, puntaCabeza = { x: pj.ancla.x, y: caja.y };
    const proy = (x: number, y: number): number => (x - cx) * ax + (y - cy) * ay;
    const enEje = (t: number, lateral = 0): { x: number; y: number } => { const p = pMin + medida * t; return { x: cx + ax * p - ay * lateral, y: cy + ay * p + ax * lateral }; };
    if (tumbado) {
      const ang = 0.5 * Math.atan2(2 * xy, xx - yy);
      ax = Math.cos(ang); ay = Math.sin(ang);
      let lo = Infinity, hi = -Infinity;
      for (let y = caja.y; y < pies; y++) for (let x = caja.x; x < caja.x + caja.w; x++) if (lleno(x, y)) { const p = proy(x + 0.5, y + 0.5); if (p < lo) lo = p; if (p > hi) hi = p; }
      const extremo = (haciaHi: boolean): { x: number; y: number; ancho: number } => {
        const lim = haciaHi ? hi - (hi - lo) * 0.12 : lo + (hi - lo) * 0.12;
        let qx = 0, qy = 0, n = 0, s0 = Infinity, s1 = -Infinity;
        for (let y = caja.y; y < pies; y++) for (let x = caja.x; x < caja.x + caja.w; x++) if (lleno(x, y)) { const p = proy(x + 0.5, y + 0.5); if (haciaHi ? p < lim : p > lim) continue; const s = (x + 0.5 - cx) * -ay + (y + 0.5 - cy) * ax; qx += x + 0.5; qy += y + 0.5; n++; if (s < s0) s0 = s; if (s > s1) s1 = s; }
        return { x: qx / Math.max(1, n), y: qy / Math.max(1, n), ancho: n ? s1 - s0 : 0 };
      };
      const e0 = extremo(false), e1 = extremo(true), d0 = Math.hypot(e0.x - pj.ancla.x, e0.y - pj.ancla.y), d1 = Math.hypot(e1.x - pj.ancla.x, e1.y - pj.ancla.y);
      const piesAlMax = Math.abs(d0 - d1) < (hi - lo) * 0.12 ? e1.ancho < e0.ancho : d1 < d0;
      if (piesAlMax) { ax = -ax; ay = -ay; const t = lo; lo = -hi; hi = -t; }
      pMin = lo; medida = Math.max(1, hi - lo);
      const anchoEn = (p: number): number => { const banda = Math.max(1.5, medida * 0.02); let s0 = Infinity, s1 = -Infinity, n = 0; for (let y = caja.y; y < pies; y++) for (let x = caja.x; x < caja.x + caja.w; x++) if (lleno(x, y)) { const q = proy(x + 0.5, y + 0.5); if (Math.abs(q - p) > banda) continue; const s = (x + 0.5 - cx) * -ay + (y + 0.5 - cy) * ax; n++; if (s < s0) s0 = s; if (s > s1) s1 = s; } return n ? s1 - s0 : 0; };
      const tope = hi - medida * 0.45; let pico = 0, pPico = hi;
      for (let p = hi; p >= tope; p--) { const w = anchoEn(p); if (w > pico) { pico = w; pPico = p; } else if (pPico - p >= 2) break; }
      pCuello = hi - medida * 0.22;
      for (let p = pPico - 1, minimo = Infinity, pMinCuello = -1; p >= tope; p--) { const w = anchoEn(p); if (w < minimo) { minimo = w; pMinCuello = p; } else if (pMinCuello >= 0 && w - anchoEn(p + 1) >= Math.max(3, pico * 0.25)) { pCuello = pMinCuello; break; } }
      const fraccion = (hi - pCuello) / medida; proporcion = fraccion > 0.31 ? "chibi" : fraccion > 0.19 ? "media" : "alta";
      const tCadera = proporcion === "chibi" ? 0.3 : proporcion === "media" ? 0.39 : 0.46, tCuello = (pCuello - pMin) / medida, sep = Math.max(2, pico * 0.15);
      porEje = true; puntaCabeza = enEje(0.98); cuello = Math.round(enEje(tCuello).y); cadera = Math.round(enEje(tCadera).y);
      const moldeT = crearManiqui({ id: "molde", nombre: "molde", w: pj.lienzo.w, h: pj.lienzo.h, alto: limitar(medida, 12, pj.lienzo.h), proporcion, peinado: "calvo", mangas: "sin", pantalon: "corto", arma: "punos" });
      pj.esqueleto = moldeT.esqueleto;
      const esqT = pj.esqueleto, huesoT = (id: string): Hueso | undefined => esqT.huesos.find(h => h.id === id), mundoT = (): Record<string, Mundo> => resolverPose(esqT, {});
      const raizT = esqT.huesos.find(h => !h.padre); if (!raizT) return null;
      raizT.x += pj.ancla.x - moldeT.ancla.x; raizT.y += pj.ancla.y - moldeT.ancla.y;
      const llevarT = (id: string, x: number, y: number, arrastrar: boolean): void => { const h = huesoT(id), w = mundoT()[id]; if (!h || !w) return; const dx = x - w.x, dy = y - w.y; h.x += dx; h.y += dy; if (!arrastrar) for (const hijo of esqT.huesos) if (hijo.padre === id) { hijo.x -= dx; hijo.y -= dy; } };
      const P = (t: number, lat = 0): { x: number; y: number } => enEje(t, lat), cad = P(tCadera), cu = P(tCuello);
      llevarT("cadera", cad.x, cad.y, false);
      llevarT("torso", P(tCadera + (tCuello - tCadera) * 0.15).x, P(tCadera + (tCuello - tCadera) * 0.15).y, false);
      llevarT("cabeza", cu.x, cu.y, true);
      llevarT("muslo_t", P(tCadera * 0.72, sep).x, P(tCadera * 0.72, sep).y, true); llevarT("muslo_d", P(tCadera * 0.72, -sep).x, P(tCadera * 0.72, -sep).y, true);
      llevarT("pierna_t", P(tCadera * 0.4, sep).x, P(tCadera * 0.4, sep).y, true); llevarT("pierna_d", P(tCadera * 0.4, -sep).x, P(tCadera * 0.4, -sep).y, true);
      llevarT("pie_t", P(0.04, sep).x, P(0.04, sep).y, true); llevarT("pie_d", P(0.04, -sep).x, P(0.04, -sep).y, true);
      const tHombro = tCadera + (tCuello - tCadera) * 0.75;
      llevarT("brazo_t", P(tHombro, sep * 1.4).x, P(tHombro, sep * 1.4).y, true); llevarT("brazo_d", P(tHombro, -sep * 1.4).x, P(tHombro, -sep * 1.4).y, true);
      llevarT("antebrazo_t", P(tHombro - 0.08, sep * 1.6).x, P(tHombro - 0.08, sep * 1.6).y, true); llevarT("antebrazo_d", P(tHombro - 0.08, -sep * 1.6).x, P(tHombro - 0.08, -sep * 1.6).y, true);
      llevarT("mano_t", P(tHombro - 0.16, sep * 1.8).x, P(tHombro - 0.16, sep * 1.8).y, true); llevarT("mano_d", P(tHombro - 0.16, -sep * 1.8).x, P(tHombro - 0.16, -sep * 1.8).y, true);
      const acercar = (id: string): void => { const w = mundoT()[id]; if (!w) return; const r = Math.max(6, medida * 0.16); let qx = 0, qy = 0, n = 0; for (let y = Math.max(caja.y, Math.floor(w.y - r)); y <= Math.min(pies - 1, Math.ceil(w.y + r)); y++) for (let x = Math.max(caja.x, Math.floor(w.x - r)); x < Math.min(caja.x + caja.w, Math.ceil(w.x + r)); x++) if (lleno(x, y)) { qx += x + 0.5; qy += y + 0.5; n++; } if (n >= 4) llevarT(id, qx / n, qy / n, true); };
      acercar("mano_d"); acercar("mano_t");
    }
    if (!tumbado) {
    // Cuello: se mide el tramo de la silueta que pasa por el centro del cuerpo (así no cuentan los puños ni el arma).
    // La cabeza crece hasta su máximo; el cuello es el estrechamiento que hay justo antes del salto de los hombros.
    // Sin ese salto (chibi: el cuerpo es más estrecho que la cabeza) manda la proporción habitual.
    const medio = Math.round(pj.ancla.x), central = (y: number): number => { const ts = tramos(y); if (!ts.length) return 0; let mejor = ts[0], d = Infinity; for (const t of ts) { const dd = medio < t[0] ? t[0] - medio : medio > t[1] ? medio - t[1] : 0; if (dd < d) { d = dd; mejor = t; } } return mejor[1] - mejor[0] + 1; };
    cuello = caja.y + Math.round(alto * 0.4); let pico = 0, yPico = caja.y; const tope = caja.y + Math.round(alto * 0.45);
    for (let y = caja.y; y <= tope; y++) { const wy = central(y); if (wy > pico) { pico = wy; yPico = y; } else if (y - yPico >= 2) break; }
    for (let y = yPico + 1, minimo = Infinity, yMin = -1; y <= tope; y++) { const wy = central(y); if (wy < minimo) { minimo = wy; yMin = y; } else if (yMin >= 0 && wy - central(y - 1) >= Math.max(3, pico * 0.25)) { cuello = yMin + 1; break; } }
    const fraccion = (cuello - caja.y) / alto; proporcion = fraccion > 0.31 ? "chibi" : fraccion > 0.19 ? "media" : "alta";
    // Si las piernas se tocan hasta muy abajo, manda la proporción habitual.
    const habitual = caja.y + Math.round(alto * (proporcion === "chibi" ? 0.7 : proporcion === "media" ? 0.61 : 0.54)); cadera = habitual;
    for (let y = cuello + Math.round((pies - cuello) * 0.3); y < pies - 2; y++) { const t = tramos(y).filter(x => x[1] - x[0] >= 1); if (t.length >= 2 && tramos(y + 1).filter(x => x[1] - x[0] >= 1).length >= 2) { if (Math.abs(y - 1 - habitual) <= alto * 0.08) cadera = y - 1; break; } }
    const molde = crearManiqui({ id: "molde", nombre: "molde", w: pj.lienzo.w, h: pj.lienzo.h, alto: limitar(pj.ancla.y - caja.y, 12, pj.lienzo.h), proporcion, peinado: "calvo", mangas: "sin", pantalon: "corto", arma: "punos" });
    const esq = molde.esqueleto, hueso = (id: string): Hueso | undefined => esq.huesos.find(h => h.id === id), mundo = (): Record<string, Mundo> => resolverPose(esq, {});
    const raiz = esq.huesos.find(h => !h.padre); if (!raiz) return null;
    raiz.x += pj.ancla.x - molde.ancla.x; raiz.y += pj.ancla.y - molde.ancla.y;
    // Lleva un hueso a un punto del lienzo; sus hijos conservan su sitio en el lienzo salvo que se pida arrastrarlos.
    const llevar = (id: string, x: number, y: number, arrastrar: boolean): void => { const h = hueso(id), w = mundo()[id]; if (!h || !w) return; const dx = x - w.x, dy = y - w.y; h.x += dx; h.y += dy; if (!arrastrar) for (const hijo of esq.huesos) if (hijo.padre === id) { hijo.x -= dx; hijo.y -= dy; } };
    const centro = (y: number): number => { const t = tramos(y); return t.length ? (t[0][0] + t[t.length - 1][1] + 1) / 2 : pj.ancla.x; };
    const cab = mundo().cabeza, tor = mundo().torso;
    if (hueso("cadera")) llevar("cadera", centro(cadera), cadera, false);
    if (tor) llevar("torso", centro(cadera), cadera - Math.max(1, Math.round((cadera - cuello) * 0.15)), false);
    if (cab) llevar("cabeza", centro(cuello), cuello, true);
    // Piernas: cada muslo, en el centro de su pierna.
    const abajo = tramos(Math.min(pies - 2, cadera + Math.max(2, Math.round((pies - cadera) * 0.4)))).filter(x => x[1] - x[0] >= 1);
    if (abajo.length >= 2) { const izq = (abajo[0][0] + abajo[0][1] + 1) / 2, der = (abajo[abajo.length - 1][0] + abajo[abajo.length - 1][1] + 1) / 2, m = mundo(), tEsIzq = (m.muslo_t?.x ?? 0) <= (m.muslo_d?.x ?? 0); llevar("muslo_t", tEsIzq ? izq : der, cadera + 1, true); llevar("muslo_d", tEsIzq ? der : izq, cadera + 1, true); }
    // Manos: al centro de lo que hay dibujado cerca de donde el molde las dejó (un puño, un arma pegada). El arma viaja con la mano.
    const acercarMano = (id: string): void => {
      const w = mundo()[id]; if (!w) return;
      const r = Math.max(6, alto * 0.16); let mx = 0, my = 0, n = 0;
      for (let y = Math.max(caja.y, Math.floor(w.y - r)); y <= Math.min(pies - 1, Math.ceil(w.y + r)); y++) for (let x = Math.max(caja.x, Math.floor(w.x - r)); x < Math.min(caja.x + caja.w, Math.ceil(w.x + r)); x++) if (lleno(x, y)) { mx += x + 0.5; my += y + 0.5; n++; }
      if (n >= 4) llevar(id, mx / n, my / n, true);
    };
    acercarMano("mano_d"); acercarMano("mano_t");
    pj.esqueleto = esq;
    }
    const esq = pj.esqueleto; if (!esq) return null;
    const mundo = (): Record<string, Mundo> => resolverPose(esq, {});
    const llevar = (id: string, x: number, y: number, arrastrar: boolean): void => { const h = esq.huesos.find(b => b.id === id), w = mundo()[id]; if (!h || !w) return; const dx = x - w.x, dy = y - w.y; h.x += dx; h.y += dy; if (!arrastrar) for (const hijo of esq.huesos) if (hijo.padre === id) { hijo.x -= dx; hijo.y -= dy; } };
    pj.esqueleto = esq; pj.piezas = {};
    // Piezas: cada píxel, al hueso cuyo tramo tiene más cerca. Lo que queda lejos de todos (la hoja de un arma) va al hueso del arma.
    const m = mundo(), sinPieza = ["arma", "pelo_atras"], partes = esq.huesos.filter(h => !sinPieza.includes(h.id) && m[h.id]).map(h => { const hijo = h.id === "cabeza" ? undefined : esq.huesos.find(x => x.padre === h.id && !sinPieza.includes(x.id) && m[x.id]), o = m[h.id], f = hijo ? m[hijo.id] : h.id === "cabeza" ? (porEje ? puntaCabeza : { x: o.x, y: caja.y }) : o; return { id: h.id, x0: o.x, y0: o.y, x1: f.x, y1: f.y }; });
    const capa = pj.capas[0]?.id ?? "base", mapas = new Map<string, Mapa>(), radio2 = Math.max(4, medida * 0.08) ** 2;
    const esCabeza = (x: number, y: number): boolean => porEje ? proy(x + 0.5, y + 0.5) >= pCuello : y < cuello;
    let armaN = 0, cerca = Infinity, agarreX = m.mano_d?.x ?? m.mano_t?.x ?? 0, agarreY = m.mano_d?.y ?? m.mano_t?.y ?? 0;
    for (let y = caja.y; y < pies; y++) for (let x = caja.x; x < caja.x + caja.w; x++) {
      const c = foto.u[y * foto.w + x]; if (!(c >>> 24)) continue;
      let mejor = partes[0], dist = Infinity;
      // Del cuello hacia la cabeza todo es cabeza: así el pelo no se reparte entre los hombros.
      if (esCabeza(x, y)) mejor = partes.find(t => t.id === "cabeza") ?? mejor;
      else for (const t of partes) { if (t.id === "cabeza") continue; const dx = t.x1 - t.x0, dy = t.y1 - t.y0, l = dx * dx + dy * dy, u = l ? limitar(((x + 0.5 - t.x0) * dx + (y + 0.5 - t.y0) * dy) / l, 0, 1) : 0, px = t.x0 + dx * u - x - 0.5, py = t.y0 + dy * u - y - 0.5, d = px * px + py * py; if (d < dist) { dist = d; mejor = t; } }
      const id = !esCabeza(x, y) && dist > radio2 ? "arma" : mejor.id;
      if (id === "arma") { armaN++; const da = (x + 0.5 - (m.mano_d?.x ?? agarreX)) ** 2 + (y + 0.5 - (m.mano_d?.y ?? agarreY)) ** 2; if (da < cerca) { cerca = da; agarreX = x + 0.5; agarreY = y + 0.5; } }
      let pieza = mapas.get(id); if (!pieza) { pieza = crearMapa(foto.w, foto.h); mapas.set(id, pieza); }
      pieza.u[y * foto.w + x] = c;
    }
    // El giro del arma sale del píxel del arma más cercano a la mano: ahí está el puño, no a mitad de la hoja.
    if (armaN > 0) llevar("arma", agarreX, agarreY, false);
    for (const [id, mapa] of mapas) pj.piezas[id] = { capas: { [capa]: mapa } };
    return { proporcion, cuello, cadera, piezas: mapas.size };
  };

  // ---- Selección por máscara: varita, lazo y transformación libre ----
  /** Selección con forma: una máscara del tamaño del lienzo (1 = dentro) y la caja que la contiene. */
  export interface Mascara { w: number; h: number; m: Uint8Array; caja: Caja }
  const cajaDeMascara = (w: number, h: number, m: Uint8Array): Caja | null => {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  export const crearMascara = (w: number, h: number, m: Uint8Array): Mascara | null => { const caja = cajaDeMascara(w, h, m); return caja ? { w, h, m, caja } : null; };
  /** Distancia entre dos colores (0 a 255), contando el alfa. Dos transparentes son iguales. */
  const distanciaColor = (a: number, b: number): number => {
    if (!(a >>> 24) && !(b >>> 24)) return 0;
    return Math.max(Math.abs(canalR(a) - canalR(b)), Math.abs(canalG(a) - canalG(b)), Math.abs(canalB(a) - canalB(b)), Math.abs(canalA(a) - canalA(b)));
  };
  /**
   * Varita mágica: los píxeles del mismo color que (x, y), con una tolerancia de 0 a 255.
   * Con `contigua` solo los que tocan la zona (4 vecinos); si no, todos los del lienzo.
   */
  export const mascaraVarita = (img: Mapa, x: number, y: number, tolerancia = 0, contigua = true): Mascara | null => {
    if (!dentro(img, x, y)) return null;
    const w = img.w, h = img.h, origen = img.u[y * w + x], m = new Uint8Array(w * h), tol = limitar(tolerancia, 0, 255);
    if (!contigua) { for (let i = 0; i < m.length; i++) if (distanciaColor(img.u[i], origen) <= tol) m[i] = 1; return crearMascara(w, h, m); }
    const pila = [x, y];
    while (pila.length) {
      const py = pila.pop() as number, px = pila.pop() as number;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const i = py * w + px; if (m[i] || distanciaColor(img.u[i], origen) > tol) continue;
      m[i] = 1; pila.push(px + 1, py, px - 1, py, px, py + 1, px, py - 1);
    }
    return crearMascara(w, h, m);
  };
  /** Lazo: el polígono que une los puntos (en píxeles), con su borde incluido. */
  export const mascaraLazo = (w: number, h: number, puntos: [number, number][]): Mascara | null => {
    if (!puntos.length) return null;
    const m = new Uint8Array(w * h), n = puntos.length;
    // Relleno par-impar por los centros de los píxeles.
    for (let y = 0; y < h; y++) {
      const cy = y + 0.5, cortes: number[] = [];
      for (let i = 0; i < n; i++) { const [x0, y0] = puntos[i], [x1, y1] = puntos[(i + 1) % n]; if ((y0 <= cy && y1 > cy) || (y1 <= cy && y0 > cy)) cortes.push(x0 + (cy - y0) / (y1 - y0) * (x1 - x0)); }
      cortes.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cortes.length; k += 2) for (let x = Math.max(0, Math.ceil(cortes[k] - 0.5)); x < Math.min(w, Math.ceil(cortes[k + 1] - 0.5)); x++) m[y * w + x] = 1;
    }
    for (let i = 0; i < n; i++) { const [x0, y0] = puntos[i], [x1, y1] = puntos[(i + 1) % n]; recorrerLinea(Math.floor(x0), Math.floor(y0), Math.floor(x1), Math.floor(y1), (x, y) => { if (x >= 0 && y >= 0 && x < w && y < h) m[y * w + x] = 1; }); }
    return crearMascara(w, h, m);
  };
  /** Une, resta o cruza dos máscaras del mismo tamaño. */
  export const combinarMascaras = (a: Mascara | null, b: Mascara | null, modo: "unir" | "restar" | "cruzar"): Mascara | null => {
    if (!a) return modo === "unir" ? b : null; if (!b) return modo === "cruzar" ? null : a;
    const m = new Uint8Array(a.m.length);
    for (let i = 0; i < m.length; i++) m[i] = modo === "unir" ? a.m[i] | b.m[i] : modo === "restar" ? a.m[i] & (b.m[i] ^ 1) : a.m[i] & b.m[i];
    return crearMascara(a.w, a.h, m);
  };
  /** Máscara rectangular (la selección de siempre). */
  export const mascaraRect = (w: number, h: number, c: Caja): Mascara | null => { const m = new Uint8Array(w * h); for (let y = Math.max(0, c.y); y < Math.min(h, c.y + c.h); y++) for (let x = Math.max(0, c.x); x < Math.min(w, c.x + c.w); x++) m[y * w + x] = 1; return crearMascara(w, h, m); };
  /** Recorta de `img` lo que hay dentro de la máscara: un mapa del tamaño de su caja. */
  export const recortarMascara = (img: Mapa, k: Mascara): Mapa => {
    const c = k.caja, r = crearMapa(c.w, c.h);
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const sx = c.x + x, sy = c.y + y; if (sx < img.w && sy < img.h && k.m[sy * k.w + sx]) r.u[y * c.w + x] = img.u[sy * img.w + sx]; }
    return r;
  };
  /** Borra de `img` (en el sitio) lo que hay dentro de la máscara. */
  export const borrarMascara = (img: Mapa, k: Mascara): void => { const c = k.caja; for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (x < img.w && y < img.h && k.m[y * k.w + x]) img.u[y * img.w + x] = 0; };
  /** Bordes de la máscara como segmentos [x0, y0, x1, y1] en píxeles, para dibujar las «hormigas». */
  export const bordesDeMascara = (k: Mascara): number[][] => {
    const r: number[][] = [], { w, h, m } = k, en = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
    for (let y = k.caja.y; y < k.caja.y + k.caja.h; y++) for (let x = k.caja.x; x < k.caja.x + k.caja.w; x++) {
      if (!en(x, y)) continue;
      if (!en(x, y - 1)) r.push([x, y, x + 1, y]); if (!en(x, y + 1)) r.push([x, y + 1, x + 1, y + 1]);
      if (!en(x - 1, y)) r.push([x, y, x, y + 1]); if (!en(x + 1, y)) r.push([x + 1, y, x + 1, y + 1]);
    }
    return r;
  };
  /**
   * Transformación libre de un trozo: escala por vecino más cercano (sin colores nuevos) y gira con el giro sin dientes.
   * Devuelve el trozo nuevo y dónde cae su esquina respecto a la del original, con el centro en el mismo sitio.
   */
  export const transformarTrozo = (src: Mapa, sx: number, sy: number, grados: number): { mapa: Mapa; dx: number; dy: number } => {
    const ex = Math.max(1, Math.round(src.w * Math.abs(sx))), ey = Math.max(1, Math.round(src.h * Math.abs(sy)));
    let esc = ex === src.w && ey === src.h ? src : escalar(src, ex, ey);
    if (sx < 0) esc = espejoH(esc); if (sy < 0) esc = espejoV(esc);
    const g = ((grados % 360) + 360) % 360;
    if (g < 0.01 || g > 359.99) return { mapa: esc, dx: Math.round((src.w - ex) / 2), dy: Math.round((src.h - ey) / 2) };
    const rad = g * Math.PI / 180, cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    const W = Math.ceil(ex * cos + ey * sin) + 2, H = Math.ceil(ex * sin + ey * cos) + 2, r = crearMapa(W, H);
    estamparGirado(r, esc, ex / 2, ey / 2, W / 2, H / 2, g);
    return { mapa: r, dx: Math.round((src.w - W) / 2), dy: Math.round((src.h - H) / 2) };
  };
}
