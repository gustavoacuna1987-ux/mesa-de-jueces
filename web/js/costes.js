/* =========================================================================
   COSTES: el único lugar donde se calcula, se revisa y se paga un coste (CR 118, 601.2f-h, 602.2b).
   Etapa 1 de «Ordenar el motor» en PLAN.md. Tres partes:
   1. Maná: leer símbolos, ver si alcanza y descontarlo de la reserva.
   2. Lanzar: costeDeLanzar() da el coste total (carta, kicker, evocar, impuesto, rebajas). Lo que se muestra, lo que
      se revisa y lo que se cobra salen de ahí.
   3. Habilidades: CLASES_COSTE dice, para cada clase de coste, cómo se lee, qué falta y cómo se paga.
      Una clase nueva es una entrada más en esa tabla. Lo que no calza con ninguna cae en «otro» y se avisa.
   ========================================================================= */

/* ---------- 1. maná ---------- */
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
 * ({C/W}{C/U}{C/B}{C/R}{C/G}) se paga usando U en {C/U} (CR 107.4e). orden(colores, pool) dice cuál probar primero;
 * topeP, cuántos pirexianos se pueden pagar con 2 vidas cada uno (CR 107.4f).
 * Devuelve { pool, gen, pirexia } con lo que queda, el genérico por pagar y cuántos se pagan con vida, o null.
 */
function repartirHibridos(hybrid, pool, gen, orden = cs => cs, topeP = Infinity, pirexia = 0) {
  if (!hybrid.length) return poolTotal(pool) >= gen ? { pool, gen, pirexia } : null;
  const [h, ...resto] = hybrid;
  for (const o of orden(h.filter(x => /^[WUBRGC]$/.test(x)), pool)) {
    if (!(pool[o] > 0)) continue;
    const r = repartirHibridos(resto, { ...pool, [o]: pool[o] - 1 }, gen, orden, topeP, pirexia);
    if (r) return r;
  }
  const num = h.find(x => /^\d+$/.test(x));
  if (num) { const r = repartirHibridos(resto, pool, gen + +num, orden, topeP, pirexia); if (r) return r; }
  return h.includes('P') && pirexia < topeP ? repartirHibridos(resto, pool, gen, orden, topeP, pirexia + 1) : null;
}
/** ¿Alcanza el maná declarado para pagar este coste? null = sin datos. */
function canPay(mc, poolStr) {
  if (!poolStr || !poolStr.trim()) return null;
  const req = parseCost(mc), pool = parsePool(poolStr);
  for (const c of 'WUBRGC') { if (pool[c] < req[c]) return false; pool[c] -= req[c]; }
  return !!repartirHibridos(req.hybrid, pool, req.gen);
}
/** Cuenta símbolos de un texto de reserva. */
const contarSimbolos = s => { const m = {}; for (const ch of String(s || '').toUpperCase()) if (/[WUBRGC]/.test(ch)) m[ch] = (m[ch] || 0) + 1; return m; };
const reservaEnTexto = pool => ('WUBRGC'.split('').map(c => c.repeat(pool[c] || 0)).join(''));
/** Parte de maná de un coste de habilidad («{2}, {T}, Sacrifice…» → «{2}»). */
const manaDelCoste = coste => (String(coste).match(/\{(?:[WUBRGC0-9]|[WUBRGC2]\/[WUBRGCP])\}/g) || []).join('');
/**
 * Paga un coste de maná con una reserva en texto («WUCC»), sin cambiar nada: { resto, vidas } o null si no alcanza o
 * tiene X (se descuenta a mano). primero: maná que conviene gastar aquí; guardar: {C} que conviene dejar;
 * libresC: {C} que no hay que cuidar; vida: con cuánta se pueden pagar los símbolos pirexianos.
 */
function calcularPago(reserva, mc, { primero = '', guardar = 0, libresC = 0, vida = 0 } = {}) {
  const req = parseCost(mc);
  if (req.x) return null;
  const pool = parsePool(reserva), inicial = { ...pool }, quiere = contarSimbolos(primero);
  for (const c of 'WUBRGC') { if (pool[c] < req[c]) return null; pool[c] -= req[c]; }
  const faltaGastar = (c, pl) => Math.max(0, (quiere[c] || 0) - (inicial[c] - pl[c]));   // Path of Ancestry
  const r = repartirHibridos(req.hybrid, pool, req.gen,
    (cs, pl) => cs.slice().sort((a, b) => (faltaGastar(b, pl) > 0) - (faltaGastar(a, pl) > 0) || pl[b] - pl[a]), Math.floor(vida / 2));
  if (!r) return null;
  const pl = r.pool;
  let gen = r.gen;
  const gastar = (c, max) => { const n = Math.min(gen, pl[c], Math.max(0, max)); pl[c] -= n; gen -= n; };
  for (const c of 'WUBRG') gastar(c, faltaGastar(c, pl));
  gastar('C', Math.max(libresC - (inicial.C - pl.C), pl.C - guardar));   // deja «guardar» incoloros para el disparo de Ulalek si hay con qué
  for (const c of 'WUBRG'.split('').sort((a, b) => pl[b] - pl[a])) gastar(c, pl[c]);
  gastar('C', pl.C);
  return gen > 0 ? null : { resto: reservaEnTexto(pl), vidas: r.pirexia * 2 };
}
/** La reserva que queda después de pagar (texto), o null si no alcanza. */
const pagarConReserva = (reserva, mc, opciones) => { const r = calcularPago(reserva, mc, opciones); return r && r.resto; };
/** Cuántos {C} conviene guardar al pagar: los que pide un disparo tuyo de «cuando lanzas» (Ulalek: {C}{C}). */
function incolorosPorGuardar(p) {
  let n = 0, fuente = '';
  for (const q of S.bf[p] || []) {
    if (!q.card || caracteristicas(q).anula) continue;
    for (const cl of triggerClauses(q.card)) {
      const c = /^whenever you cast/i.test(cl.cond) ? analyseEffect(cl.effect).cost : '';
      if (/^(\{C\})+$/.test(c || '') && c.length / 3 > n) { n = c.length / 3; fuente = q.name; }
    }
  }
  return { n, fuente };
}
/** Cómo conviene pagar este coste: qué maná gastar primero y cuántos {C} dejar. */
function preferenciasDePago(p, card, uso, libresC = 0) {
  return { primero: uso === 'hechizo' ? marcasUtiles(p, card).map(r => r.m).join('') : '', guardar: incolorosPorGuardar(p).n, libresC };
}
/** Todo el maná que sirve para esto: la reserva y lo que tiene condición y la cumple (texto). */
const reservaPara = (p, card, uso = 'hechizo') => (S.pool[p] || '') + manaCondicionadoPara(p, card, uso);
/** Aviso si el maná declarado no alcanza (null si alcanza o si no hay maná declarado). ¿Se puede pagar? sin pagarlo. */
function faltaMana(p, mc, card, uso = 'hechizo', detalle = '') {
  const hay = reservaPara(p, card, uso);
  return canPay(mc, hay) === false ? F('warn', `El maná declarado (${hay}) no alcanza para ${mc || 'este coste'}${detalle}`, uso === 'hechizo' ? '601.2f' : '602.2b', 'La reserva es la que anotaste en la mesa. Si pagaste de otra forma, corrígela a mano.') : null;
}
/** No se puede pagar vida que no se tiene (CR 119.4). */
const faltaVida = (p, n) => (S.life[p] >= n ? null : F('err', `${quien(p, 'No tienes', 'no tiene')} ${n} de vida para pagar (${p === 'you' ? 'tienes' : 'tiene'} ${S.life[p]})`, '119.4'));
function pagarVida(p, n, f, por = '') {
  f.push(...conMensaje(cambiarVida(p, -n, { motivo: 'pago', por: p }), F('ok', `${quien(p, 'Pagas', 'paga')} ${n} vida${n === 1 ? '' : 's'}${por} → ${S.life[p]}`, '119.4', 'Pagar vida es perderla, no es daño.')), ...sinVidas([p]));
}
/**
 * Reparte un pago entre el maná con condición que sirve (se gasta primero) y la reserva normal, y lo descuenta.
 * { ok, usados: [{ fuente, m, r }], vidas, guardoC }, o { ok: false, noSirven, conTodo } sin cambiar nada.
 */
function descontarMana(p, mc, card, uso) {
  const R = (S.poolR && S.poolR[p]) || [], N = S.pool[p] || '';
  const sirven = R.filter(r => manaSirve(r, card, uso) !== false), noSirven = R.filter(r => manaSirve(r, card, uso) === false);
  const conCondicion = sirven.map(r => r.m).join(''), total = conCondicion + N, vida = S.life[p] || 0;
  const prefs = uso === 'disparo' ? {} : preferenciasDePago(p, card, uso, (conCondicion.match(/C/g) || []).length);
  const pago = calcularPago(total, mc, { ...prefs, vida });
  if (!pago) return { ok: false, noSirven, conTodo: noSirven.length > 0 && !!calcularPago(R.map(r => r.m).join('') + N, mc, { vida }) };
  const sinCuidar = prefs.guardar ? calcularPago(total, mc, { vida, libresC: prefs.libresC }) : pago;
  const usado = contarSimbolos(total), quedan = contarSimbolos(pago.resto), usados = [];
  for (const k of Object.keys(usado)) usado[k] -= quedan[k] || 0;
  for (const r of sirven) {
    let nuevo = '', gasto = '';
    for (const ch of r.m) { if (usado[ch] > 0) { usado[ch]--; gasto += ch; } else nuevo += ch; }
    if (gasto) usados.push({ fuente: r.fuente, m: gasto, r });
    r.m = nuevo;
  }
  const normal = parsePool(N);
  for (const k of Object.keys(usado)) normal[k] -= usado[k];
  S.pool[p] = reservaEnTexto(normal);
  if (S.poolR) S.poolR[p] = R.filter(r => r.m);
  return { ok: true, usados, vidas: pago.vidas, guardoC: (quedan.C || 0) > (contarSimbolos(sinCuidar.resto).C || 0) };
}
/** Sube el nivel de la entrada si lo anotado desde `n` trae un aviso o un error (una nota no cambia el veredicto). */
function subirNivel(e, n) {
  const nuevo = worst(e.findings.slice(n));
  if (e.lvl !== 'err' && (nuevo === 'err' || nuevo === 'warn')) e.lvl = nuevo;
}
/** Descuenta un coste de maná de la reserva y lo anota en la entrada del registro (si había maná declarado). */
function pagarMana(p, mc, e, card = null, uso = 'hechizo') {
  if (!e || e.lvl === 'err' || !mc) return e;
  const f = e.findings, n0 = f.length, normalAntes = S.pool[p] || '', antes = reservaCompleta(p);
  if (parseCost(mc).x) {   // lo que se conoce se cobra; el X lo decide la persona
    f.push(F('warn', `${mc} tiene X: elige cuánto vale y descuenta ese maná de la reserva a mano`, '601.2b'));
    subirNivel(e, n0);
    return pagarMana(p, mc.replace(/\{[XY]\}/g, ''), e, card, uso);
  }
  if (!antes.trim() && !(calcularPago('', mc, { vida: S.life[p] || 0 }))) {
    if (S.combo) f.push(F('warn', `No hay maná en la reserva para pagar ${mc}`, '601.2h', 'En la mesa de combos todo se paga: así se sabe si el combo alcanza de verdad. Usa Deshacer y gira antes lo que da maná.'));
    else if (S.partida) f.push(F('note', 'No había maná en la reserva: si giras tus tierras antes, el coste se descuenta solo', '601.2g'));
  } else {
    const r = descontarMana(p, mc, card, uso);
    if (!r.ok) {
      f.push(F('warn', `La reserva (${antes}) no alcanza para pagar ${mc}: no se descontó nada`, '601.2h', 'Ajusta la reserva a mano si pagaste de otra forma.'));
      if (r.conTodo) f.push(F('warn', `Alcanzaría con el maná de ${[...new Set(r.noSirven.map(x => x.fuente))].join(' y ')}, pero ese maná solo sirve para ${condicionLarga(r.noSirven[0])}`, '106.6'));
    } else {
      if (antes) f.push(F('ok', `Pagas ${mc} con la reserva: ${antes} → ${reservaCompleta(p) || 'vacía'}`, '601.2h'));
      for (const u of r.usados) f.push(F('ok', `Usas ${u.m} de ${u.fuente}: sirve para ${condicionLarga(u.r)}`, '106.6'));
      if (r.usados.some(u => manaSirve(u.r, card, uso) === null)) f.push(F('warn', 'No entendí la condición de ese maná: revisa que sirva para esto', '106.6'));
      if (r.vidas) pagarVida(p, r.vidas, f, ' por el maná pirexiano (2 por símbolo)');
      if (r.guardoC) f.push(F('note', `Pagaste lo genérico con colores para dejarte {C} para ${incolorosPorGuardar(p).fuente}`, '601.2h', 'Eliges con qué maná pagar. Si querías guardar los colores, corrige la reserva a mano.'));
      gastarMarcas(p, card, normalAntes, S.pool[p], e, uso);   // dinamicas.js
    }
  }
  subirNivel(e, n0);
  return e;
}
/**
 * Disparo con «you may pay …» que decidiste pagar: se cobra de la reserva al resolverse (CR 603.5).
 * Devuelve false si no alcanza (el disparo se resuelve sin pagar). El maná con condición no sirve aquí:
 * Eldrazi Temple, Courtyard… solo pagan hechizos o habilidades activadas.
 */
function pagarCosteDisparo(o, f) {
  const p = o.ctrl, mc = manaDelCoste(o.cost);
  if (!mc) return true;
  const antes = S.pool[p] || '', r = descontarMana(p, mc, null, 'disparo');
  if (!r.ok) {
    f.push(F('warn', `No hay ${o.cost} en ${p === 'you' ? 'tu' : 'su'} reserva (${antes || 'vacía'}): no se puede pagar`, '605.3a',
      'Para pagarlo, gira tierras antes de resolverlo: las habilidades de maná se pueden activar mientras pagas. Si te equivocaste, usa Deshacer.'));
    return false;
  }
  f.push(F('ok', `${quien(p, 'Pagas', 'paga')} ${o.cost} al resolverse: reserva ${antes} → ${S.pool[p] || 'vacía'}`, '603.5', 'La decisión y el pago se hacen al resolverse el disparo, no al ponerlo en la pila.'));
  if (r.vidas) pagarVida(p, r.vidas, f, ' por el maná pirexiano');
  gastarMarcas(p, null, antes, S.pool[p], null, 'disparo');
  return true;
}

/* ---------- 2. lanzar ---------- */
/* rebajas de coste (CR 601.2f) */
const RE_REBAJA = /^(.*?)\bspells? (you cast )?(each turn )?(of the chosen type )?(with mana value (\d+) or greater )?costs? \{(\d+)\} less to cast\.?$/i;
registrarLinea('rebaja', RE_REBAJA, { mapa: m => !/\b(opponents?|that|this)\b/i.test(m[1] || '') });
registrarLinea('rebajaCementerio', /^this spell costs \{1\} less to cast for each card type among cards in your graveyard\.?$/i);
const TIPOS_DE_CARTA = ['artifact', 'battle', 'creature', 'enchantment', 'instant', 'kindred', 'land', 'planeswalker', 'sorcery'];
/** Clave del turno en curso (para «each turn» y «this turn»). */
const claveTurno = () => `${S.turn}|${S.active}`;
/** Hechizos que p lanzó en este turno (nombres), según lo anotado al lanzar. */
const lanzadosEsteTurno = p => (S.lanzados || []).filter(x => x.k === claveTurno() && x.p === p).map(x => x.n);
/** Tipos de carta distintos entre las cartas del cementerio de p (Emrakul, the Promised End). */
function tiposEnCementerio(p) {
  const t = new Set();
  for (const n of S.gy[p] || []) {
    const tl = norm(fullTypes(cardByName(n) || { tl: '' })).replace('tribal', 'kindred');
    for (const k of TIPOS_DE_CARTA) if (tl.includes(k)) t.add(k);
  }
  return [...t];
}

/** Qué rebaja el coste de esta carta para p: [{ fuente, n, texto }] (CR 601.2f). */
function rebajasDeCoste(p, card) {
  const out = [];
  if (!card || isType(card, 'land')) return out;
  const palabrasOk = f => f.split(/\s+/).filter(Boolean).every(w => descriptorMatches(card, w));
  for (const q of [...S.bf.you, ...S.bf.opp]) {
    if (!lineaViva(q, 'rebaja')) continue;   // si perdió sus habilidades, no rebaja (CR 613.1f)
    for (const m of lineasDe(q.card, 'rebaja')) {
      let filtro = m[1].trim();
      if (/\b(opponents?|that|this)\b/i.test(filtro)) continue;            // variantes que aún no se leen
      if (m[2] && q.ctrl !== p) continue;                                   // «you cast»: solo los de su controlador
      if (!m[2] && /\byou\b/i.test(filtro)) continue;
      const primero = /^the first\b/i.test(filtro);
      filtro = filtro.replace(/^the first\s+/i, '');
      if (primero && !m[3]) continue;
      if (!palabrasOk(filtro)) continue;
      if (m[4] && (!q.tipo || !descriptorMatches(card, q.tipo))) continue;   // «of the chosen type»
      if (m[6] && (card.cmc || 0) < +m[6]) continue;                       // «with mana value N or greater»
      if (primero && lanzadosEsteTurno(p).some(n => { const c = cardByName(n); return c && filtro.split(/\s+/).every(w => descriptorMatches(c, w)); })) continue;
      out.push({ fuente: q.name, n: +m[7], texto: m[0] });
    }
  }
  // la propia carta: «This spell costs {1} less to cast for each card type among cards in your graveyard»
  if (lineaDe(card, 'rebajaCementerio')) {
    const tipos = tiposEnCementerio(p);
    if (tipos.length) out.push({ fuente: `${card.n} (${tipos.length} tipo${tipos.length === 1 ? '' : 's'} en tu cementerio)`, n: tipos.length, texto: 'This spell costs {1} less…' });
  }
  // «The next spell you cast this turn costs {1} less…» (Mutated Cultist)
  const sig = S.rebajaSig;
  if (sig && sig.p === p && sig.k === claveTurno() && sig.n > 0) out.push({ fuente: sig.fuente, n: sig.n, texto: 'The next spell you cast this turn…' });
  return out;
}
/** Al lanzar: anotar el hechizo del turno y gastar «el próximo hechizo cuesta menos». */
function registrarLanzamiento(p, card) {
  const k = claveTurno();
  S.lanzados = (S.lanzados || []).filter(x => x.k === k);
  S.lanzados.push({ k, p, n: card.n });
  if (S.rebajaSig && S.rebajaSig.p === p) S.rebajaSig = null;
}
/** Parte genérica de un coste de maná ({3}{C} → 3). */
const genericoDe = mc => (String(mc || '').match(/\{(\d+)\}/g) || []).reduce((s, t) => s + +t.slice(1, -1), 0);
/** Aplica una rebaja: solo baja la parte genérica (CR 118.7a), nunca los símbolos de color ni {C}. Negativa = suma. */
function costeRebajado(mc, n) {
  const simbolos = String(mc || '').match(/\{[^}]+\}/g) || [];
  const gen = Math.max(0, genericoDe(mc) - n);
  return (gen ? `{${gen}}` : '') + simbolos.filter(s => !/^\{\d+\}$/.test(s)).join('') || '{0}';
}
/**
 * El coste total de lanzar una carta (CR 601.2f): su coste de maná (o el alternativo), más los adicionales, más el
 * impuesto de comandante, menos las rebajas. opts: { kicker: [costes], multikicker: n, evocar, gratis, impuesto }.
 * { base, entero, coste, rebajas, total, efectiva }: entero es antes de rebajar y coste, lo que se paga.
 */
function costeDeLanzar(p, card, { kicker = [], multikicker = 0, evocar = false, escape = null, gratis = false, impuesto = 0 } = {}) {
  const mk = multikicker ? costeMultikicker(card) : null;
  const base = gratis ? '' : escape ? escape.coste : (evocar && costeEvocar(card)) || card.mc || '';
  let entero = (base + (kicker || []).filter(Boolean).join('') + (mk ? mk.repeat(multikicker) : '')).replace(/^\{0\}(?=\{)/, '');   // «{0}{2}{2}» → «{2}{2}»
  if (impuesto) entero = costeRebajado(entero, -impuesto);
  const rebajas = entero ? rebajasDeCoste(p, card) : [], total = rebajas.reduce((s, r) => s + r.n, 0);
  const efectiva = Math.min(total, genericoDe(entero));
  return { base, entero, coste: efectiva ? costeRebajado(entero, efectiva) : entero, rebajas, total, efectiva };
}
/** Lo calculado al lanzar, para cobrar exactamente eso: entrada del registro → costeDeLanzar(). */
const COSTE_LANZADO = new WeakMap();
/** Cobra el hechizo que se acaba de lanzar y explica sus rebajas. */
function pagarLanzamiento(p, e, card) {
  const c = COSTE_LANZADO.get(e);
  if (!c || e.lvl === 'err') return e;
  if (c.rebajas.length) {
    e.findings.push(F('ok', `Cuesta {${c.total}} menos por ${c.rebajas.map(r => `${r.fuente} (−{${r.n}})`).join(', ')}: pagas ${c.coste} en vez de ${c.entero}`, '601.2f',
      'La rebaja se aplica al calcular el coste total, antes de pagar. Solo baja la parte genérica (el número): nunca los símbolos de color ni {C}.'));
    if (c.efectiva < c.total) e.findings.push(F('note', `La rebaja sobra en {${c.total - c.efectiva}}: el coste no puede bajar de {0} ni tocar los símbolos de color`, '601.2f'));
  }
  pagarMana(p, c.coste, e, card);
  revisarMuertes(e.findings);   // combate.js: pagar vidas también dispara
  return e;
}
/** Lanzar desde la mano y pagar con la reserva. */
function lanzarDesdeMano(p, nombre, opts = {}) {
  return pagarLanzamiento(p, actCast(p, nombre, opts), cardByName(nombre));
}
/** Lanzar el comandante (con impuesto) y pagar con la reserva. */
function lanzarComandante(p) {
  return pagarLanzamiento(p, actCastCommander(p), cardByName(S.commander[p]));
}
/** Texto corto para la opción «Lanzar»: «Cuesta {C} (Ugin, the Ineffable −{2})». */
function textoRebaja(p, card, opts) {
  const c = costeDeLanzar(p, card, opts);
  return c.efectiva ? `Cuesta ${c.coste} en vez de ${c.entero}: ${c.rebajas.map(r => `${r.fuente} −{${r.n}}`).join(', ')} (CR 601.2f)` : '';
}

/* ---------- 3. habilidades activadas (CR 602.2b) ---------- */
/** Coste de lealtad de una habilidad: +2 → 2, 0 → 0, −11 → −11; null si es X o no es de lealtad. */
function costeLealtad(h) {
  if (!h || h.tipo !== 'loyalty') return null;
  const m = String(h.coste).trim().match(/^([+−\-]?)(\d+)$/);
  if (!m) return null;
  return (m[1] === '−' || m[1] === '-' ? -1 : 1) * +m[2];
}
/** −N exige tener al menos N contadores de lealtad (CR 606.6). */
function faltaLealtad(q, h) {
  const n = costeLealtad(h), l = lealtadDe(q);
  if (n == null || n >= 0 || l == null || l >= -n) return null;
  return F('err', `${q.name} tiene ${l} de lealtad: no alcanza para ${h.coste}`, '606.6', 'Una habilidad con coste de lealtad negativo solo se activa si el permanente tiene al menos esa cantidad de contadores.');
}
/** Paga el coste de lealtad al activar (CR 606.4). Si queda en 0, va al cementerio (CR 704.5i). */
function pagarLealtad(q, h, e) {
  const n = costeLealtad(h), l = lealtadDe(q);
  if (n == null && l != null) { e.findings.push(F('warn', `${h.coste} de lealtad: elige X y cambia los contadores de ${q.name} a mano`, '606.4')); e.lvl = worst(e.findings); }
  if (n == null || l == null) return;
  const ev = cambiarContadores(q, LEALTAD, n), nueva = ev.ahora;
  e.findings.push(F('ok', `Pagas ${h.coste}: lealtad de ${q.name} ${l} → ${nueva}`, '606.4', 'El coste se paga al activar: los contadores se ponen o se quitan antes de que la habilidad se resuelva.'));
  if (/^add\b/i.test(h.efecto))
    e.findings.push(F('note', `Es una habilidad de lealtad, no de maná: usa la pila y con ella ya usaste la habilidad de lealtad de ${q.name} este turno`, '605.1a',
      'Las habilidades de lealtad nunca son de maná. Si la usas, no puedes activar otra de este planeswalker hasta tu próximo turno (CR 606.3).'));
  if (!nueva) {
    e.findings.push(F('warn', `${q.name} queda con 0 de lealtad y va al cementerio`, '704.5i', 'La habilidad ya está en la pila y se resuelve igual (CR 113.7a).'));
    e.lvl = worst(e.findings);
    e.destacar = true;
    moverPermanente(q.id, 'gy');
  }
}

/* ---------- habilidades que cuestan menos: Power Artifact, Training Grounds, Zirda (CR 118.7a, 601.2f) ---------- */
registrarLinea('rebajaHab', /^(?:(enchanted|equipped) \w+'s activated abilities|activated abilities of (.+?)|(equip|cycling) abilities you activate|(abilities you activate that aren't mana abilities)) cost \{(\d+)\} less to activate\.( This effect can't reduce the mana in that cost to less than one mana\.)?$/i,
  { si: m => { const F0 = m[2] && filtroPlural(m[2]); return !m[2] || (F0.zona === 'bf' && filtroEntendido(F0)); } });
/** «This ability costs {1} less to activate for each legendary creature you control.» */
const RE_REBAJA_PROPIA = /\s*This ability costs \{(\d+)\} less to activate for each ((?:(?! where |, ).)+? you control)\./i;
const rebajaPropia = efecto => { const m = String(efecto || '').match(RE_REBAJA_PROPIA), F0 = m && leerFiltro(m[2]); return m && filtroEntendido(F0) ? { n: +m[1], F0, texto: m[0] } : null; };
/** Las rebajas de una habilidad de q: [{ fuente, n, piso }]. piso: no puede bajar de un maná. */
function rebajasDeHabilidad(p, q, h) {
  const out = [], enMesa = q && q.id != null && buscarPerm(q.id) === q, propia = rebajaPropia(h.efecto);
  for (const src of [...S.bf.you, ...S.bf.opp]) {
    if (!lineaViva(src, 'rebajaHab')) continue;
    for (const m of lineasDe(src.card, 'rebajaHab')) {
      const vale = m[1] ? enMesa && src.adj === q.id : m[2] ? enMesa && cumpleFiltroPerm(q, filtroPlural(m[2]), src.ctrl)
        : m[3] ? p === src.ctrl && (/^cycling$/i.test(m[3]) ? !!h.ciclo : /^equip\b/i.test(h.texto || '')) : p === src.ctrl && h.tipo !== 'mana';
      if (vale) out.push({ fuente: src.name, n: +m[5], piso: !!m[6] });
    }
  }
  if (propia && q) { const n = cadaUno({ ctrl: p, srcPerm: q.id }, propia.F0).length; if (n) out.push({ fuente: 'su propio texto', n: n * propia.n, piso: false }); }
  return out;
}
/** Lo que se paga de verdad: { entero, coste, rebajas: [{ fuente, n }] }. Primero las que tienen piso: así bajan más, y tú eliges el orden (CR 601.2f). */
function costeDeHabilidad(p, q, h, mana) {
  let coste = mana; const usadas = [];
  if (S.bf && genericoDe(mana)) for (const r of rebajasDeHabilidad(p, q, h || {}).sort((a, b) => b.piso - a.piso)) {
    const gen = genericoDe(coste), total = gen + (coste.match(/\{[^}\d][^}]*\}/g) || []).length, n = Math.min(r.n, gen, r.piso ? Math.max(0, total - 1) : gen);
    if (n) { coste = costeRebajado(coste, n); usadas.push({ fuente: r.fuente, n }); }
  }
  return { entero: mana, coste, rebajas: usadas };
}
const textoRebajas = r => r.rebajas.map(x => `${x.fuente} −{${x.n}}`).join(', ');
/** Para la hoja de la carta: «Cuesta {1} en vez de {3}: Power Artifact −{2}». '' si no hay rebaja. */
function rebajaHabEnTexto(p, q, h) {
  const c = partesDeCoste(q, h).find(x => x.clase === 'mana'), r = c && costeDeHabilidad(p, q, h, c.mana);
  return r && r.rebajas.length ? `Cuesta ${r.coste} en vez de ${r.entero}: ${textoRebajas(r)}` : '';
}
/** Cobra el maná de una habilidad activada, ya rebajado (también las del cementerio y el ciclo). */
function pagarManaHabilidad(p, q, h, mana, e, card) {
  const r = costeDeHabilidad(p, q, h, mana);
  if (r.rebajas.length && e.lvl !== 'err') e.findings.push(F('ok', `Pagas ${r.coste} en vez de ${r.entero}: ${textoRebajas(r)}`, '601.2f', 'La rebaja solo baja la parte genérica (el número), nunca los símbolos de color.'));
  return pagarMana(p, r.coste, e, card, 'habilidad');
}

const TIPO_SAC_ES = { land: 'tierra', creature: 'criatura', artifact: 'artefacto', enchantment: 'encantamiento', permanent: 'permanente', token: 'ficha' };
const PALABRAS_SAC = /^(land|creature|artifact|enchantment|planeswalker|permanent|token|legendary|basic|snow|colorless|multicolored|monocolored|white|blue|black|red|green|non\w+)$/;
/** Subtipos que existen en las cartas («food», «eldrazi», «locus»…), para saber si «Sacrifice a Food» se entiende. */
let SUBTIPOS = null;
const esSubtipo = w => { if (!SUBTIPOS || !SUBTIPOS.size) SUBTIPOS = new Set((DB.cards || []).flatMap(c => subtiposDe(c).map(s => s.toLowerCase())).concat(['food', 'treasure', 'clue', 'blood', 'map', 'powerstone', 'junk'])); return SUBTIPOS.has(w); };
/** Una palabra del filtro en singular, o null si no se conoce. */
const palabraSac = w => [w.replace(/ves$/, 'f'), w.replace(/ies$/, 'y'), w, w.replace(/s$/, '')].find(x => PALABRAS_SAC.test(x) || esSubtipo(x)) || null;
/** «two other creatures» → { n: 2, tipo: 'creature', otra: true }; null si el filtro no se entiende entero. */
function leerSacrificio(que) {
  const m = que.toLowerCase().match(/^(another|a|an|one|two|three|four|five|\d+) (other )?([a-z ,-]+)$/);
  if (!m) return null;
  const alternativas = m[3].split(/,? or (?:an? )?|, (?:an? )?/).map(a => a.trim().split(' ').map(palabraSac));
  if (alternativas.flat().some(w => !w)) return null;
  const cosa = alternativas[alternativas.length - 1].slice(-1)[0];
  alternativas.forEach(ws => { if (ws.every(w => RE_SOLO_ADJETIVO.test(w)) && !RE_SOLO_ADJETIVO.test(cosa)) ws.push(cosa); });   // «white or blue creatures»: criaturas las dos (dinamicas.js)
  return { n: m[1] === 'another' ? 1 : NUMW[m[1]] || +m[1] || 1, tipo: alternativas.map(a => a.join(' ')).join(' or '), ...(m[1] === 'another' || m[2] ? { otra: true } : {}) };
}
/** ¿Ese texto habla de la misma carta? «this artifact», «it», su nombre o el corto («Rasputin», CR 201.5). */
const esElMismo = (que, q) => nombraA(que, (q && ((q.card && q.card.n) || q.name)) || '');
const sirveParaSacrificar = (x, p, sac, fuente = null) => !!x && x.ctrl === p && !(sac.otra && x === fuente)
  && sac.tipo.split(' or ').some(a => a.split(' ').every(w => w === 'permanent' || (w === 'token' ? !!x.token : descriptorVivo(x, w))));
const candidatosSacrificio = (p, sac, fuente = null) => (S.bf[p] || []).filter(x => sirveParaSacrificar(x, p, sac, fuente));
const tipoSacES = sac => sac.tipo.split(' or ').map(t => TIPO_SAC_ES[t] || t.charAt(0).toUpperCase() + t.slice(1)).join(' o ');
const textoSacrificio = sac => `${sac.n === 1 ? 'un permanente' : sac.n + ' permanentes'} de tipo ${tipoSacES(sac)}`;
/* «Tap two untapped artifacts you control»: se elige como el sacrificio. La fuente no sirve si su coste ya la gira ({T}). */
const candidatosGirar = (p, c, fuente = null, h = null) => candidatosSacrificio(p, c, fuente).filter(x => !x.tapped && !(x === fuente && /\{T\}/.test((h && h.coste) || '')));
const deContadores = c => `${c.n === 1 ? 'un contador' : c.n + ' contadores'} de ${c.tipo}`;
const energiaDe = p => (S.contJug && S.contJug[p] && S.contJug[p].energy) || 0;

/**
 * Las clases de coste, en el orden en que se pagan. Cada una:
 *   leer(texto, q)  → sus datos si el trozo de coste es de esta clase; null si no.
 *   falta(c)        → por qué no se puede pagar (hallazgo) o null.
 *   pagar(c)        → lo paga y lo anota en c.f.
 *   aviso(c, veces) → qué te va a pasar, para mostrarlo antes de activar ('' si no hace falta).
 *   alFinal         → se paga después de preparar el efecto, porque la fuente deja la mesa.
 * c trae los datos leídos más { p, q (la fuente), h (la habilidad), e (la entrada), f (sus hallazgos), texto }.
 */
const CLASES_COSTE = [
  { id: 'lealtad', leer: () => null,   // la marca partesDeCoste(): el coste es la habilidad entera
    falta: c => faltaLealtad(c.q, c.h), pagar: c => pagarLealtad(c.q, c.h, c.e) },
  { id: 'contador',   // Tendo Ice Bridge
    leer: (t, q) => { const m = t.match(/^remove (a|an|one|two|three|four|five|\d+) ([\w+/-]+) counters? from (.+)$/i); return m && esElMismo(m[3], q) ? { n: cantidadEn(m[1]), tipo: contadorDe(m[2]) } : null; },
    falta: c => { const tiene = contadoresDe(c.q)[c.tipo] || 0; return tiene >= c.n ? null : F('err', `${c.q.name} no tiene ${deContadores(c)} para quitar (tiene ${tiene})`, '602.2b', 'Quitar el contador es parte del coste: si no puedes pagarlo entero, no puedes activar la habilidad (CR 118.3).'); },
    pagar: c => { const queda = cambiarContadores(c.q, c.tipo, -c.n).ahora; c.f.push(F('ok', `Quitas ${deContadores(c)} de ${c.q.name} (le ${queda === 1 ? 'queda 1' : `quedan ${queda}`})`, '602.2b')); },
    aviso: c => `${quienPaga(c.p, 'Quitas', 'Quita')} ${deContadores(c)}` },
  { id: 'ponerContador',   // Devoted Druid. Se paga aunque otra carta haga que no se ponga ninguno (Vizier of Remedies)
    leer: (t, q) => { const m = t.match(/^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on (.+)$/i); return m && esElMismo(m[3], q) ? { n: cantidadEn(m[1]), tipo: contadorDe(m[2]) } : null; },
    falta: c => { const x = impideContador(c.q, c.tipo); return x ? F('err', `${x.name} impide poner ese contador en ${c.q.name}: no puedes pagar el coste`, '118.3') : null; },   // lanzar.js
    pagar: c => { const ev = cambiarContadores(c.q, c.tipo, c.n); c.f.push(...conMensaje(ev, F('ok', ev.d ? `Pones ${deContadores({ ...c, n: ev.d })} en ${c.q.name}: es parte del coste (lleva ${ev.ahora})` : `El coste queda pagado sin poner contadores en ${c.q.name}`, '602.2b'))); disparar(ev); },
    aviso: c => `${quienPaga(c.p, 'Pones', 'Pone')} ${deContadores(c)}` },
  { id: 'mana',
    leer: t => { const m = t.match(/^(?:waterbend )?((?:\{[^}]+\})+)$/i); return m && !/\{([TQE]|TK)\}/.test(m[1]) ? { mana: m[1] } : null; },
    falta: () => null,   // la reserva la anota la persona: si no alcanza se avisa, no se prohíbe
    pagar: c => pagarManaHabilidad(c.p, c.q, c.h, c.mana, c.e, c.q && c.q.card),
    aviso: (c, veces) => `${quienPaga(c.p, 'Pagas', 'Paga')} ${costeDeHabilidad(c.p, c.q, c.h, c.mana).coste.repeat(veces)}` },
  { id: 'vida',
    leer: t => { const m = t.match(/^pay (\d+) life$/i); return m ? { n: +m[1] } : null; },
    falta: c => faltaVida(c.p, c.n), pagar: c => pagarVida(c.p, c.n, c.f),
    aviso: (c, veces) => `${quienPaga(c.p, 'Pagas', 'Paga')} ${c.n * veces} de vida: ${S.life[c.p]} → ${S.life[c.p] - c.n * veces}` },
  { id: 'energia',
    leer: t => { const m = t.match(/^pay (?:(\w+) )?((?:\{E\})+)$/i); return m ? { n: m[1] ? NUMW[m[1].toLowerCase()] || +m[1] || 1 : m[2].length / 3 } : null; },
    falta: c => (energiaDe(c.p) >= c.n ? null : F('err', `${quien(c.p, 'Necesitas', 'necesita')} ${c.n} de energía y ${c.p === 'you' ? 'tienes' : 'tiene'} ${energiaDe(c.p)}`, '107.14', 'La energía se anota tocando el nombre del jugador en la mesa.')),
    pagar: c => { const antes = energiaDe(c.p); contJug(c.p).energy = antes - c.n; if (antes === c.n) delete contJug(c.p).energy; c.f.push(F('ok', `${quien(c.p, 'Pagas', 'paga')} ${c.n} de energía: ${antes} → ${antes - c.n}`, '107.14')); },
    aviso: (c, veces) => `${quienPaga(c.p, 'Pagas', 'Paga')} ${c.n * veces} de energía` },
  { id: 'girar',
    leer: t => (t === '{T}' ? {} : null),
    falta: c => (c.q.tapped ? F('err', `${c.q.name} ya está girado`, '107.5', 'El símbolo {T} exige que el permanente esté enderezado.') : faltaPorMareo(c.q, '{T}')),
    pagar: c => { c.q.tapped = true; } },
  { id: 'enderezar',
    leer: t => (t === '{Q}' ? {} : null),
    falta: c => (c.q.tapped ? faltaPorMareo(c.q, '{Q}') : F('err', `${c.q.name} no está girado: {Q} pide enderezarlo`, '107.6')),
    pagar: c => { enderezarPerm(c.q); c.f.push(F('ok', `Enderezas ${c.q.name}: es el coste`, '107.6')); } },
  { id: 'girarOtros',   // Earthcraft, Heritage Druid: se elige en c.h.girados (ids). No es {T}: sirven las que tienen mareo (CR 302.6)
    leer: t => { const m = t.match(/^tap (.*\buntapped .+?) you control$/i); return m ? leerSacrificio(m[1].replace(/\buntapped /i, '').replace(/\band\/or\b/g, 'or')) : null; },
    falta: c => {
      const ids = [...new Set(c.h.girados || [])], hay = candidatosGirar(c.p, c, c.q, c.h);
      if (ids.length === c.n && ids.every(i => hay.includes(buscarPerm(i)))) return null;
      return F('err', `Hay que girar ${textoSacrificio(c)}${hay.length < c.n ? ' y no tienes tantos enderezados' : ': elige cuál'}`, '602.2b', 'Girar esas cartas es parte del coste. Como no es el símbolo {T}, puedes girar criaturas con mareo de invocación.');
    },
    pagar: c => { const qs = [...new Set(c.h.girados)].map(buscarPerm); qs.forEach(x => { x.tapped = true; }); c.f.push(F('ok', `Giras ${qs.map(x => x.name).join(', ')}: es parte del coste`, '602.2b')); } },
  { id: 'sacrificar', alFinal: true,   // se elige en c.h.sacrificados (ids) salvo que se sacrifique a sí misma
    leer: (t, q) => { const m = t.match(/^sacrifice (.+)$/i); return !m ? null : esElMismo(m[1], q) ? { propio: true } : leerSacrificio(m[1]); },
    falta: c => {
      if (c.propio) return null;
      const ids = [...new Set(c.h.sacrificados || [])];
      if (ids.length === c.n && ids.every(i => sirveParaSacrificar(buscarPerm(i), c.p, c, c.q))) return null;
      return F('err', `Hay que sacrificar ${textoSacrificio(c)}${candidatosSacrificio(c.p, c, c.q).length < c.n ? ' y no tienes' : ': elige cuál'}`, '602.2b', 'Sacrificar es parte del coste: se elige y se hace al activarla.');
    },
    pagar: c => {
      const qs = c.propio ? [c.q] : [...new Set(c.h.sacrificados)].map(buscarPerm);
      c.f.push(F('ok', `Sacrificas ${qs.map(x => x.name).join(', ')}: es parte del coste`, '602.2b', 'Se sacrifica al activar, no al resolver: aunque contrarresten la habilidad, no vuelve.'));
      c.e.destacar = true;
      qs.forEach(x => moverPermanente(x.id, 'gy'));
    },
    aviso: c => (c.propio ? 'Se sacrifica al activarla (CR 602.2b)' : '') },
  { id: 'irse', alFinal: true,   // «Exile this artifact», «Return this land to its owner's hand»
    leer: (t, q) => { let m = t.match(/^exile (.+)$/i); if (m && esElMismo(m[1], q)) return { a: 'ex' }; m = t.match(/^return (.+) to its owner's hand$/i); return m && esElMismo(m[1], q) ? { a: 'hand' } : null; },
    falta: () => null,
    pagar: c => { c.f.push(F('ok', `${c.a === 'ex' ? 'Exilias' : 'Devuelves a la mano'} ${c.q.name}: es parte del coste`, '602.2b', 'Ocurre al activar, no al resolver.')); c.e.destacar = true; moverPermanente(c.q.id, c.a); },
    aviso: c => (c.a === 'ex' ? 'Se exilia al activarla (CR 602.2b)' : 'Vuelve a la mano al activarla (CR 602.2b)') },
  { id: 'otro',   // lo que Playmat todavía no sabe cobrar: nunca en silencio
    leer: () => ({}), falta: () => null,
    pagar: c => { c.f.push(F('warn', `El coste también pide «${c.texto}»: hazlo a mano`, '602.2b', 'Playmat no sabe cobrar esta parte. Si no puedes pagarla, no puedes activar la habilidad: usa Deshacer.')); },
    aviso: c => `También pide «${c.texto}»: hazlo a mano` },
];
const quienPaga = (p, tu, otro) => (p === 'you' ? tu : otro);
/** Mareo de invocación: esta criatura no puede pagar {T} ni {Q} (CR 302.6). */
const faltaPorMareo = (q, simbolo) => (conMareo(q) ? F('err', `${q.name} tiene mareo de invocación: no puede pagar costes con ${simbolo}`, '302.6', 'Debe haber estado bajo tu control desde el inicio de tu turno, salvo Prisa. También vale para sus habilidades de maná.') : null);
/** Separa un coste en trozos: «{2}, {T}, Sacrifice a land» → ['{2}', '{T}', 'Sacrifice a land']. */
function trozosDeCoste(coste) {
  const out = [];
  for (const t of String(coste || '').split(/,\s*(?=[A-Z{])|\s+and\s+(?=(?:sacrifice|remove|discard|exile|return|tap|pay) )/).map(s => s.trim()).filter(Boolean)) {
    if (!/^(\{[^}]+\})+$/.test(t)) { out.push(t); continue; }
    const giros = t.match(/\{[TQ]\}/g) || [], resto = t.replace(/\{[TQ]\}/g, '');
    if (resto) out.push(resto);
    out.push(...giros);
  }
  return out;
}
/** El coste de una habilidad de q, parte por parte y en el orden en que se paga: [{ clase, texto, …datos }]. */
function partesDeCoste(q, h) {
  if (!h) return [];
  if (h.tipo === 'loyalty') return [{ clase: 'lealtad', texto: h.coste }];
  const partes = trozosDeCoste(h.coste).map(texto => {
    for (const k of CLASES_COSTE) { const d = k.leer(texto, q); if (d) return { clase: k.id, texto, ...d }; }
    return null;
  });
  const orden = CLASES_COSTE.map(k => k.id);
  return partes.sort((a, b) => orden.indexOf(a.clase) - orden.indexOf(b.clase));
}
const claseCoste = id => CLASES_COSTE.find(k => k.id === id);
/** Lo primero que impide pagar el coste, o null. No cambia nada. */
function faltaCoste(p, q, h) {
  for (const c of partesDeCoste(q, h)) { const f = claseCoste(c.clase).falta({ ...c, p, q, h }); if (f) return f; }
  return null;
}
/** Paga el coste y lo anota en la entrada. alFinal: solo lo que saca a la fuente (u otras cartas) de la mesa. */
function pagarCoste(p, q, h, e, alFinal = false) {
  const n0 = e.findings.length;
  for (const c of partesDeCoste(q, h)) { const k = claseCoste(c.clase); if (!!k.alFinal === alFinal) k.pagar({ ...c, p, q, h, e, f: e.findings }); }
  subirNivel(e, n0);
}
/** Qué sacrifica el coste: { propio }, { n, tipo, otra } (se elige) o null. */
const sacrificioDe = (q, h) => partesDeCoste(q, h).find(c => c.clase === 'sacrificar') || null;
/** Las partes del coste que se eligen entre tus permanentes: en qué dato de la habilidad van, quiénes sirven y cómo se dice. */
const COSTE_SE_ELIGE = {
  girarOtros: { campo: 'girados', sirven: candidatosGirar, verbo: 'Girar', pregunta: '¿qué giras?', nada: 'No tienes suficientes enderezados para girar' },
  sacrificar: { campo: 'sacrificados', sirven: candidatosSacrificio, verbo: 'Sacrificar', pregunta: '¿qué sacrificas?', nada: 'No tienes qué sacrificar' },
};
/** La primera parte del coste que falta elegir: { c, campo, hay (los que sirven), … } o null. */
function costePorElegir(p, q, h) {
  for (const c of partesDeCoste(q, h)) { const x = COSTE_SE_ELIGE[c.clase]; if (x && !c.propio && !(h[x.campo] || []).length) return { ...x, c, hay: x.sirven(p, c, q, h) }; }
  return null;
}
/** Lo que le pasa a la carta al pagar («Se sacrifica al activarla») y lo que hay que hacer a mano. '' si nada. */
const avisoAlActivar = (q, h) => partesDeCoste(q, h).filter(c => ['sacrificar', 'irse', 'otro'].includes(c.clase)).map(c => claseCoste(c.clase).aviso(c)).filter(Boolean).join(' · ');
/**
 * Lo que pasa además de agregar el maná: «Pagas 1 de vida: 40 → 39», «Recibes 1 de daño: 40 → 39»… Vale para cualquier
 * color que se elija, así que la hoja lo repite en cada opción. veces: cuántas se giran a la vez.
 */
function consecuenciasDeMana(p, h, veces = 1, q = null) {
  const partes = partesDeCoste(q, h).filter(c => !['sacrificar', 'girarOtros', 'irse', 'otro'].includes(c.clase));
  const r = partes.map(c => { const k = claseCoste(c.clase); return k.aviso ? k.aviso({ ...c, p, q, h }, veces) : ''; }).filter(Boolean);
  const pagada = partes.filter(c => c.clase === 'vida').reduce((s, c) => s + c.n * veces, 0), vida = S.life[p] - pagada;
  const dano = String((h && h.efecto) || '').match(/deals (\d+) damage to you/i);
  if (dano) r.push(`${quienPaga(p, 'Recibes', 'Recibe')} ${dano[1] * veces} de daño: ${vida} → ${vida - dano[1] * veces}`);
  return r;
}
