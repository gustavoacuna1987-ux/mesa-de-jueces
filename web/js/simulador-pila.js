/* =========================================================================
   BANCO DE PRUEBAS DE LA PILA
   Arma un tablero, lanza un hechizo, reordena los disparos y mide el impacto.
   El simulador corre sobre una copia del estado, así puede evaluar cientos
   de órdenes sin tocar el escenario que tengas abierto.
   ========================================================================= */

const PZ = {
  perms: [],          // permanentes en juego (nombres)
  spell: '',          // hechizo que se lanza
  seats: 4, life: 40,
  mana: 2,            // maná incoloro que queda en la reserva después de pagar el hechizo (para los «you may pay»)
  pila: [],           // disparos, ordenados como se muestran: [0] resuelve PRIMERO
  spellObj: null,
  res: null,          // resultado del orden actual
  guardA: null, guardB: null,
  tab: 'rank',
  playIdx: 0, playTimer: null,
};

/* ---------- instantánea / restauración del estado global ---------- */
/** Las listas de una zona, jugador por jugador (en los combos, los oponentes 2 y 3 también tienen). */
const copiaZona = z => Object.fromEntries(Object.entries({ you: [], opp: [], ...(S[z] || {}) }).map(([p, l]) => [p, [...l]]));
function snapS() {
  return {
    bf: { you: S.bf.you.map(q => ({ ...q })), opp: S.bf.opp.map(q => ({ ...q })) },
    hand: copiaZona('hand'), gy: copiaZona('gy'), ex: copiaZona('ex'), lib: copiaZona('lib'),
    partida: S.partida ? JSON.parse(JSON.stringify(S.partida)) : null,
    cmdCast: { ...S.cmdCast }, cmdDmg: { ...S.cmdDmg }, cmdTaken: { ...S.cmdTaken }, commander: { ...S.commander },
    stack: S.stack.map(o => ({ ...o })), pend: (S.pend || []).map(d => ({ ...d })), lanzados: (S.lanzados || []).slice(), gratis: (S.gratis || []).map(g => ({ ...g })), hastaFin: (S.hastaFin || []).map(x => ({ ...x })), alFinal: (S.alFinal || []).slice(), noBloquean: S.noBloquean ? { ...S.noBloquean } : null, controlHastaFin: (S.controlHastaFin || []).map(x => ({ ...x })), controlJugador: S.controlJugador ? { ...S.controlJugador } : null, bocaAbajo: (S.bocaAbajo || []).map(x => ({ ...x })), rebajaSig: S.rebajaSig ? { ...S.rebajaSig } : null,
    espera: (S.espera || []).slice(), vidaTurno: S.vidaTurno || null, robosTurno: S.robosTurno || null, fin: S.fin || null, vacias: { ...(S.vacias || {}) },
    log: S.log, tally: JSON.parse(JSON.stringify(S.tally)),
    life: { ...S.life }, lands: { ...S.lands }, loyalty: { ...S.loyalty }, pool: { ...S.pool }, poolR: { you: ((S.poolR || {}).you || []).map(r => ({ ...r })), opp: ((S.poolR || {}).opp || []).map(r => ({ ...r })) },
    marcas: { you: ((S.marcas || {}).you || []).map(r => ({ ...r })), opp: ((S.marcas || {}).opp || []).map(r => ({ ...r })) },
    turn: S.turn, active: S.active, step: S.step, priority: S.priority, passes: S.passes,
    seats: S.seats, autoTriggers: S.autoTriggers, fmt: S.fmt, audit: S.audit,
  };
}
function restoreS(s) { Object.assign(S, s); }

/* ---------- montar el tablero de prueba dentro de S ---------- */
function montar() {
  S.bf = { you: [], opp: [] };
  S.hand = { you: [], opp: [] };
  S.gy = { you: [], opp: [] };
  S.ex = { you: [], opp: [] };
  S.lib = { you: [], opp: [] }; S.partida = null;   // el análisis no roba cartas de la partida
  S.stack = []; S.log = []; S.loyalty = {};
  S.seats = PZ.seats; S.autoTriggers = true; S.audit = [];
  S.turn = 1; S.active = 'you'; S.step = 3; S.priority = 'you'; S.passes = 0;
  for (const s of ['you', 'opp', 'opp2', 'opp3']) S.life[s] = PZ.life;
  S.pool.you = 'C'.repeat(80);
  resetTally();
  for (const n of PZ.perms) {
    const c = cardByName(n);
    S.bf.you.push({ id: uid++, name: c ? c.n : n, card: c, ctrl: 'you', tapped: false, sick: false });
  }
}

/** Genera los disparos que produce lanzar el hechizo, sin resolver nada. */
function construirPila() {
  const bak = snapS();
  try {
    montar();
    const c = cardByName(PZ.spell);
    if (!c) return { error: `No encuentro la carta "${PZ.spell}"` };
    S.hand.you.push(c.n);
    actCast('you', c.n, {});
    const spell = S.stack.find(o => o.kind === 'spell');
    const trigs = S.stack.filter(o => o.kind === 'trigger');
    // se muestran de arriba (resuelve primero) hacia abajo
    const pila = trigs.slice().reverse().map((o, i) => ({
      uid: 'T' + i, fuente: o.card ? o.card.n : '—', nombre: o.name,
      cond: o.name.split(' — ')[1] || o.name, efecto: o.effect || '',
      optional: !!o.optional, cost: o.cost || '', pay: !!o.optional, copy: o.copy || null, copyAbil: !!o.copyAbil,
      firma: (o.card ? o.card.n : '') + '|' + (o.effect || ''),
    }));
    return { spell: { nombre: spell.name, card: c }, pila };
  } finally { restoreS(bak); }
}

/* =========================================================================
   SIMULADOR
   ========================================================================= */
/**
 * Simula la cadena con el orden pedido. mana: maná que queda en la reserva tras pagar el hechizo.
 * Los disparos originales se pagan según su casilla; las copias que salen durante la cadena se pagan
 * mientras alcance el maná (con eso se llega al máximo posible: comprobado contra una búsqueda completa).
 */
function simular(pila, mana, maxPasos = 8000, conTraza = false) {
  const bak = snapS();
  try {
    montar();
    const c = cardByName(PZ.spell);
    S.hand.you.push(c.n);
    actCast('you', c.n, {});
    const spell = S.stack.filter(o => o.kind === 'spell');
    const trigs = S.stack.filter(o => o.kind === 'trigger');
    // reconstruir la pila en el orden pedido: pila[0] debe quedar en el TOPE
    const porFirma = new Map();
    for (const o of trigs) {
      const f = (o.card ? o.card.n : '') + '|' + (o.effect || '');
      if (!porFirma.has(f)) porFirma.set(f, []);
      porFirma.get(f).push(o);
    }
    const orden = [];
    for (const it of pila) {
      const lista = porFirma.get(it.firma);
      if (!lista || !lista.length) continue;
      const o = lista.shift();
      o.pay = !!it.pay;
      orden.push(o);
    }
    S.stack = [...spell, ...orden.slice().reverse()];
    S.pool.you = 'C'.repeat(Math.max(0, mana | 0));

    let pagos = 0, pasos = 0, truncado = false;
    const traza = [];
    while (S.stack.length) {
      if (pasos++ > maxPasos) { truncado = true; break; }
      const top = S.stack[S.stack.length - 1];
      const nombre = top.name, tipo = top.kind, esCopia = !!top.isCopy;
      const dmgAntes = S.tally.dmg.opp || 0;
      const frAntes = S.bf.you.length;
      const reservaAntes = (S.pool.you || '').length;
      S.passes = passesNeeded();
      actResolve();
      const pagoAhora = (S.pool.you || '').length < reservaAntes;
      if (pagoAhora) pagos++;
      if (conTraza) traza.push({
        n: pasos, nombre, tipo, esCopia, pago: pagoAhora,
        pila: S.stack.length, dmg: S.tally.dmg.opp || 0,
        nuevos: S.bf.you.length - frAntes, delta: (S.tally.dmg.opp || 0) - dmgAntes,
        campo: S.bf.you.length,
      });
    }
    const conteo = new Map();
    for (const q of S.bf.you) {
      const k = q.name + (q.token && !/\(ficha\)/.test(q.name) ? ' (ficha)' : '');
      conteo.set(k, (conteo.get(k) || 0) + 1);
    }
    const aud = S.audit || [];
    return {
      audit: aud,
      dmgBase: aud.reduce((a, x) => a + x.dmgBase, 0),
      dmgExtra: aud.reduce((a, x) => a + x.dmgExtra, 0),
      dmg: S.tally.dmg.opp || 0, tally: JSON.parse(JSON.stringify(S.tally)),
      campo: [...conteo].sort((a, b) => b[1] - a[1]),
      total: S.bf.you.length, pasos, truncado,
      pagos, mana: Math.max(0, mana | 0) - (S.pool.you || '').length, sobra: (S.pool.you || '').length,
      vidas: PZ.life - (S.tally.dmg.opp || 0),
      traza,
    };
  } finally { S.audit = null; restoreS(bak); }
}

/* ---------- permutaciones distintas de la multiset de disparos ---------- */
function permutacionesDistintas(pila, tope = 400) {
  const firmas = [...new Set(pila.map(p => p.firma))];
  const cuenta = firmas.map(f => pila.filter(p => p.firma === f).length);
  const out = [];
  const actual = [];
  (function rec() {
    if (out.length >= tope) return;
    if (actual.length === pila.length) { out.push([...actual]); return; }
    for (let i = 0; i < firmas.length; i++) {
      if (cuenta[i] === 0) continue;
      cuenta[i]--; actual.push(firmas[i]);
      rec();
      actual.pop(); cuenta[i]++;
      if (out.length >= tope) return;
    }
  })();
  // convertir firmas -> objetos concretos conservando los toggles de pago por firma
  return out.map(seq => {
    const pool = new Map();
    for (const p of pila) { if (!pool.has(p.firma)) pool.set(p.firma, []); pool.get(p.firma).push(p); }
    return seq.map(f => ({ ...pool.get(f).shift() }));
  });
}
