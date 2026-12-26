/* Playmat · Service worker: guarda la app en el dispositivo para usarla sin internet.
 * - Archivos de la app (páginas, estilos, código, íconos): primero se piden a la red (así llega siempre la versión
 *   nueva) y, si no hay conexión o tarda más de 4 segundos, se usa la copia guardada.
 * - Datos (cartas, reglas, rulings; varios MB): se usan desde la copia guardada si existe. Cartas y reglas se guardan
 *   al instalar; los rulings, solo la primera vez que se abren (se cargan cuando se piden, nunca en segundo plano).
 *   Si cambian los datos, sube VERSION para que se vuelvan a bajar.
 * - Las imágenes de las cartas vienen de Scryfall y no pasan por aquí (las guarda el navegador por su cuenta).
 * Rutas relativas a esta carpeta: funciona igual en github.io/mesa-de-jueces/ y en un dominio propio. */
'use strict';
var VERSION = 'mdj-50';
var ARCHIVOS = [
  './',
  'css/mesa.css',
  'js/nucleo.js',
  'js/ficha.js', 'js/pizarra.js', 'js/motor-reglas.js',
  'js/costes.js',
  'js/motor-disparos.js',
  'js/caracteristicas.js',
  'js/efectos.js',
  'js/simulador-pila.js',
  'js/mazos.js',
  'js/mesa-estado.js',
  'js/partida.js',
  'js/dinamicas.js', 'js/gramatica.js', 'js/combate.js', 'js/lanzar.js', 'js/mirar.js', 'js/control.js', 'js/cascada.js', 'js/custodia.js', 'js/cementerio.js', 'js/copiar.js', 'js/biblioteca.js', 'js/tormenta.js', 'js/cobertura.js',
  'js/estadisticas.js',
  'js/combos.js', 'js/combos-mazo.js',
  'js/analisis-pila.js',
  'js/interfaz.js',
  'js/vista-estadisticas.js',
  'js/vista-combos.js',
  'datos/cartas.json.gz',
  'datos/reglas.json.gz',
  'manifest.webmanifest',
  'iconos/icono.svg',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-mascara-512.png',
  'iconos/apple-touch-icon.png'
];
var ESPERA_RED = 4000;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(ARCHIVOS.map(function (a) { return new Request(a, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('mdj-') === 0 && k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(/\/datos\/[^/]+\.gz$/.test(url.pathname) ? copiaPrimero(req, url) : redPrimero(req, url));
});

function guardar(url, res) {
  if (res.ok && res.type === 'basic') {
    var c = res.clone();
    caches.open(VERSION).then(function (cache) { return cache.put(url.origin + url.pathname, c); });
  }
  return res;
}
function copia(req) {
  return caches.match(req, { ignoreSearch: true }).then(function (r) {
    return r || (req.mode === 'navigate' ? caches.match('./') : undefined);
  });
}
function copiaPrimero(req, url) {
  return copia(req).then(function (r) { return r || fetch(req).then(function (res) { return guardar(url, res); }); });
}
function redPrimero(req, url) {
  return new Promise(function (resolve, reject) {
    var listo = false;
    function responder(r) { if (!listo && r) { listo = true; resolve(r); } }
    var t = setTimeout(function () { copia(req).then(responder); }, ESPERA_RED);
    fetch(req, { cache: 'no-cache' }).then(function (res) {
      clearTimeout(t);
      responder(guardar(url, res));
    }).catch(function (err) {
      clearTimeout(t);
      copia(req).then(function (r) { if (r) responder(r); else if (!listo) { listo = true; reject(err); } });
    });
  });
}
