// Exportación de mapas y datos a Phaser: un JSON de mapa por mapa (formato de Tiled, que Phaser carga con
// `load.tilemapTiledJSON`), un PNG con las teselas que usa cada mapa y un JSON con la base de datos.
namespace Retablo {
  const redondo2 = (n: number): number => Math.round(n * 100) / 100;
  /**
   * Mapa en formato JSON de Tiled más su hoja de teselas. Las autoteselas se exportan ya resueltas:
   * cada combinación de bordes que aparece en el mapa pasa a ser una tesela más de la hoja exportada.
   */
  export const exportarMapaPhaser = (p: Proyecto, m: MapaJuego, carpeta = "mapas/"): Archivo[] => {
    const tw = m.tesela.w, th = m.tesela.h, claves = new Map<string, number>(), dibujos: { codigo: number; cuartos?: [number, number][] }[] = [];
    const gid = (codigo: number, cuartos?: [number, number][]): number => {
      const k = cuartos ? `${codigo}:${cuartos.join(";")}` : String(codigo);
      let g = claves.get(k); if (g === undefined) { dibujos.push({ codigo, cuartos }); g = dibujos.length; claves.set(k, g); }
      return g;
    };
    const capas: Obj[] = [];
    let idCapa = 1, idObjeto = 1;
    for (const c of m.capas) {
      const comun = { id: idCapa++, name: c.id, visible: c.visible, opacity: redondo2(num(c.opacidad, 1)), x: 0, y: 0, parallaxx: c.parallax, parallaxy: 1, properties: [{ name: "nombre", type: "string", value: c.nombre }] };
      if (c.celdas) {
        const data = c.celdas.map((codigo, i) => { if (!codigo) return 0; const d = descifrar(m, codigo); if (!d || !esHoja(hojasDe(p)[d.hoja])) return 0; return gid(codigo, d.auto ? cuartosDeCelda(m, c, i % m.ancho, Math.floor(i / m.ancho), p) : undefined); });
        capas.push({ ...comun, type: "tilelayer", width: m.ancho, height: m.alto, data });
      } else {
        const objetos = (c.elementos ?? []).map(e => {
          const pieza = typeof e.pieza === "string" ? comoObj(m.piezas[e.pieza]) : null, r = pieza ? rectDePieza(pieza) : null, s = pieza ? num(pieza.escala, 1) * num(e.escala, 1) : 1;
          return { id: idObjeto++, name: cad(e.pieza, "elemento"), type: pieza ? "pieza" : "elemento", x: num(e.x), y: num(e.y), width: r ? r.w * s : 0, height: r ? r.h * s : 0, rotation: 0, visible: true, properties: [{ name: "datos", type: "string", value: JSON.stringify(e) }, ...(pieza ? [{ name: "hoja", type: "string", value: cad(pieza.hoja) }, { name: "recorte", type: "string", value: JSON.stringify(r) }] : [])] };
        });
        capas.push({ ...comun, type: "objectgroup", draworder: "index", objects: objetos });
      }
    }
    // Colisión: rectángulos por tramos horizontales, fundidos en vertical cuando coinciden.
    const tramos = fundirColision(m);
    capas.push({ id: idCapa++, name: "colision", type: "objectgroup", visible: false, opacity: 1, x: 0, y: 0, draworder: "index", objects: tramos.map(t => ({ id: idObjeto++, name: "", type: "colision", x: t.x * tw, y: t.y * th, width: t.w * tw, height: t.h * th, rotation: 0, visible: true })) });
    const inicio = inicioDe(p), marcas: Obj[] = m.eventos.map(e => ({ id: idObjeto++, name: e.nombre, type: "evento", x: e.x * tw, y: e.y * th, width: tw, height: th, rotation: 0, visible: true, properties: [{ name: "evento", type: "int", value: e.id }, { name: "paginas", type: "string", value: JSON.stringify(e.paginas) }] }));
    if (inicio.mapa === m.id) marcas.push({ id: idObjeto++, name: "inicio", type: "inicio", x: inicio.x * tw, y: inicio.y * th, width: tw, height: th, rotation: 0, visible: true });
    capas.push({ id: idCapa++, name: "eventos", type: "objectgroup", visible: true, opacity: 1, x: 0, y: 0, draworder: "index", objects: marcas });
    // Hoja exportada: una tesela por dibujo distinto.
    const cols = Math.min(16, Math.max(1, dibujos.length)), filas = Math.max(1, Math.ceil(dibujos.length / cols)), img = crearMapa(cols * tw, filas * th);
    dibujos.forEach((d, i) => dibujarCelda(img, p, m, d.codigo, (i % cols) * tw, Math.floor(i / cols) * th, d.cuartos));
    const base = aId(m.id, "mapa");
    const datos = {
      type: "map", version: "1.10", tiledversion: "1.10.2", orientation: "orthogonal", renderorder: "right-down", infinite: false, compressionlevel: -1,
      width: m.ancho, height: m.alto, tilewidth: tw, tileheight: th, nextlayerid: idCapa, nextobjectid: idObjeto, layers: capas,
      tilesets: [{ firstgid: 1, name: `${base}_teselas`, image: `${base}_teselas.png`, imagewidth: img.w, imageheight: img.h, tilewidth: tw, tileheight: th, tilecount: cols * filas, columns: cols, margin: 0, spacing: 0 }],
      properties: [
        { name: "nombre", type: "string", value: m.nombre }, { name: "padre", type: "string", value: m.padre ?? "" },
        { name: "colision", type: "string", value: m.colision.join("") }, { name: "regiones", type: "string", value: m.regiones.join(",") }
      ]
    };
    return [{ ruta: `${carpeta}${base}.json`, bytes: textoABytes(JSON.stringify(datos) + "\n") }, { ruta: `${carpeta}${base}_teselas.png`, bytes: codificarPng(img) }];
  };
  /** Base de datos y ajustes del juego en un JSON. Las referencias van por identificador. */
  export const exportarDatosPhaser = (p: Proyecto): Archivo => {
    const datos = {
      formato: "retablo-datos", version: VERSION_FORMATO, nombre: p.nombre, ajustes: p.ajustes, sistema: p.sistema, combate: p.combate,
      interruptores: p.interruptores, variables: p.variables,
      mapas: mapasDe(p).map(m => ({ id: m.id, nombre: m.nombre, padre: m.padre, archivo: `mapas/${aId(m.id, "mapa")}.json`, ancho: m.ancho, alto: m.alto })),
      personajes: p.personajes.map(pj => ({ id: pj.id, nombre: pj.nombre, arma: pj.arma, atlas: `personajes/${aId(pj.id)}.json` })),
      ...p.datos,
      // Tablas ya calculadas, para no tener que repetir las curvas en el juego.
      atributosPorNivel: Object.fromEntries((p.datos.clases as Ficha[]).map(c => [c.id, Object.fromEntries(ATRIBUTOS.map(a => [a, Array.from({ length: NIVEL_MAXIMO }, (_x, i) => valorDeCurva(comoObj(c.curvas)[a], i + 1))]))]))
    };
    return { ruta: "datos.json", bytes: textoABytes(JSON.stringify(datos, null, 1) + "\n") };
  };
  /** Exportación completa para Phaser: personajes, mapas y datos. */
  export const exportarJuegoPhaser = (p: Proyecto): ResultadoRpgMaker => {
    const archivos: Archivo[] = [], avisos: string[] = [];
    for (const pj of p.personajes) { if (!pj.animaciones.length) { avisos.push(`${pj.nombre}: sin animaciones.`); continue; } for (const v of pj.variantes) archivos.push(...exportarPhaser(pj, v).map(a => ({ ...a, ruta: `personajes/${a.ruta}` }))); }
    for (const m of mapasDe(p)) archivos.push(...exportarMapaPhaser(p, m));
    archivos.push(exportarDatosPhaser(p));
    return { archivos, avisos };
  };

  // ---- Juego HTML5 autónomo ----
  /** Texto del motor, que llega en js/motor_autonomo.js (lo genera empaquetar.js). */
  export declare let MOTOR_AUTONOMO: string | undefined;
  const escaparHtml = (t: string): string => t.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c] ?? c);
  const CSS_JUEGO = `html,body{margin:0;height:100%;background:#07060b;color:#ece8f4;font:14px/1.4 system-ui,"Segoe UI",sans-serif;overflow:hidden;overscroll-behavior:none}
.escena{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
#lienzoJuego{image-rendering:pixelated;image-rendering:crisp-edges;background:#000;flex:none}
.oculto{display:none!important}
.titulo{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#120f1a}
.titulo h1{font-size:clamp(24px,6vw,54px);letter-spacing:4px;margin:0 0 24px;text-align:center;color:#f2b84b}
.titulo button,#verMandos{font:inherit;color:#ece8f4;background:#241d34;border:1px solid #372d4d;border-radius:6px;padding:8px 22px;min-width:200px;cursor:pointer}
.titulo button.activo{border-color:#f2b84b;background:#5a3a14}
#verMandos{position:fixed;top:6px;right:6px;min-width:0;padding:4px 10px;opacity:.55;z-index:3;font-size:12px}
.mandos{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;padding:14px 18px;pointer-events:none;z-index:2}
.mandos .cruceta{display:grid;grid-template-columns:repeat(3,56px);grid-template-rows:repeat(3,56px);pointer-events:auto}
.mandos .m-arriba{grid-area:1/2}.mandos .m-izquierda{grid-area:2/1}.mandos .m-derecha{grid-area:2/3}.mandos .m-abajo{grid-area:3/2}
.mandos .botones{display:flex;gap:14px;pointer-events:auto}
.mando{width:56px;height:56px;border-radius:50%;background:#ffffff22;border:1px solid #ffffff55;color:#fff;font-size:16px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.mandos .botones .mando{width:66px;height:66px}`;
  /**
   * Juego jugable fuera de RETABLO: `index.html`, `juego.js` (el motor) y `datos.js` (el proyecto).
   * Se abre con doble clic, sin servidor, o se sube tal cual a cualquier alojamiento web.
   */
  export const exportarJuegoHtml5 = (p: Proyecto, motor: string, o: { titulo?: string; idioma?: string } = {}): { archivos: Archivo[]; avisos: string[] } => {
    const cod = (t: string): Uint8Array => new TextEncoder().encode(t), titulo = (o.titulo ?? cad(p.sistema.titulo)) || p.nombre, en = o.idioma === "en", avisos: string[] = [];
    if (!mapasDe(p).length) avisos.push("El proyecto no tiene mapas.");
    if (!mapasDe(p).some(m => m.id === inicioDe(p).mapa)) avisos.push("No has fijado el inicio del jugador: empezará en la primera casilla del primer mapa.");
    if (!fichasDe(p, "actores").length) avisos.push("No hay actores en la base de datos: el jugador no tendrá gráfico ni grupo.");
    const datos = `window.RETABLO_JUEGO = ${JSON.stringify({ titulo, idioma: en ? "en" : "es", proyecto: escribirProyecto(p, 0) }).replace(/<\//g, "<\\/")};\n`;
    // Para instalarlo como aplicación: manifiesto, iconos y un service worker que guarda los archivos del juego para jugar sin conexión.
    const icono = iconoDeJuego(p), version = (crc32(cod(datos)) ^ crc32(cod(motor.slice(0, 20000)))) >>> 0;
    const manifiesto = JSON.stringify({ name: titulo, short_name: titulo.length > 12 ? titulo.slice(0, 12) : titulo, lang: en ? "en" : "es", start_url: "./index.html", scope: "./", display: "fullscreen", orientation: "landscape", background_color: "#0c0d16", theme_color: "#0c0d16",
      icons: [{ src: "icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" }] }, null, 1);
    const sw = `// Guarda los archivos del juego para poder jugar sin conexión. Cambia de versión con cada exportación.
const CACHE = "retablo-juego-${version.toString(36)}";
const ARCHIVOS = ["./", "./index.html", "./juego.js", "./datos.js", "./manifest.webmanifest", "./icono-192.png", "./icono-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("retablo-juego-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => { if (e.request.method !== "GET") return; e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });
`;
    const html = `<!doctype html>
<html lang="${en ? "en" : "es"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<title>${escaparHtml(titulo)}</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icono-192.png">
<link rel="apple-touch-icon" href="icono-192.png">
<meta name="theme-color" content="#0c0d16">
<style>
${CSS_JUEGO}
</style>
</head>
<body>
<div id="zona" class="escena"></div>
<button type="button" id="verMandos">${en ? "Touch controls" : "Mandos táctiles"}</button>
<noscript>${en ? "This game needs JavaScript." : "Este juego necesita JavaScript."}</noscript>
<script src="datos.js"></script>
<script src="juego.js"></script>
<script>if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) navigator.serviceWorker.register("sw.js").catch(function () {});</script>
</body>
</html>
`;
    const leeme = en
      ? `${titulo}\n\nOpen index.html in a browser to play. No server or installation is needed.\nTo publish it, upload this folder as it is to any web host.\n\nControls: arrows or WASD to move, Enter/Space/Z to confirm, Esc/X for the menu.\nThe game is saved in the browser, from the menu.\n`
      : `${titulo}\n\nAbre index.html en un navegador para jugar. No hace falta servidor ni instalar nada.\nPara publicarlo, sube esta carpeta tal cual a cualquier alojamiento web.\n\nControles: flechas o WASD para moverse, Intro/Espacio/Z para aceptar, Esc/X para el menú.\nLa partida se guarda en el navegador, desde el menú.\n`;
    return { archivos: [{ ruta: "index.html", bytes: cod(html) }, { ruta: "juego.js", bytes: cod(motor) }, { ruta: "datos.js", bytes: cod(datos) }, { ruta: en ? "README.txt" : "LEEME.txt", bytes: cod(leeme) },
      { ruta: "manifest.webmanifest", bytes: cod(manifiesto) }, { ruta: "sw.js", bytes: cod(sw) }, { ruta: "icono-192.png", bytes: codificarPng(escalarIcono(icono, 192)) }, { ruta: "icono-512.png", bytes: codificarPng(escalarIcono(icono, 512)) }], avisos };
  };
  /** Icono del juego: el icono (o el retrato, o el primer fotograma) del primer actor del grupo, sobre fondo oscuro. */
  const iconoDeJuego = (p: Proyecto): Mapa => {
    const ids = Array.isArray(p.sistema.grupoInicial) ? p.sistema.grupoInicial as number[] : [], actor = fichaDe(p, "actores", ids[0]) ?? fichasDe(p, "actores")[0], pj = p.personajes.find(x => x.id === actor?.personaje) ?? p.personajes[0];
    if (!pj) return crearMapa(16, 16);
    for (const e of [pj.icono, pj.retrato]) { const m = componerEstampa(pj, e); if (!estaVacio(m)) return m; }
    const a = animacionDeRol(pj, "reposo") ?? pj.animaciones[0]; if (!a) return crearMapa(16, 16);
    const f = componerFotograma(pj, a, 0), c = calcularCaja(f); return c ? recortar(f, c.x, c.y, c.w, c.h) : f;
  };
  /** Amplía un icono a `lado` × `lado` con zoom entero, centrado sobre el fondo del juego. */
  const escalarIcono = (m: Mapa, lado: number): Mapa => {
    const r = crearMapa(lado, lado); r.u.fill(rgba(12, 13, 22)); const z = Math.max(1, Math.floor(lado * 0.8 / Math.max(m.w, m.h)));
    pegar(r, escalar(m, m.w * z, m.h * z), Math.floor((lado - m.w * z) / 2), Math.floor((lado - m.h * z) / 2)); return r;
  };
}
