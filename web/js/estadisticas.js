/* =========================================================================
   ESTADÍSTICAS — probabilidades de construcción con un mazo.
   Lo que se puede calcular exacto (cuántas tierras trae la mano, ver una carta
   antes del turno T) usa la fórmula hipergeométrica. Lo que depende de
   decisiones (mulligan, maná con aceleradores, colores, lanzar una carta) se
   simula con miles de partidas en solitario, sin interacción («goldfish»).
   No toca la pantalla ni la mesa: la interfaz llama a estas funciones.
   ========================================================================= */

const COLORES_EST = 'WUBRGC';
const TIPO_BASICA = { plains: 'W', island: 'U', swamp: 'B', mountain: 'R', forest: 'G', wastes: 'C' };

/* ---------- azar con semilla (para que las pruebas den siempre lo mismo) ---------- */
function rngSemilla(semilla) {
  let a = semilla >>> 0;
  return () => {               // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function barajarCon(l, rnd) {
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

/* ---------- exacto: hipergeométrica ---------- */
function combinaciones(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}
/** Probabilidad de tener exactamente k de las `exitos` cartas al robar `n` de un mazo de `total`. */
const hipergeo = (total, exitos, n, k) => combinaciones(exitos, k) * combinaciones(total - exitos, n - k) / combinaciones(total, n);
/** Distribución de tierras en una mano de `n` (de 0 a n). Suma 1. */
const distribucionTierras = (total, tierras, n = 7) => Array.from({ length: n + 1 }, (_, k) => hipergeo(total, tierras, n, k));
/** Probabilidad de ver al menos una de `copias` cartas entre las `vistas` primeras de un mazo de `total`. */
const probVer = (total, copias, vistas) => (copias <= 0 ? 0 : 1 - combinaciones(total - copias, Math.min(vistas, total)) / combinaciones(total, Math.min(vistas, total)));
/** Cartas vistas al empezar el turno T: 7 de la mano más los robos (en 1 contra 1, quien empieza no roba en el turno 1). */
const cartasVistas = (turno, roboTurno1) => 7 + (roboTurno1 ? turno : turno - 1);

/* ---------- qué aporta cada carta al maná ---------- */
/** Cuánto maná agrega una habilidad «{T}: Add …» (lo que viene después de «Add»). */
function cantidadDeMana(resto) {
  const s = resto.trim();
  let m;
  if ((m = s.match(/^((?:\{[WUBRGC0-9]\})+)/))) return m[1].match(/\{([^}]+)\}/g).reduce((n, x) => n + (/^\{\d+\}$/.test(x) ? +x.slice(1, -1) : 1), 0);
  if ((m = s.match(/^(one|two|three|four|five|x) mana/i))) return /x/i.test(m[1]) ? 1 : numOf(m[1]);
  return 1;
}
/**
 * Perfil de una carta para las estadísticas.
 * tierra · girada (entra girada) · mana (cuánto agrega al girarse) · colores (que puede dar) ·
 * acelerador (no tierra que da maná) · criatura (mareo: sirve desde el turno siguiente).
 */
function perfilCarta(card, basicasDelMazo = '') {
  const ot = fichaDe(card).impreso;
  const tierra = isType(card, 'land');
  const p = { n: card.n, cmc: card.cmc || 0, mc: card.mc || '', tierra, girada: false, mana: 0, colores: '', acelerador: false, criatura: isType(card, 'creature') };
  // líneas «{T}: Add …» sin otros costes (las que se sacrifican o piden pagar no cuentan como fuente estable)
  const lineas = ot.split('\n').map(l => l.match(/^\{T\}: Add (.+)$/)).filter(Boolean);
  if (lineas.length) p.mana = Math.max(...lineas.map(m => cantidadDeMana(m[1].split(/\.\s/)[0])));
  p.colores = (card.pm || '').split('').filter(c => COLORES_EST.includes(c)).join('');
  // multikicker / X: Everflowing Chalice figura con coste 0, pero para que dé maná hay que pagar al menos una vez
  const mk = ot.match(/Multikicker \{(\d+)\}/i);
  if (mk && p.cmc === 0) p.cmc = +mk[1];
  if (tierra) {
    // las básicas traen el texto vacío: su maná sale del tipo (CR 305.6)
    if (!p.mana) {
      const tipos = Object.entries(TIPO_BASICA).filter(([t]) => new RegExp('\\b' + t + '\\b', 'i').test(card.tl || '')).map(([, c]) => c).join('');
      if (tipos) { p.mana = 1; p.colores = p.colores || tipos; }
    }
    p.girada = /(this land|this permanent|it) enters (the battlefield )?tapped\./i.test(ot) && !/unless|if you control|if it's not your turn/i.test(ot.split('\n').find(l => /enters (the battlefield )?tapped/i.test(l)) || '');
    // tierras de búsqueda (fetch): dan los colores de lo que buscan, y entra sin girar
    const f = ot.match(/search your library for an? ([a-z ,]+?) card/i);
    if (!p.mana && f) {
      const tipos = Object.entries(TIPO_BASICA).filter(([t]) => new RegExp(t, 'i').test(f[1])).map(([, c]) => c).join('');
      p.colores = tipos || (/basic land/i.test(f[1]) ? basicasDelMazo : '');
      p.mana = p.colores ? 1 : 0;
    }
  } else if (p.mana && !/doesn't untap/i.test(ot)) {
    p.acelerador = true;
    p.girada = /enters (the battlefield )?tapped/i.test(ot);
  } else p.mana = 0;
  return p;
}

/** Perfil del mazo leído (leerMazo): cartas de la biblioteca expandidas, comandante, conteos. */
function perfilMazo(m) {
  const basicas = [...new Set(m.main.filter(x => /basic/i.test(x.card.tl || '')).flatMap(x => perfilCarta(x.card).colores.split('')))].join('');
  const cartas = [];
  for (const x of m.main) { const p = perfilCarta(x.card, basicas); for (let i = 0; i < x.qty; i++) cartas.push(p); }
  const comandante = m.cmd[0] ? perfilCarta(m.cmd[0], basicas) : null;
  const ident = m.cmd.length ? [...new Set(m.cmd.flatMap(c => (c.ci || '').split('')))] : null;
  const fuentes = {};
  for (const c of COLORES_EST) fuentes[c] = cartas.filter(p => (p.tierra || p.acelerador) && p.colores.includes(c)).length;
  // colores que el mazo pide: los de los costes (híbridos {C/W} cuentan como C o W) y los de la identidad
  const pide = new Set(ident || []);
  for (const p of [...cartas, ...(comandante ? [comandante] : [])]) (p.mc.match(/\{([^}]+)\}/g) || []).forEach(s => s.replace(/[{}]/g, '').split('/').forEach(c => { if (COLORES_EST.includes(c)) pide.add(c); }));
  return {
    cartas, comandante, total: cartas.length,
    tierras: cartas.filter(p => p.tierra).length,
    aceleradores: cartas.filter(p => p.acelerador).length,
    fuentes, colores: COLORES_EST.split('').filter(c => pide.has(c)),
  };
}

/* ---------- simulación ---------- */
/**
 * Mulligan de Londres (CR 103.5) con una regla simple: te quedas si la mano (después de poner
 * cartas al fondo) tiene entre `min` y `max` tierras; nunca bajas de 5 cartas.
 * En multijugador el primer mulligan es gratis (CR 103.5c).
 */
function manoInicial(biblio, rnd, { min, max, gratis }) {
  let mull = 0;
  for (;;) {
    barajarCon(biblio, rnd);
    const alFondo = Math.max(0, mull - (gratis ? 1 : 0));
    const siete = biblio.slice(0, 7);
    // al fondo: si sobran tierras, tierras; si no, los hechizos más caros
    const sobranTierras = siete.filter(p => p.tierra).length > max;
    const orden = siete.map((p, i) => ({ p, i })).sort((a, b) => (sobranTierras ? (b.p.tierra - a.p.tierra) : (a.p.tierra - b.p.tierra)) || (b.p.cmc - a.p.cmc));
    const fondo = new Set(orden.slice(0, alFondo).map(x => x.i));
    const mano = siete.filter((_, i) => !fondo.has(i));
    const t = mano.filter(p => p.tierra).length;
    if ((t >= min && t <= max) || mano.length <= 5 || mull >= 6) {
      const resto = biblio.slice(7);
      return { mano, biblio: resto.concat(siete.filter((_, i) => fondo.has(i))), mull, tam: mano.length };
    }
    mull++;
  }
}

/**
 * Juega `partidas` partidas en solitario hasta el turno `turnos` y cuenta:
 * tamaño de la mano inicial, maná al empezar cada turno, colores disponibles,
 * y el primer turno en que cada carta clave (y el comandante) se puede lanzar.
 */
function simularPartidas(perfil, { partidas = 10000, turnos = 10, regla = { min: 2, max: 5 }, multijugador = true, empiezas = true, claves = [], semilla = 1 } = {}, acum = null) {
  const rnd = rngSemilla(semilla);
  const roboT1 = multijugador || !empiezas;
  const r = acum || {
    partidas: 0, turnos, tamMano: { 7: 0, 6: 0, 5: 0, menos: 0 },
    mana: Array.from({ length: turnos + 1 }, () => new Array(21).fill(0)), // mana[T][n] = partidas con exactamente n (20 = 20 o más)
    colores: Object.fromEntries(COLORES_EST.split('').map(c => [c, new Array(turnos + 1).fill(0)])),
    lanzar: Object.fromEntries([...claves, ...(perfil.comandante ? ['__cmd'] : [])].map(n => [n, new Array(turnos + 2).fill(0)])),
  };
  const nombresClave = new Set(claves);
  for (let g = 0; g < partidas; g++) {
    const ini = manoInicial(perfil.cartas.slice(), rnd, { ...regla, gratis: multijugador });
    r.tamMano[ini.tam >= 7 ? 7 : ini.tam === 6 ? 6 : ini.tam === 5 ? 5 : 'menos']++;
    const mano = ini.mano.slice(), biblio = ini.biblio;
    let tierras = 0, tierrasSinGirar = 0;            // tierras en juego (las giradas cuentan desde el turno siguiente)
    const enJuego = [];                               // aceleradores: { mana, colores, desde }
    const coloresTierra = {};                         // color -> fuentes de tierra listas
    const yaLanzable = {};
    for (let T = 1; T <= turnos; T++) {
      if (T > 1 || roboT1) { const c = biblio.shift(); if (c) mano.push(c); }
      tierrasSinGirar = tierras;
      // tierra del turno: la primera prefiere entrar girada (no se pierde nada); después, sin girar
      const tierrasMano = mano.map((p, i) => ({ p, i })).filter(x => x.p.tierra);
      if (tierrasMano.length) {
        tierrasMano.sort((a, b) => (T === 1 ? b.p.girada - a.p.girada : a.p.girada - b.p.girada) || (b.p.colores.length - a.p.colores.length));
        const { p, i } = tierrasMano[0];
        mano.splice(i, 1);
        if (p.mana) {
          tierras++;
          if (!p.girada) tierrasSinGirar++;
          for (const c of p.colores) coloresTierra[c] = (coloresTierra[c] || 0) + 1;
        }
      }
      const activos = enJuego.filter(a => a.desde <= T);
      let M = tierrasSinGirar + activos.reduce((s, a) => s + a.mana, 0);
      r.mana[T][Math.min(20, M)]++;
      for (const c of COLORES_EST) if (coloresTierra[c] || activos.some(a => a.colores.includes(c))) r.colores[c][T]++;
      // ¿qué se puede lanzar con el maná de este turno?
      for (const p of mano) if (nombresClave.has(p.n) && yaLanzable[p.n] === undefined && M >= p.cmc) yaLanzable[p.n] = T;
      if (perfil.comandante && yaLanzable.__cmd === undefined && M >= perfil.comandante.cmc) yaLanzable.__cmd = T;
      // aceleradores primero: el que más rinde (maná que da menos lo que cuesta), luego el más barato
      const acel = mano.map((p, i) => ({ p, i })).filter(x => x.p.acelerador).sort((a, b) => (b.p.mana - b.p.cmc) - (a.p.mana - a.p.cmc) || a.p.cmc - b.p.cmc);
      const lanzados = [];
      for (const { p, i } of acel) {
        if (p.cmc > M) continue;
        M -= p.cmc;
        const desde = p.criatura || p.girada ? T + 1 : T;
        if (desde === T) M += p.mana;
        enJuego.push({ mana: p.mana, colores: p.colores, desde: desde === T ? T + 1 : desde });
        lanzados.push(i);
      }
      lanzados.sort((a, b) => b - a).forEach(i => mano.splice(i, 1));
    }
    for (const [n, t] of Object.entries(yaLanzable)) if (r.lanzar[n]) r.lanzar[n][t]++;
  }
  r.partidas += partidas;
  return r;
}

/** Simula por partes y avisa el avance (para la barra de la pantalla). */
async function simularPorPartes(perfil, opciones, alAvanzar = () => {}) {
  const total = opciones.partidas || 10000, parte = 1000;
  let r = null, hechas = 0, semilla = opciones.semilla || 1;
  while (hechas < total) {
    const n = Math.min(parte, total - hechas);
    r = simularPartidas(perfil, { ...opciones, partidas: n, semilla: semilla++ }, r);
    hechas += n;
    alAvanzar(hechas / total);
    await new Promise(res => setTimeout(res, 0));
  }
  return r;
}

/* ---------- lecturas de los resultados ---------- */
/** Probabilidad de empezar el turno T con al menos n maná. */
const probManaAlMenos = (r, T, n) => r.mana[T].slice(Math.min(n, 20)).reduce((s, x) => s + x, 0) / r.partidas;
const manaPromedio = (r, T) => r.mana[T].reduce((s, x, n) => s + x * n, 0) / r.partidas;
/** Probabilidad de haber podido lanzar la carta a más tardar en el turno T. */
const probLanzarHasta = (r, nombre, T) => (r.lanzar[nombre] || []).slice(1, T + 1).reduce((s, x) => s + x, 0) / r.partidas;
/** Primer turno en que la probabilidad de haberla podido lanzar llega a `p` (o null). */
function turnoConProb(r, nombre, p = 0.5) {
  for (let T = 1; T <= r.turnos; T++) if (probLanzarHasta(r, nombre, T) >= p) return T;
  return null;
}
