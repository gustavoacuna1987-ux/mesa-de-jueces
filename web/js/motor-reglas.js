/* =========================================================================
   MOTOR DE REGLAS — valida cada acción contra las Comprehensive Rules
   ========================================================================= */

const STEPS = [
  { k: 'untap',    n: 'Enderezar',              r: '502',     prio: false, main: false },
  { k: 'upkeep',   n: 'Mantenimiento',          r: '503',     prio: true,  main: false },
  { k: 'draw',     n: 'Robar',                  r: '504',     prio: true,  main: false },
  { k: 'main1',    n: 'Principal (precombate)', r: '505',     prio: true,  main: true  },
  { k: 'begin',    n: 'Inicio del combate',     r: '507',     prio: true,  main: false },
  { k: 'attack',   n: 'Declarar atacantes',     r: '508',     prio: true,  main: false },
  { k: 'block',    n: 'Declarar bloqueadores',  r: '509',     prio: true,  main: false },
  { k: 'damage',   n: 'Daño de combate',        r: '510',     prio: true,  main: false },
  { k: 'endcbt',   n: 'Fin del combate',        r: '511',     prio: true,  main: false },
  { k: 'main2',    n: 'Principal (poscombate)', r: '505',     prio: true,  main: true  },
  { k: 'end',      n: 'Paso final',             r: '513',     prio: true,  main: false },
  { k: 'cleanup',  n: 'Limpieza',               r: '514',     prio: false, main: false },
];
const GROUPS = [[0, 'Fase inicial'], [3, 'Fase principal'], [4, 'Combate'], [9, 'Fase principal 2'], [10, 'Fase final']];

/* Palabras clave que el motor reconoce, con su regla. También alimentan el panel de la carta. */
const KEYWORD_RULES = [
  { kw: 'Flash',            r: '702.8a',   d: 'Puedes lanzar este hechizo en cualquier momento en que pudieras lanzar un instantáneo.' },
  { kw: 'Haste',            r: '702.10b',  d: 'Ignora el mareo de invocación: puede atacar y usar {T} el turno en que entra.' },
  { kw: 'Defender',         r: '702.3b',   d: 'Esta criatura no puede atacar.' },
  { kw: 'Flying',           r: '702.9b',   d: 'Solo puede ser bloqueada por criaturas con volar y/o alcance.' },
  { kw: 'Reach',            r: '702.17b',  d: 'Puede bloquear criaturas con volar.' },
  { kw: 'Menace',           r: '702.111b', d: 'No puede ser bloqueada excepto por dos o más criaturas.' },
  { kw: 'Trample',          r: '702.19b',  d: 'El exceso de daño letal se asigna al jugador o planeswalker defensor.' },
  { kw: 'First strike',     r: '702.7b',   d: 'Genera un primer paso de daño de combate.' },
  { kw: 'Double strike',    r: '702.4b',   d: 'Hace daño en el paso de daño de primer golpe y en el normal.' },
  { kw: 'Deathtouch',       r: '702.2b',   d: 'Cualquier cantidad de daño distinta de cero es letal.' },
  { kw: 'Lifelink',         r: '702.15a',  d: 'El daño que hace también hace ganar esa cantidad de vidas a su controlador.' },
  { kw: 'Indestructible',   r: '702.12b',  d: 'No es destruida por daño letal ni por efectos de "destruir".' },
  { kw: 'Hexproof',         r: '702.11b',  d: 'Tus oponentes no pueden hacerla objetivo de hechizos ni habilidades.' },
  { kw: 'Shroud',           r: '702.18b',  d: 'No puede ser objetivo de hechizos ni habilidades (ni siquiera tuyos).' },
  { kw: 'Ward',             r: '702.114b', d: 'Habilidad disparada: al ser objetivo por un oponente, contrarresta salvo que pague el coste de vigilancia.' },
  { kw: 'Protection',       r: '702.16b',  d: 'No puede ser Dañada, Encantada/Equipada, Bloqueada ni hecha Objetivo por la cualidad indicada (DEBO).' },
  { kw: 'Split second',     r: '702.81a',  d: 'Mientras está en la pila, los jugadores no pueden lanzar hechizos ni activar habilidades no de maná.' },
  { kw: 'Vigilance',        r: '702.21b',  d: 'Atacar no hace que se gire.' },
  { kw: 'Convoke',          r: '702.51a',  d: 'Puedes girar criaturas para ayudar a pagar el coste.' },
  { kw: 'Cascade',          r: '702.85a',  d: 'Habilidad disparada al lanzar; el hechizo gratis se lanza antes de que el original se resuelva.' },
  { kw: 'Storm',            r: '702.40a',  d: 'Se copia por cada hechizo lanzado antes en el turno.' },
  { kw: 'Prowess',          r: '702.108a', d: 'Se dispara al lanzar un hechizo que no sea de criatura.' },
];

/* =========================================================================
   FORMATOS DE JUEGO — cambian vidas, tamaño de mesa y reglas de construcción
   ========================================================================= */
const FORMATS = {
  standard:  { n: 'Estándar',   life: 20, seats: 2, min: 60, max: 0,   copies: 4, singleton: false, cmd: false, rules: [['100.2a', 'Mazo de 60 cartas como mínimo'], ['100.4a', 'Banquillo de hasta 15 cartas'], ['103.3', 'Ambos jugadores empiezan con 20 vidas']] },
  pioneer:   { n: 'Pioneer',    life: 20, seats: 2, min: 60, max: 0,   copies: 4, singleton: false, cmd: false, rules: [['100.2a', 'Mazo de 60 cartas como mínimo'], ['100.4a', 'Banquillo de hasta 15 cartas']] },
  modern:    { n: 'Modern',     life: 20, seats: 2, min: 60, max: 0,   copies: 4, singleton: false, cmd: false, rules: [['100.2a', 'Mazo de 60 cartas como mínimo'], ['100.4a', 'Banquillo de hasta 15 cartas']] },
  legacy:    { n: 'Legacy',     life: 20, seats: 2, min: 60, max: 0,   copies: 4, singleton: false, cmd: false, rules: [['100.2a', 'Mazo de 60 cartas como mínimo']] },
  vintage:   { n: 'Vintage',    life: 20, seats: 2, min: 60, max: 0,   copies: 4, singleton: false, cmd: false, rules: [['100.2a', 'Mazo de 60 cartas como mínimo'], ['100.4', 'Lista de restringidas: máximo 1 copia']] },
  pauper:    { n: 'Pauper',     life: 20, seats: 2, min: 60, max: 0,   copies: 4, singleton: false, cmd: false, onlyCommon: true, rules: [['100.2a', 'Mazo de 60 cartas como mínimo'], [null, 'Todas las cartas deben haber sido impresas en rareza común']] },
  commander: { n: 'Commander',  life: 40, seats: 4, min: 100, max: 100, copies: 1, singleton: true, cmd: true, rules: [
      ['903.5a', 'Exactamente 100 cartas, incluido el comandante'],
      ['903.5b', 'Singleton: nombres distintos salvo tierras básicas'],
      ['903.4',  'Identidad de color: ninguna carta puede salirse de la del comandante'],
      ['903.7',  'Cada jugador empieza con 40 vidas'],
      ['903.8',  'Impuesto de comandante: +{2} por cada vez anterior que lo lanzaste desde la zona de mando'],
      ['903.10a','21 o más de daño de combate del mismo comandante hace perder la partida'],
      ['800.4',  'Multijugador: la partida sigue cuando alguien pierde'],
      ['117.4',  'Con más jugadores, TODOS deben pasar la prioridad en sucesión para que algo se resuelva']] },
  brawl:     { n: 'Brawl',      life: 25, seats: 2, min: 60, max: 60,  copies: 1, singleton: true, cmd: true, rules: [['903.4', 'Identidad de color del comandante'], [null, 'Mazo de 60 cartas singleton, 25 vidas en 1 contra 1']] },
  twoheaded: { n: 'Dos cabezas', life: 30, seats: 4, min: 60, max: 0,  copies: 4, singleton: false, cmd: false, teams: true, rules: [['810.1', 'Dos equipos de dos jugadores'], ['810.6', 'Cada equipo comparte un total de 30 vidas'], ['810.9', 'El equipo que empieza no roba en su primer turno']] },
  any:       { n: 'Sin formato', life: 20, seats: 2, min: 0, max: 0,   copies: 0, singleton: false, cmd: false, rules: [] },
};

/* ---------- estado ---------- */
let uid = 1;
const S = {
  fmt: 'modern', seats: 2, autoTriggers: true, grouped: true,
  turn: 1, active: 'you', step: 3, priority: 'you', passes: 0,
  life: { you: 20, opp: 20, opp2: 20, opp3: 20 },
  cmdDmg: { opp: 0, opp2: 0, opp3: 0 },   // daño que TU comandante ha hecho a cada rival
  cmdTaken: { you: 0 },                    // daño de comandante que tú has recibido
  cmdCast: { you: 0, opp: 0 },             // veces lanzado desde la zona de mando
  commander: { you: '', opp: '' },
  pool: { you: '', opp: '' }, poolR: { you: [], opp: [] }, gratis: [], hastaFin: [], noBloquean: null, controlHastaFin: [], controlJugador: null, bocaAbajo: [],
  lands: { you: 0, opp: 0 },
  bf: { you: [], opp: [] },
  hand: { you: [], opp: [] },
  gy: { you: [], opp: [] },
  ex: { you: [], opp: [] },
  lib: { you: [], opp: [] },               // biblioteca (arriba = posición 0); solo con partida en curso
  partida: null,                           // partida de prueba: mazos, mulligan, turnos (partida.js)
  stack: [], log: [], loyalty: {},
  tally: { dmg: {}, tokens: 0, copies: 0, triggers: 0, spells: 0, turn: 1 },
};
function resetTally() { S.tally = { dmg: {}, tokens: 0, copies: 0, triggers: 0, spells: 0, turn: S.turn }; }
/** Daño que recibió cada jugador en este turno (sed de sangre, CR 702.54a). Se reinicia solo al cambiar de turno. */
function anotarDano(j, n) {
  if (!(n > 0)) return;
  if (!S.danoTurno || S.danoTurno.turn !== S.turn) S.danoTurno = { turn: S.turn, a: {} };
  S.danoTurno.a[j] = (S.danoTurno.a[j] || 0) + n;
}
const danoEsteTurno = j => (S.danoTurno && S.danoTurno.turn === S.turn ? S.danoTurno.a[j] || 0 : 0);
const fmt = () => FORMATS[S.fmt] || FORMATS.any;
const seatList = () => ['you', 'opp', 'opp2', 'opp3'].slice(0, S.seats);
/** Pases necesarios para que se resuelva algo: todos los jugadores (CR 117.4). */
const passesNeeded = () => Math.max(2, S.seats);

function applyFormat(key) {
  S.fmt = key;
  const f = fmt();
  S.seats = f.seats;
  for (const s of ['you', 'opp', 'opp2', 'opp3']) S.life[s] = f.life;
  S.cmdDmg = { opp: 0, opp2: 0, opp3: 0 };
  S.cmdTaken = { you: 0 };
  S.cmdCast = { you: 0, opp: 0 };
  const f2 = [F('ok', `Formato: ${f.n} — ${f.life} vidas iniciales, ${S.seats} jugador${S.seats > 1 ? 'es' : ''} en la mesa`, f.cmd ? '903.7' : '103.3', 'Se reiniciaron los totales de vida y los contadores de comandante.')];
  if (S.seats > 2) f2.push(F('note', `Con ${S.seats} jugadores hacen falta ${passesNeeded()} pases consecutivos para resolver un objeto de la pila`, '117.4', 'Este es un error clásico al pasar de 1v1 a mesa multijugador.'));
  for (const [r, d] of f.rules) f2.push(F('note', d, r, ''));
  return push(`Formato de juego: ${f.n}`, 'ok', f2);
}
const OPP = p => (p === 'you' ? 'opp' : 'you');
const PNAMES = { you: 'Tú', opp: 'Oponente 1', opp2: 'Oponente 2', opp3: 'Oponente 3' };
const pname = p => (p === 'opp' && S.seats <= 2 ? 'Oponente' : (PNAMES[p] || p));
const step = () => STEPS[S.step];

/* ---------- lectura de propiedades de carta ---------- */
function has(card, kw) {
  if (!card) return false;
  const t = norm(fullText(card) + ' ' + (card.kw || []).join(' '));
  return t.includes(norm(kw));
}
const isType = (card, t) => card && norm(fullTypes(card)).includes(norm(t));
const isInstantSpeed = card => isType(card, 'instant') || has(card, 'flash');
/**
 * ¿El HECHIZO pide objetivos al lanzarlo? Solo instantáneos y conjuros cuyas instrucciones dicen «target», y las auras
 * (CR 601.2c, 303.4a). Un «target» dentro de un disparo o una habilidad se elige cuando esa habilidad va a la pila (CR 603.3d, 602.2b).
 */
function needsTarget(card) {
  if (!card) return false;
  if (isType(card, 'instant') || isType(card, 'sorcery'))
    return paragraphs(card).filter(t => !/^(?:[A-Z][\w' -]{2,24}\s+—\s+)?(whenever|when|at the beginning of)\b/i.test(t)).some(t => /\btarget\b/i.test(t.replace(/\([^)]*\)/g, ' ')));
  return /\bAura\b/.test(String(card.tl || '')) && /^enchant\b/im.test(fullText(card));
}
/** Mareo de invocación: esta criatura no puede pagar costes con {T} (CR 302.6). */
const conMareo = q => !!q && !!q.sick && tipoVivo(q, 'creature') && !tieneClave(q, 'haste');

/* ---------- maná ---------- */
function parseCost(mc) {
  const req = { gen: 0, W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, hybrid: [], x: 0 };
  (mc || '').replace(/\{([^}]+)\}/g, (_, s) => {
    if (s === 'X' || s === 'Y') { req.x++; return ''; }
    if (/^\d+$/.test(s)) { req.gen += +s; return ''; }
    if (/^[WUBRGC]$/.test(s)) { req[s]++; return ''; }
    if (s.includes('/')) { req.hybrid.push(s.split('/')); return ''; }
    return '';
  });
  return req;
}
function parsePool(str) {
  const p = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  (str || '').toUpperCase().replace(/\{|\}/g, '').replace(/(\d+|[WUBRGC])/g, (_, s) => {
    if (/^\d+$/.test(s)) p.C += +s; else p[s]++; return '';
  });
  return p;
}
const poolTotal = p => p.W + p.U + p.B + p.R + p.G + p.C;
/**
 * Reparte los símbolos híbridos ({C/W}, {2/U}, {G/P}) probando todas las combinaciones: con CCCC y U, Ulalek
 * ({C/W}{C/U}{C/B}{C/R}{C/G}) se paga usando U en {C/U} (CR 107.4e). orden(colores, pool) dice cuál probar primero.
 * Devuelve { pool, gen } con lo que queda y el genérico por pagar, o null si no alcanza.
 */
function repartirHibridos(hybrid, pool, gen, orden = cs => cs) {
  if (!hybrid.length) return poolTotal(pool) >= gen ? { pool, gen } : null;
  const [h, ...resto] = hybrid;
  for (const o of orden(h.filter(x => /^[WUBRGC]$/.test(x)), pool)) {
    if (!(pool[o] > 0)) continue;
    const r = repartirHibridos(resto, { ...pool, [o]: pool[o] - 1 }, gen, orden);
    if (r) return r;
  }
  const num = h.find(x => /^\d+$/.test(x));
  if (num) { const r = repartirHibridos(resto, pool, gen + +num, orden); if (r) return r; }
  return h.includes('P') ? repartirHibridos(resto, pool, gen, orden) : null;   // fireja: se paga con 2 vidas (CR 107.4f)
}
/** ¿Alcanza el maná declarado para pagar este coste? null = sin datos. */
function canPay(mc, poolStr) {
  if (!poolStr || !poolStr.trim()) return null;
  const req = parseCost(mc), pool = parsePool(poolStr);
  for (const c of 'WUBRG') { if (pool[c] < req[c]) return false; pool[c] -= req[c]; }
  if (pool.C < req.C) return false; pool.C -= req.C;
  return !!repartirHibridos(req.hybrid, pool, req.gen);
}

/* ---------- helpers de hallazgos ---------- */
const F = (lvl, msg, rule, why) => ({ lvl, msg, rule, why });
const worst = fs => fs.some(f => f.lvl === 'err') ? 'err' : fs.some(f => f.lvl === 'warn') ? 'warn' : fs.some(f => f.lvl === 'note') ? 'note' : 'ok';

/* Comprueba la ventana de "velocidad de conjuro" (CR 117.1a). */
function sorceryWindow(p, what) {
  const f = [];
  if (S.active !== p) f.push(F('err', `${what} solo puede hacerse en tu propio turno`, '117.1a', 'La velocidad de conjuro exige que sea tu turno.'));
  else if (!step().main) f.push(F('err', `${what} requiere una fase principal; estás en "${step().n}"`, '117.1a', 'Solo las fases principales admiten velocidad de conjuro.'));
  if (S.stack.length) f.push(F('err', `${what} requiere la pila vacía (hay ${S.stack.length} objeto${S.stack.length > 1 ? 's' : ''} esperando)`, '117.1a', 'Este es el error de timing más común: con algo en la pila solo caben instantáneos y habilidades activadas.'));
  if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad en este momento`, '117.1', 'Nadie puede lanzar hechizos ni activar habilidades sin tener la prioridad.'));
  return f;
}

/* =========================================================================
   ACCIONES
   ========================================================================= */

function actLand(p, name) {
  const card = cardByName(name);
  const f = [];
  if (!card) f.push(F('warn', `"${name}" no está en la base de datos`, null, 'Revisa el nombre exacto en inglés.'));
  else if (!isType(card, 'land')) f.push(F('err', `${card.n} no es una tierra`, '305.1', 'Jugar una tierra es una acción especial reservada a las cartas de tipo Land.'));
  f.push(...sorceryWindow(p, 'Jugar una tierra'));
  if (S.lands[p] >= 1) f.push(F('err', `${quien(p, 'Ya jugaste tu', 'ya jugó su')} tierra del turno (${S.lands[p]})`, '305.2', 'Un jugador solo puede jugar una tierra por turno salvo que un efecto lo permita.'));
  const lvl = worst(f);
  let entered = null;
  if (lvl !== 'err') {
    S.lands[p]++;
    entered = { id: uid++, name: card ? card.n : name, card, ctrl: p, tapped: false, sick: true };
    S.bf[p].push(entered);
    { const i = S.hand[p].findIndex(x => norm(x) === norm(name)); if (i >= 0) S.hand[p].splice(i, 1); }   // solo una copia
    f.push(F('ok', 'Jugar una tierra no usa la pila y no puede ser respondido', '305.1', 'Es una acción especial: se aplica de inmediato.'));
    if (typeof alEntrar === 'function') f.push(...alEntrar(entered));   // entra girada, elige tipo… (dinamicas.js)
  }
  const entry = push(`${pname(p)} juega ${name}`, lvl, f);
  if (entered) fireTriggers({ type: 'etb', perm: entered, ctrl: p }, null);
  return entry;
}

function actCast(p, name, opts = {}) {
  const card = cardByName(name);
  const f = [];
  let infoRebaja = null;
  if (!card) f.push(F('warn', `"${name}" no está en la base de datos`, null, 'Revisa el nombre exacto en inglés; la búsqueda de cartas te ayuda.'));
  const fast = card ? isInstantSpeed(card) : opts.instant;

  if (card && isType(card, 'land')) return actLand(p, name);

  if (opts.alResolver) f.push(F('ok', 'Se lanza mientras se resuelve otra habilidad: no importan los tiempos', '608.2g', 'Nadie recibe prioridad hasta que termine de resolverse; queda arriba de la pila.'));   // cascada.js
  else if (fast) {
    if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad`, '117.1b', 'Solo se puede lanzar un hechizo cuando tienes la prioridad.'));
    else f.push(F('ok', 'Velocidad de instantáneo: legal siempre que tengas prioridad', '117.1a', card && has(card, 'flash') ? 'La carta tiene Destello (Flash).' : 'Los instantáneos pueden lanzarse en cualquier ventana de prioridad.'));
    if (!step().prio) f.push(F('err', `El paso "${step().n}" no otorga prioridad a nadie`, step().r, 'En Enderezar y Limpieza no hay prioridad, así que no puede lanzarse nada (salvo disparos en limpieza).'));
  } else {
    f.push(...sorceryWindow(p, `Lanzar ${card ? card.n : name}`));
    if (!f.some(x => x.lvl === 'err')) f.push(F('ok', 'Ventana de velocidad de conjuro correcta', '117.1a', 'Tu turno, fase principal y pila vacía.'));
  }

  if (card) {
    const kicker = (opts.kicker || []).filter(Boolean);   // lanzar.js (CR 702.33a): coste adicional
    const veces = Math.max(0, opts.multikicker || 0), mk = veces && typeof costeMultikicker === 'function' ? costeMultikicker(card) : null;   // lanzar.js (CR 702.33c)
    const evocar = opts.evocar && typeof costeEvocar === 'function' ? costeEvocar(card) : null;   // lanzar.js (CR 702.74a): coste alternativo
    if (opts.evocar && !evocar) f.push(F('err', `${card.n} no tiene evocar`, '702.74a'));
    if (opts.evocar && opts.gratis) f.push(F('err', 'No se puede usar evocar al lanzarla sin pagar su coste: son dos costes alternativos', '118.9a'));
    const base = evocar || card.mc;
    if (evocar) f.push(F('ok', `Lanzas por evocar: pagas ${evocar} en vez de ${card.mc}`, '702.74a', 'Es un coste alternativo (CR 118.9): al entrar se sacrifica. Lo que dispara «cuando la lanzas» igual ocurre.'));
    const entero = (base || '') + kicker.join('') + (mk ? mk.repeat(veces) : '');
    infoRebaja = !opts.gratis && typeof rebajaAplicable === 'function' ? rebajaAplicable(p, card, 0, null, entero) : null;   // dinamicas.js
    const rebaja = infoRebaja ? infoRebaja.efectiva : 0;   // rebaja el coste total, con los adicionales incluidos (CR 601.2f)
    const coste = (rebaja ? costeRebajado(entero, rebaja) : entero).replace(/^\{0\}(?=\{)/, '');   // «{0}{2}{2}» → «{2}{2}»
    if (veces) f.push(!mk ? F('err', `${card.n} no tiene multikicker`, '702.33c')
      : F('ok', `Pagas el multikicker ${mk} ${vecesEnTexto(veces)}: el coste total es ${coste}`, '702.33c', 'Es un coste adicional opcional: eliges cuántas veces al lanzar y se paga todo junto (CR 601.2b, 601.2f).'));
    if (kicker.length) {
      const validos = typeof costesKicker === 'function' ? costesKicker(card) : [];
      const malos = kicker.filter(k => !validos.some(v => norm(v) === norm(k)));
      f.push(malos.length ? F('err', `${card.n} no tiene kicker ${malos.join(' ')}`, '702.33a')
        : F('ok', `Pagas el kicker ${kicker.join(' y ')}: el coste total es ${coste}`, '702.33a', 'Es un coste adicional opcional: se elige y se paga al lanzar (CR 601.2b, 601.2f).'));
    }
    const condR = typeof manaCondicionadoPara === 'function' ? manaCondicionadoPara(p, card) : '';   // dinamicas.js
    const pay = canPay(coste, (S.pool[p] || '') + condR);
    if (pay === false && !opts.gratis) f.push(F('warn', `El maná declarado (${(S.pool[p] || '') + condR}) no alcanza para ${coste || 'este coste'}${rebaja ? ` (ya rebajado en {${rebaja}})` : ''}`, '601.2f', 'Los costes se pagan al final del proceso de lanzar; si no puedes pagar, el lanzamiento se revierte.'));
    if (needsTarget(card)) {
      f.push(F('note', 'Este hechizo requiere objetivos: decláralos al ponerlo en la pila', '601.2c', 'Los objetivos se eligen al lanzar, no al resolver. No puedes cambiarlos después salvo que un efecto lo diga.'));
      const shields = [];
      for (const q of S.bf[OPP(p)]) {
        if (tieneClave(q, 'hexproof')) shields.push([q.name, 'Antimaleficio', '702.11b']);
        else if (tieneClave(q, 'shroud')) shields.push([q.name, 'Manto', '702.18b']);
        else if (protegidaDe(q, card)) f.push(F('note', `${q.name} tiene protección contra ${calidadES(protegidaDe(q, card))}: no puede ser objetivo de ${card.n}`, '702.16b'));
        else if (proteccionDudosa(q)) shields.push([q.name, 'Protección', '702.16b']);
      }
      for (const [n, k, r] of shields) f.push(F('warn', `${n} tiene ${k}: revisa si es un objetivo legal`, r, 'Un hechizo con todos sus objetivos ilegales no se resuelve (CR 608.2b).'));
    }
    if (has(card, 'split second')) f.push(F('note', 'Segundo dividido: nadie podrá responder salvo con habilidades de maná', '702.81a', 'Mientras esté en la pila se bloquean hechizos y habilidades activadas no de maná.'));
    if (has(card, "can't be countered")) f.push(F('note', 'No puede ser contrarrestado', '701.5a', 'Los contrahechizos que apunten a este hechizo no lo detendrán.'));
    if (has(card, 'storm')) f.push(F('note', 'Tormenta: cuenta los hechizos lanzados antes en este turno', '702.40a', 'Las copias se ponen en la pila encima del original.'));
  }

  const lvl = worst(f);
  let spellId = null;
  if (lvl !== 'err') {
    spellId = uid++;
    S.stack.push({ id: spellId, kind: 'spell', name: card ? card.n : name, card, ctrl: p, targets: opts.targets || '', fromCmd: !!opts.fromCmd,
      rebajas: infoRebaja && infoRebaja.rebajas.length ? infoRebaja.rebajas : undefined, kicker: (opts.kicker || []).length ? opts.kicker.slice() : undefined, multikicker: opts.multikicker || undefined, evocado: opts.evocar && card && typeof costeEvocar === 'function' && costeEvocar(card) ? true : undefined });
    if (card && typeof registrarLanzamiento === 'function') registrarLanzamiento(p, card);
    { const z = opts.desde === 'ex' ? S.ex[p] : S.hand[p], i = z.findIndex(x => norm(x) === norm(name)); if (i >= 0) z.splice(i, 1); }   // solo una copia
    S.priority = p; S.passes = 0;
    if (!opts.alResolver) f.push(F('note', `${p === 'you' ? 'Conservas' : pname(p) + ' conserva'} la prioridad tras lanzar`, '117.3c', 'Quien lanza un hechizo recibe de nuevo la prioridad y puede encadenar otra acción.'));
  }
  const entry = push(`${pname(p)} lanza ${name}`, lvl, f);
  entry.spellId = spellId;
  if (spellId && card) fireTriggers({ type: 'cast', card, ctrl: p }, spellId);
  if (spellId && card && typeof dispararAlLanzar === 'function') dispararAlLanzar(p, card, spellId);   // «When you cast this spell»
  if (spellId && card && typeof dispararCascada === 'function') dispararCascada(p, card, spellId);   // Cascada (cascada.js)
  if (spellId && card && typeof dispararDesdeCementerio === 'function') dispararDesdeCementerio(p, card, spellId);   // Ugin's Binding (cementerio.js)
  return entry;
}

/* ---- lanzar el comandante desde la zona de mando (CR 903.8) ---- */
function actCastCommander(p) {
  const name = S.commander[p];
  const f = [];
  if (!fmt().cmd) return push('Lanzar comandante', 'err', [F('err', `El formato ${fmt().n} no usa zona de mando`, '903.1')]);
  if (!name) return push('Lanzar comandante', 'err', [F('err', 'No has designado un comandante en la vista Mazos', '903.3')]);
  const card = cardByName(name);
  const tax = S.cmdCast[p] * 2;
  f.push(F('note', `Impuesto de comandante: +{${tax}} (lo has lanzado ${S.cmdCast[p]} vez/veces antes desde la zona de mando)`, '903.8', 'El impuesto solo cuenta los lanzamientos desde la zona de mando, no desde la mano ni el cementerio.'));
  if (card && !isType(card, 'legendary')) f.push(F('err', `${card.n} no es legendaria y no puede ser comandante`, '903.3'));
  const rebajaCmd = card && typeof rebajaAplicable === 'function' ? rebajaAplicable(p, card, tax).efectiva : 0;
  const total = (card ? (card.cmc || 0) : 0) + tax - rebajaCmd;
  const reservaCmd = (S.pool[p] || '') + (card && typeof manaCondicionadoPara === 'function' ? manaCondicionadoPara(p, card) : '');
  if (reservaCmd.trim()) {
    const avail = poolTotal(parsePool(reservaCmd));
    if (avail < total) f.push(F('warn', `Necesitas al menos ${total} maná en total (coste ${card ? card.cmc : '?'} + impuesto ${tax}${rebajaCmd ? ` − rebaja ${rebajaCmd}` : ''}) y declaraste ${avail}`, '601.2f'));
  }
  S.cmdCast[p]++;
  const e = actCast(p, name, { fromCmd: true });
  e.findings.unshift(...f);
  e.text = `${pname(p)} lanza su comandante ${name} desde la zona de mando`;
  e.lvl = worst(e.findings);
  return e;
}

/** Lo que impide pagar {T}: estar girado o el mareo de invocación. Si no conozco el coste (sin texto), solo avisa. */
function faltaParaGirar(perm, desc, conTexto) {
  const f = [], pideGirar = /\{[TQ]\}[^:]*:/.test(desc);
  if (conTexto && !pideGirar) return f;   // «{3}: Untap this artifact» o Adaptar se pueden usar girada o con mareo
  const lvl = conTexto ? 'err' : 'warn';
  if (perm.tapped) f.push(F(lvl, conTexto ? `${perm.name} ya está girado` : `${perm.name} está girado: si el coste incluye {T} no puedes pagarlo`, '107.5', 'El símbolo {T} exige que el permanente esté enderezado.'));
  if (conMareo(perm)) f.push(F(lvl, `${perm.name} tiene mareo de invocación: no puede pagar costes con {T}`, '302.6', 'Debe haber estado bajo tu control desde el inicio de tu turno, salvo Prisa. También vale para las habilidades de maná.'));
  return f;
}
function actActivate(p, permId, kind, label) {
  const perm = S.bf[p].find(x => x.id === +permId);
  const f = [];
  if (!perm) return push('Habilidad activada', 'err', [F('err', 'No encontré ese permanente en el campo de batalla', '113.3b')]);
  const card = perm.card;
  const desc = label || `habilidad de ${perm.name}`;

  if (kind === 'mana') {
    f.push(F('ok', 'Las habilidades de maná no usan la pila y no pueden ser respondidas', '605.3a', 'Se resuelven inmediatamente; nadie recibe prioridad. Puedes activarlas incluso mientras pagas un coste.'));
    f.push(...faltaParaGirar(perm, desc, !!label));
    if (worst(f) !== 'err') perm.tapped = true;
    return push(`${pname(p)} activa ${desc} (maná)`, worst(f), f);
  }

  if (kind === 'loyalty') {
    f.push(...sorceryWindow(p, 'Activar una habilidad de lealtad'));
    if (S.loyalty[perm.id] === S.turn) f.push(F('err', `Ya activaste una habilidad de lealtad de ${perm.name} este turno`, '606.3', 'Solo una habilidad de lealtad por planeswalker por turno.'));
    else S.loyalty[perm.id] = S.turn;
  } else {
    if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad`, '117.1b', 'Una habilidad activada requiere tener prioridad.'));
    if ((card && /activate only as a sorcery|any time you could cast a sorcery/i.test(fullText(card))) || /: Equip\b/.test(desc))   // Equipar: velocidad de conjuro (CR 702.6a)
      f.push(...sorceryWindow(p, 'Esta habilidad (restringida a velocidad de conjuro)'));
    else f.push(F('ok', 'Las habilidades activadas pueden usarse en cualquier ventana de prioridad', '117.1b', 'Salvo que su texto restrinja el momento.'));
    f.push(...faltaParaGirar(perm, desc, !!label));
  }
  const lvl = worst(f);
  if (lvl !== 'err') {
    S.stack.push({ id: uid++, kind: 'ability', name: desc, card, ctrl: p, targets: '' });
    S.priority = p; S.passes = 0;
    f.push(F('note', 'La habilidad va a la pila y puede ser respondida', '113.7a', 'Existe independientemente de su fuente: si el permanente muere, la habilidad se resuelve igual.'));
  }
  return push(`${pname(p)} activa ${desc}`, lvl, f);
}

function actTrigger(p, text) {
  const f = [F('note', 'Las habilidades disparadas se ponen en la pila la próxima vez que un jugador recibiría prioridad', '603.3', 'No se ponen en la pila en el instante del evento; esperan a la siguiente ventana de prioridad.')];
  S.stack.push({ id: uid++, kind: 'trigger', name: text || 'Habilidad disparada', card: null, ctrl: p, targets: '' });
  S.passes = 0; S.priority = S.active;
  return push(`Se dispara: ${text || 'habilidad disparada'} (${pname(p)})`, 'note', f);
}

/** `parcial`: la vista previa de una sola criatura; «ataca cada combate si puede» se revisa al declarar todas. */
function actAttack(ids, destinos, { parcial = false } = {}) {
  const f = [];
  const p = S.active;
  if (!parcial && typeof faltaQueAtaquen === 'function') f.push(...faltaQueAtaquen(p, ids));   // combate.js (CR 508.1d)
  if (step().k !== 'attack') f.push(F('err', `Los atacantes solo se declaran en el paso "Declarar atacantes"; estás en "${step().n}"`, '508.1', 'Es una acción de cambio de turno, no un hechizo: no se puede hacer en otro momento.'));
  if (S.stack.length) f.push(F('err', 'No puedes declarar atacantes con objetos en la pila', '508.1', 'La declaración ocurre al inicio del paso, antes de que nadie reciba prioridad.'));
  for (const id of ids) {
    const q = S.bf[p].find(x => x.id === +id);
    if (!q) continue;
    if (!tipoVivo(q, 'creature')) { f.push(F('err', `${q.name} no es una criatura${isType(q.card, 'creature') ? ' ahora mismo (un efecto le cambió el tipo)' : ''}`, isType(q.card, 'creature') ? '613.1d' : '508.1a')); continue; }
    if (q.tapped) f.push(F('err', `${q.name} está girada y no puede atacar`, '508.1a', 'Solo las criaturas enderezadas pueden declararse como atacantes.'));
    if (q.sick && !tieneClave(q, 'haste')) f.push(F('err', `${q.name} tiene mareo de invocación`, '302.6', 'No ha estado bajo tu control desde el inicio de tu turno y no tiene Prisa.'));
    if (q.sick && tieneClave(q, 'haste') && !has(q.card, 'haste')) f.push(F('ok', `${q.name} puede atacar con mareo: tiene Prisa por ${origenClave(q, 'haste')}`, '702.10b'));
    if (tieneClave(q, 'defender')) f.push(F('err', `${q.name} tiene Defensor y no puede atacar`, '702.3b'));
    if (/can't attack unless|attacks? only if|can't attack if/i.test(fullText(q.card) || '')) f.push(F('warn', `${q.name} tiene una restricción de ataque en su texto`, '506.4', 'Revisa la condición exacta antes de declararla.'));
    if (worst(f) !== 'err' || true) {
      q.attacking = true; if (!tieneClave(q, 'vigilance')) q.tapped = true;
      if (destinos && destinos[q.id]) q.atacaA = destinos[q.id]; else delete q.atacaA;
    }
  }
  if (!f.length) f.push(F('ok', 'Declaración de atacantes legal; se giran salvo que tengan Vigilancia', '508.1f', 'Girar por atacar no es un coste y no puede ser respondido.'));
  f.push(F('note', 'Tras la declaración se disparan los "cuando ataca" y luego los jugadores reciben prioridad', '508.2', 'Esa es tu ventana para trucos de combate antes de bloqueos.'));
  const attackers = ids.map(id => S.bf[p].find(x => x.id === +id)).filter(Boolean);
  if (S.seats > 2 && attackers.length) {
    const grupos = {};
    for (const q of attackers) (grupos[defensorDe(q)] = grupos[defensorDe(q)] || []).push(q.name);
    f.push(F('note', Object.entries(grupos).map(([s, ns]) => `a ${pname(s)}: ${ns.join(', ')}`).join(' · '), '506.2', 'En mesa de varios jugadores cada atacante elige a quién ataca.'));
  }
  const entry = push(`${pname(p)} declara atacantes`, worst(f), f);
  if (attackers.length) fireTriggers({ type: 'attack', perms: attackers, ctrl: p }, null);
  if (attackers.length && typeof dispararAniquilador === 'function') dispararAniquilador(attackers);   // combate.js (CR 702.86)
  return entry;
}

function actBlock(pairs) {
  const f = [];
  const d = OPP(S.active);
  if (step().k !== 'block') f.push(F('err', `Los bloqueadores solo se declaran en su paso; estás en "${step().n}"`, '509.1'));
  for (const [bid, aid] of pairs) {
    const b = S.bf[d].find(x => x.id === +bid), a = S.bf[S.active].find(x => x.id === +aid);
    if (!b || !a) continue;
    if (b.tapped) f.push(F('err', `${b.name} está girada y no puede bloquear`, '509.1a', 'Girar una criatura antes de bloqueadores es la forma clásica de quitarla del bloqueo.'));
    if (!tipoVivo(b, 'creature')) { f.push(F('err', `${b.name} no es una criatura y no puede bloquear`, '509.1a')); continue; }
    if (!a.attacking) f.push(F('err', `${a.name} no está atacando`, '509.1a'));
    const prohibido = typeof noPuedeBloquear === 'function' && noPuedeBloquear(b);   // combate.js (Twins of Discord)
    if (prohibido) f.push(F('err', `${b.name} no puede bloquear: ${prohibido}`, '509.1b'));
    const nBloq = pairs.filter(x => +x[1] === +aid).length;
    if (tieneClave(a, 'flying') && !tieneClave(b, 'flying') && !tieneClave(b, 'reach'))
      f.push(F('err', `${b.name} no puede bloquear a ${a.name}: tiene Volar y el bloqueador no tiene volar ni alcance`, '702.9b'));
    if (tieneClave(a, 'menace') && nBloq < 2)
      f.push(F('err', `${a.name} tiene Amenaza: necesita dos o más bloqueadores`, '702.111b'));
    const sinBloqueo = (fullText(a.card) || '').replace(/\([^)]*\)/g, '').match(/can't be blocked(?: except by (\w+) or more creatures)?/i);   // sin el texto de ayuda: el de la protección también dice «can't be blocked»
    if (sinBloqueo && !caracteristicas(a).anula) {
      const minimo = sinBloqueo[1] ? (NUMW[sinBloqueo[1].toLowerCase()] || +sinBloqueo[1] || 0) : 0;
      if (!sinBloqueo[1]) f.push(F('err', `${a.name} no puede ser bloqueada`, '509.1b'));
      else if (nBloq < minimo) f.push(F('err', `${a.name} solo puede ser bloqueada por ${minimo} o más criaturas (hay ${nBloq})`, '509.1b'));
    }
    const prBloq = protegidaDe(a, b);
    if (prBloq) f.push(F('err', `${a.name} tiene protección contra ${calidadES(prBloq)}: ${b.name} no puede bloquearla`, '702.16f'));
    else if (proteccionDudosa(a)) f.push(F('warn', `${a.name} tiene protección: revisa la cualidad exacta (no puede ser bloqueada por eso)`, '702.16f'));
    b.blocking = aid; a.bloqueada = true;
  }
  if (!f.some(x => x.lvl === 'err')) f.push(F('ok', 'Bloqueos legales', '509.1a', 'Recuerda: una criatura bloqueada sigue bloqueada aunque el bloqueador desaparezca.'));
  f.push(F('note', 'El atacante ordena sus bloqueadores; el daño se asigna en ese orden', '509.2', 'Debe asignar daño letal al primero antes de pasar al siguiente.'));
  return push(`${pname(d)} declara bloqueadores`, worst(f), f);
}

function actPass(p) {
  const f = [];
  if (S.priority !== p) f.push(F('warn', `${pname(p)} no tenía la prioridad`, '117.1'));
  S.passes++;
  S.priority = OPP(p);
  const need = passesNeeded();
  let txt = `${pname(p)} pasa la prioridad`;
  if (S.passes >= need) {
    if (S.stack.length) {
      f.push(F('ok', `Los ${need} jugadores pasaron en sucesión: se resuelve el objeto de arriba`, '117.4', 'Solo se resuelve UN objeto; después todos vuelven a recibir prioridad.'));
      f.push(F('note', 'Usa "Resolver tope de la pila" para continuar', '608.1'));
    } else {
      f.push(F('ok', `Todos pasaron con la pila vacía: el paso "${step().n}" termina`, '117.4', 'Se avanza al siguiente paso o fase.'));
      advance(f);
    }
    S.passes = 0;
    S.priority = S.active;
  } else {
    f.push(F('note', `Faltan ${need - S.passes} pase(s) para que algo ocurra`, '117.4', S.seats > 2
      ? `Mesa de ${S.seats} jugadores: TODOS deben pasar consecutivamente, no solo el de al lado.`
      : 'Un solo pase no resuelve nada.'));
  }
  const e = push(txt, worst(f), f);
  return (typeof trasAvanzar === 'function' && trasAvanzar()) || e;
}

const isPermanentSpell = card => card && !isType(card, 'instant') && !isType(card, 'sorcery') && /creature|artifact|enchantment|planeswalker|battle|land/i.test(fullTypes(card));

function actResolve() {
  const f = [];
  if (!S.stack.length) return push('Resolver pila', 'err', [F('err', 'La pila está vacía', '608.1')]);
  if (S.passes < passesNeeded())
    f.push(F('warn', `Aún no todos han pasado la prioridad en sucesión (${S.passes}/${passesNeeded()})`, '117.4', `En una mesa de ${S.seats} jugadores hacen falta ${passesNeeded()} pases consecutivos.`));
  const o = S.stack.pop();
  f.push(F('ok', `Se resuelve "${o.name}"${o.isCopy ? ' (una COPIA)' : ''}`, '608.1', 'La pila es LIFO: lo último en entrar es lo primero en resolverse.'));
  // «you may pay {C}{C}»: si decides pagar, se cobra de la reserva ahora; sin maná se resuelve sin pagar (partida.js)
  if (o.kind === 'trigger' && o.optional && o.pay && o.cost && typeof pagarCosteDisparo === 'function' && !pagarCosteDisparo(o, f)) { o.pay = false; o.sinMana = true; }

  /* ---- disparo que crea copias ---- */
  if (o.kind === 'trigger' && o.copy) {
    if (o.optional && !o.pay) {
      f.push(F('note', o.sinMana ? `Sin maná para pagar ${o.cost}: el disparo se resuelve sin hacer nada` : `${pname(o.ctrl)} decidió NO pagar${o.cost ? ' ' + o.cost : ''}: el disparo se resuelve sin hacer nada`, '603.5', 'La habilidad igual estuvo en la pila y pudo ser respondida.'));
      S.tally.triggers++; S.passes = 0; S.priority = S.active;
      return push(`Se resuelve ${o.name} — sin pagar`, worst(f), f);
    }
    if (o.optional && typeof pagarCosteDisparo !== 'function') f.push(F('ok', `${pname(o.ctrl)} paga ${o.cost || 'el coste'} al resolverse el disparo`, '603.5', 'El pago ocurre durante la resolución, no al ponerlo en la pila.'));
    let targets = [];
    if (o.copy === 'allYourSpells') targets = S.stack.filter(x => x.kind === 'spell' && x.ctrl === o.ctrl);
    else if (o.copy === 'cause') targets = S.stack.filter(x => x.id === o.causeId);
    else targets = S.stack.filter(x => x.kind === 'spell' && x.ctrl === o.ctrl).slice(-1);
    if (!targets.length) f.push(F('warn', 'No queda ningún hechizo en la pila que copiar', '707.10', 'Si el hechizo original ya se resolvió, no hay nada que copiar.'));
    for (const t of targets) {
      S.stack.push({ id: uid++, kind: 'spell', name: t.name + ' (copia)', card: t.card, ctrl: o.ctrl, targets: t.targets, isCopy: true, kicker: t.kicker, multikicker: t.multikicker, evocado: t.evocado });   // copia las decisiones al lanzar (CR 707.10)
      S.tally.copies++;
      f.push(F('ok', `Se pone en la pila una copia de ${t.name}`, '707.10', 'Una copia NO se lanza: no dispara habilidades de "cuando lanzas un hechizo" ni paga costes.'));
      if (isPermanentSpell(t.card))
        f.push(F('note', `Al resolverse, la copia de ${t.name} se convertirá en una FICHA, no en la carta`, '111.13', 'CR 608.3f: una copia de un hechizo de permanente entra al campo como ficha, y no cuenta como ficha "creada".'));
    }
    if (o.copyAbil) {
      const abils = S.stack.filter(x => (x.kind === 'trigger' || x.kind === 'ability') && x.ctrl === o.ctrl && x.id !== o.id);
      for (const a of abils) {
        S.stack.push({ ...a, id: uid++, name: a.name + ' (copia)', isCopy: true, pay: !!a.optional, sinMana: false });
        S.tally.copies++;
      }
      if (abils.length) {
        f.push(F('ok', `Se copian ${abils.length} habilidad(es) tuya(s) que seguían en la pila`, '707.10', 'La copia de una habilidad tiene la misma fuente que la original (CR 707.10b).'));
        const opt = abils.filter(a => a.optional && a.cost).length;   // «you may search…» sin coste no pide pagar nada
        if (opt) f.push(F('note', `${opt} de esas copias vuelven a ofrecer su coste opcional: se pagan al resolverse si te queda maná en la reserva`, '603.5', 'Cada copia es una habilidad independiente y pide su decisión por separado. Si no quieres pagar alguna, tócala en la pila y elige «No pagar».'));
      } else f.push(F('note', 'No quedaban otras habilidades tuyas en la pila que copiar', '707.10'));
    }
    f.push(F('note', 'Las copias quedan encima del original, así que se resuelven antes que él', '608.1'));
    S.tally.triggers++;
    S.passes = 0; S.priority = S.active;
    return push(`Se resuelve ${o.name}`, worst(f), f);
  }

  if (o.kind === 'trigger' && o.optional && !o.pay) {
    f.push(F('note', o.sinMana ? `Sin maná para pagar ${o.cost}: el disparo no hace nada` : `${pname(o.ctrl)} decidió no pagar: el disparo no hace nada`, '603.5'));
    S.passes = 0; S.priority = S.active;
    return push(`Se resuelve ${o.name} — sin pagar`, worst(f), f);
  }

  if (o.card && !o.isCopy && (o.kind === 'spell' ? needsTarget(o.card) : /\btarget\b/i.test(o.effect || '')))
    f.push(F('note', 'Al resolver se comprueban los objetivos: si todos son ilegales, el hechizo no se resuelve y no hace nada', '608.2b', 'Esto se llama "fizzle". No es lo mismo que ser contrarrestado.'));

  let entered = null;
  if (o.kind === 'spell' && isPermanentSpell(o.card)) {
    entered = { id: uid++, name: o.isCopy ? o.card.n + ' (ficha)' : o.name, card: o.card, ctrl: o.ctrl, tapped: false, sick: true, token: !!o.isCopy };
    entered.pateado = (o.multikicker || 0) + (o.kicker || []).length;   // veces que se pagó el kicker (CR 702.33d)
    if (o.contadoresCmd) entered.contadoresCmd = o.contadoresCmd;   // Opal Palace (dinamicas.js)
    if (o.evocado) entered.evocado = true;   // evocar (lanzar.js, CR 702.74a)
    S.bf[o.ctrl].push(entered);
    if (o.isCopy) S.tally.tokens++;
    if (o.isCopy) f.push(F('ok', `Entra al campo una FICHA copia de ${o.card.n}`, '111.13', 'La ficha tiene las características del hechizo copiado. Si deja el campo, deja de existir (CR 111.7).'));
    else f.push(F('ok', `${o.name} entra al campo de batalla`, '608.3a'));
    if (typeof alEntrar === 'function') f.push(...alEntrar(entered));
    if (tipoVivo(entered, 'creature')) f.push(F('note', `Con mareo de invocación${tieneClave(entered, 'haste') ? `, pero tiene Prisa (${origenClave(entered, 'haste')})` : ''}`, '302.6'));
    if (o.fromCmd) f.push(F('note', 'Si tu comandante fuera a ir a cualquier zona, puedes devolverlo a la zona de mando', '903.9'));
  } else if (o.kind === 'spell' && o.card) {
    S.gy[o.ctrl].push(o.name);
    f.push(F('note', `${o.name} va al cementerio como último paso de su resolución`, '608.2m'));
    if (o.isCopy) f.push(F('note', 'La copia deja de existir en vez de ir al cementerio', '707.10a', 'Una copia de un hechizo fuera de la pila deja de existir como acción basada en estado.'));
  }

  S.passes = 0; S.priority = S.active;
  f.push(F('note', 'Tras resolverse se comprueban las acciones basadas en estado y el jugador activo recibe prioridad', '117.3b'));
  if (o.kind === 'trigger') S.tally.triggers++; else if (o.kind === 'spell') S.tally.spells++;
  const entry = push(`Se resuelve ${o.name}`, worst(f), f);
  if (entered) fireTriggers({ type: 'etb', perm: entered, ctrl: entered.ctrl }, entered.id);
  const ef = applyEffects(o);
  if (ef.length) { entry.findings.push(...ef); entry.lvl = worst(entry.findings); }
  return entry;
}

/* =========================================================================
   ATAJOS DE PRIORIDAD
   Modelan la ronda completa de pases (CR 117.4) en una sola acción, que es
   lo que ocurre de hecho en la mesa cuando nadie quiere responder.
   ========================================================================= */
function actNoResponse() {
  const need = passesNeeded();
  const f = [F('ok', `Los ${need} jugadores pasan la prioridad en sucesión sin añadir nada`, '117.4',
    'Es exactamente lo que ocurre en la mesa cuando nadie responde: la ronda de pases se completa.')];
  if (S.stack.length) {
    const top = S.stack[S.stack.length - 1];
    f.push(F('note', `Se resolverá "${top.name}" y después TODOS vuelven a recibir prioridad`, '608.1',
      'Solo se resuelve un objeto por ronda de pases, aunque nadie responda a ninguno.'));
    push(`Nadie responde — ronda de ${need} pases completa`, 'ok', f);
    S.passes = need;
    return actResolve();
  }
  f.push(F('ok', `Con la pila vacía, esto termina el paso "${step().n}"`, '117.4'));
  advance(f);
  const e = push(`Nadie responde — avanza el paso`, 'ok', f);
  return (typeof trasAvanzar === 'function' && trasAvanzar()) || e;
}

/** Resuelve toda la pila suponiendo que nadie responde en ningún momento. */
function actResolveAll(max = 250) {
  if (!S.stack.length) return push('Vaciar la pila', 'err', [F('err', 'La pila ya está vacía', '608.1')]);
  const start = S.stack.length;
  const optionals = S.stack.filter(o => o.optional);
  const f = [F('note', `Se resolverán los ${start} objetos suponiendo que nadie responde en ninguna ronda`, '117.4',
    'Entre objeto y objeto sí hay una ronda de prioridad real: si en tu partida alguien respondió, resuelve de a uno.')];
  if (optionals.length) f.push(F('warn', `${optionals.length} disparo(s) opcional(es) usarán la decisión Paga/No paga ya elegida en la pila`, '603.3',
    'Revísala antes si querías cambiarla.'));
  push(`Vaciar la pila (${start} objetos)`, 'note', f);
  let n = 0;
  while (S.stack.length && n < max) { S.passes = passesNeeded(); actResolve(); n++; }
  if (S.stack.length) push('Vaciado interrumpido', 'warn', [F('warn', `Se alcanzó el límite de ${max} resoluciones y aún quedan ${S.stack.length} objetos`, '608.1', 'O el combo es realmente enorme, o hay un bucle infinito. Pulsa de nuevo para continuar, o resuelve a mano para inspeccionarlo.')]);
  return S.log[S.log.length - 1];
}

function actSBA() {
  const f = [];
  if (fmt().cmd) {
    for (const s of seatList().slice(1))
      if (S.cmdDmg[s] >= 21) f.push(F('err', `${pname(s)} ha recibido ${S.cmdDmg[s]} de daño de combate de tu comandante y pierde la partida`, '903.10a', 'Se cuenta por comandante concreto a lo largo de toda la partida, no por turno.'));
      else if (S.cmdDmg[s] >= 14) f.push(F('warn', `${pname(s)} lleva ${S.cmdDmg[s]}/21 de daño de tu comandante`, '903.10a', 'Le quedan ' + (21 - S.cmdDmg[s]) + ' puntos antes de perder.'));
    if (S.cmdTaken.you >= 21) f.push(F('err', `Has recibido ${S.cmdTaken.you} de daño de un mismo comandante y pierdes la partida`, '903.10a'));
  }
  for (const s of seatList()) {
    const veneno = (S.contJug && S.contJug[s] && S.contJug[s].poison) || 0;
    if (veneno >= 10) f.push(F('err', `${pname(s)} tiene ${veneno} contadores de veneno y pierde la partida`, '704.5c'));
    if (s === 'you' || s === 'opp') continue;
    if (S.life[s] <= 0) f.push(F('err', `${pname(s)} tiene ${S.life[s]} vidas y pierde la partida`, '704.5a'));
  }
  if (S.seats > 2) f.push(F('note', 'Al perder un jugador, la partida continúa con el resto', '800.4', 'Sus permanentes, hechizos y habilidades dejan de existir; los objetos que controlaba salen del juego.'));
  for (const p of ['you', 'opp']) {
    if (S.life[p] <= 0) f.push(F('err', `${pname(p)} tiene ${S.life[p]} vidas y pierde la partida`, '704.5a'));
    for (const q of S.bf[p]) {
      if (tipoVivo(q, 'creature')) {
        const t = resistenciaDe(q);
        if (t !== null && t <= 0) f.push(F('err', `${q.name} tiene resistencia ${t}${ptCambiado(q) ? ` (impresa ${q.card.t})` : ''} y se pone en el cementerio`, '704.5f'));
        else if (q.dano && t !== null && q.dano >= t && !tieneClave(q, 'indestructible')) f.push(F('err', `${q.name} tiene ${q.dano} de daño y resistencia ${t}: se destruye`, '704.5g'));
      }
      if (esAura(q) && q.adj && !buscarPerm(q.adj)) f.push(F('err', `${q.name} no está unida a nada y se pone en el cementerio`, '704.5m'));
      if (esAura(q) && q.adj && buscarPerm(q.adj) && faltaParaUnir(q, buscarPerm(q.adj))) f.push(F('err', `${q.name} ya no puede encantar a ${buscarPerm(q.adj).name} y se pone en el cementerio`, '704.5m'));
      if (esEquipo(q) && q.adj && buscarPerm(q.adj) && !tipoVivo(buscarPerm(q.adj), 'creature')) f.push(F('err', `${q.name} está equipada a algo que no es criatura: queda suelta`, '704.5n'));
      if (isType(q.card, 'planeswalker') && (typeof lealtadDe === 'function' ? lealtadDe(q) === 0 : q.card && q.card.l === '0')) f.push(F('err', `${q.name} tiene 0 de lealtad y se pone en el cementerio`, '704.5i'));
    }
    const legends = {};
    for (const q of S.bf[p]) if (isType(q.card, 'legendary')) legends[q.name] = (legends[q.name] || 0) + 1;
    for (const k in legends) if (legends[k] > 1) f.push(F('err', `Regla de legendarios: controlas ${legends[k]} copias de ${k}; debes conservar solo una`, '704.5j'));
  }
  if (!f.length) f.push(F('ok', 'Ninguna acción basada en estado aplica ahora mismo', '704.3', 'Se comprueban automáticamente cada vez que un jugador fuera a recibir prioridad, antes de que nadie actúe.'));
  return push('Comprobar acciones basadas en estado', worst(f), f);
}

function advance(f) {
  if (S.step >= STEPS.length - 1) {
    const sigue = typeof quienSigue === 'function' ? quienSigue(f) : OPP(S.active);   // turno extra (control.js, CR 500.7)
    S.step = 0; S.turn++; S.active = sigue; S.lands = { you: 0, opp: 0 };
    const quietos = S.bf[S.active].filter(q => q.tapped && typeof noSeEndereza === 'function' && noSeEndereza(q));
    for (const q of S.bf[S.active]) { if (!quietos.includes(q)) q.tapped = false; q.sick = false; }
    if (f) f.push(F('note', `Comienza el turno ${S.turn} de ${pname(S.active)}: endereza sus permanentes y pierden el mareo de invocación`, '502.1'));
    if (f && quietos.length) f.push(F('note', `${quietos.map(q => q.name).join(', ')} no se endereza${quietos.length > 1 ? 'n' : ''}: su texto lo impide`, '502.3'));
    if (typeof alEmpezarTurnoControl === 'function') alEmpezarTurnoControl(f);   // Emrakul (control.js, CR 722)
  } else {
    S.step++;
    if (!step().prio && f) f.push(F('note', `El paso "${step().n}" no otorga prioridad a ningún jugador`, step().r, 'Se salta salvo que haya disparos pendientes.'));
  }
  S.priority = S.active; S.passes = 0;
  if (typeof alCambiarPasoCombate === 'function') alCambiarPasoCombate(f);
  if (step().k === 'cleanup' && typeof finDelTurnoControl === 'function') finDelTurnoControl(f);   // control.js (CR 514.2)   // combate.js: salir del combate, daño, limpieza
  if (typeof alEmpezarPaso === 'function') alEmpezarPaso(f);   // partida.js: vaciar maná, robar, limpieza
  const quien = S.active;
  const KEY = { upkeep: 'upkeep', draw: 'draw step', main1: 'precombat main phase', begin: 'combat', end: 'end step', main2: 'postcombat main phase' };
  const k = KEY[step().k];
  if (k) setTimeout(() => { fireTriggers({ type: 'step', step: k, player: quien }, null); if (typeof renderAll === 'function') renderAll(); }, 0);
}

function push(text, lvl, findings) {
  const e = { n: S.log.length + 1, text, lvl, findings, phase: `T${S.turn} ${pname(S.active)} · ${step().n}` };
  S.log.push(e);
  return e;
}

