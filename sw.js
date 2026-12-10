// Guarda en caché solo la aplicación y sus recursos estáticos locales.
const VERSION = "retablo-1.0.5";
const ARCHIVOS = [
  "./",
  "./index.html",
  "./estilos.css",
  "./manifest.webmanifest",
  "./assets/favicon-32.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/retablo-logo.svg",
  "./assets/retablo-logo.png",
  "./assets/retablo-og.png",
  "./ejemplos/vela.js",
  "./ejemplos/corcho.js",
  "./js/00_i18n.js",
  "./js/01_nucleo.js",
  "./js/02_png.js",
  "./js/03_proyecto.js",
  "./js/04_esqueleto.js",
  "./js/05_maniqui.js",
  "./js/06_plantillas.js",
  "./js/07_importar.js",
  "./js/08_exportar.js",
  "./js/09_operaciones.js",
  "./js/20_fuente.js",
  "./js/20_mapas.js",
  "./js/21_datos.js",
  "./js/22_exportar_juego.js",
  "./js/23_muestra.js",
  "./js/24_eventos.js",
  "./js/25_motor.js",
  "./js/26_combate.js",
  "./js/27_pantalla.js",
  "./js/29_exportar_godot.js",
  "./js/29_exportar_rpgmaker.js",
  "./js/motor_autonomo.js",
  "./js/10_app.js",
  "./js/11_lienzo.js",
  "./js/12_paneles.js",
  "./js/13_dialogos.js",
  "./js/14_autoguardado.js",
  "./js/30_ui_mapas.js",
  "./js/31_ui_datos.js",
  "./js/32_ui_eventos.js",
  "./js/33_juego.js",
  "./js/99_inicio.js"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith("retablo-") && key !== VERSION)
        .map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

// Primero la red, para que una versión nueva se vea al momento; la caché sirve sin conexión.
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  const archivos = new Set(ARCHIVOS.map(path => new URL(path, self.registration.scope).href));
  if (request.method !== "GET" || url.origin !== self.location.origin || !archivos.has(url.href)) return;
  event.respondWith(
    fetch(request).then(respuesta => {
      if (respuesta.ok) { const copia = respuesta.clone(); caches.open(VERSION).then(cache => cache.put(request, copia)); }
      return respuesta;
    }).catch(() => caches.match(request).then(guardado => guardado || Response.error()))
  );
});
