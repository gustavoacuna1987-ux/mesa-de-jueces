/* =========================================================================
   ESTADO DE LA MESA — lo que la mesa visual necesita además del motor:
   mover cartas entre zonas, girar, leer habilidades activadas, probar una
   jugada sin hacerla (para mostrar qué se puede ahora), deshacer y guardar.
   ========================================================================= */

const ZONAS = { bf: 'el campo de batalla', hand: 'la mano', gy: 'el cementerio', ex: 'el exilio', arriba: 'arriba de la biblioteca', fondo: 'el fondo de la biblioteca' };
const buscarPerm = id => [...S.bf.you, ...S.bf.opp].find(x => x.id === +id) || null;
const dueñoDe = q => (S.bf.you.includes(q) ? 'you' : 'opp');

/* ---------- acciones manuales (ajustes del tablero) ---------- */
function agregarAlCampo(p, nombre, { sick = false } = {}) {
  const c = cardByName(nombre);
  const q = { id: uid++, name: c ? c.n : nombre, card: c, ctrl: p, tapped: false, sick };
  if (typeof entraGirada === 'function' && entraGirada(c)) q.tapped = true;   // «This land enters tapped» (CR 614.1c)
  if (typeof contadoresIniciales === 'function') contadoresIniciales(q);    // lealtad del planeswalker (CR 306.5b)
  if (typeof contadoresAlEntrar === 'function') contadoresAlEntrar(q);    // «enters with a charge counter» (lanzar.js)
  if (typeof contadoresPorExilio === 'function') contadoresPorExilio(q);    // Ulamog, the Defiler (cascada.js)
  S.bf[p].push(q);
  if (typeof contadoresPorSed === 'function') contadoresPorSed(q);    // sed de sangre (lanzar.js): ya en el campo, para ver lo que le dan otras
  return q;
}
function agregarAMano(p, nombre) {
  const c = cardByName(nombre);
  S.hand[p].push(c ? c.n : nombre);
}
function girar(id, valor) {
  const q = buscarPerm(id); if (!q) return;
  q.tapped = valor === undefined ? !q.tapped : !!valor;
}

/** Saca un permanente del campo y lo lleva a otra zona. Muere = va al cementerio (CR 700.4). */
function moverPermanente(id, destino) {
  const q = buscarPerm(id);
  if (!q) return null;
  const p = q.ctrl, own = q.dueno || p;   // a las zonas de su dueño (CR 400.3, 108.3)
  S.bf[p] = S.bf[p].filter(x => x !== q);
  const f = [];
  if (own !== p) f.push(F('note', `${q.name} es de ${pname(own)}: va a sus zonas, no a las de quien la controlaba`, '400.3'));
  if (q.token) {
    f.push(F('note', `${q.name} es una ficha: al dejar el campo deja de existir`, '111.7', 'Puede llegar a otra zona un instante (y disparar «muere»), pero luego desaparece como acción basada en estado (CR 704.5d).'));
  } else if (destino === 'hand') S.hand[own].push(q.name);
  else if (destino === 'gy') S.gy[own].push(q.name);
  else if (destino === 'ex') S.ex[own].push(q.name);
  else if (destino === 'arriba') S.lib[own].unshift(q.name);
  else if (destino === 'fondo') S.lib[own].push(q.name);
  if (destino === 'gy') f.unshift(F('ok', `${q.name} va al cementerio desde el campo: «muere» si es criatura`, '700.4', 'Los disparos de «cuando muere» miran hacia atrás: ven el permanente como era justo antes de irse (CR 603.10a).'));
  else f.unshift(F('ok', `${q.name} va a ${ZONAS[destino]}`, '400.7', 'Al cambiar de zona es un objeto nuevo, sin relación con el anterior.'));
  const verbo = destino === 'gy' ? 'muere / va al cementerio' : destino === 'hand' ? 'vuelve a la mano' : destino === 'ex' ? 'se exilia' : 'va a ' + ZONAS[destino];
  if (typeof soltarAdjuntos === 'function') f.push(...soltarAdjuntos(q));   // sus auras y equipos (caracteristicas.js)
  if (q.adj) q.adj = null;
  const e = push(`${q.name} ${verbo}`, 'ok', f);
  if (destino === 'gy') fireTriggers({ type: 'dies', perm: q, ctrl: p }, null);
  if (q.vuelveCon && typeof alDejarElCampo === 'function') alDejarElCampo(q);   // ficha del +1 de Ugin (cascada.js)
  return e;
}
/** Saca una carta de la mano a otra zona (descartar, exiliar) o al campo sin lanzarla. */
function moverDeMano(p, nombre, destino) {
  const i = S.hand[p].findIndex(x => norm(x) === norm(nombre));
  if (i < 0) return null;
  S.hand[p].splice(i, 1);
  if (destino === 'bf') {
    const q = agregarAlCampo(p, nombre, { sick: true });
    const e = push(`${q.name} se pone en el campo sin lanzarse`, 'note', [
      F('note', 'Ponerla en el campo no es lanzarla', '601.1', 'No dispara «cuando lanzas» y no se puede contrarrestar, pero sí dispara «cuando entra».'),
    ]);
    fireTriggers({ type: 'etb', perm: q, ctrl: p }, null);
    return e;
  }
  if (destino === 'arriba' || destino === 'fondo') {
    if (destino === 'arriba') S.lib[p].unshift(nombre); else S.lib[p].push(nombre);
    return push(`${pname(p)} pone ${p === 'you' ? nombre : 'una carta'} ${destino === 'arriba' ? 'arriba' : 'al fondo'} de su biblioteca`, 'ok', [F('ok', `La carta va a ${ZONAS[destino]}`, '400.7')]);
  }
  S[destino][p].push(nombre);
  return push(`${pname(p)} ${destino === 'gy' ? 'descarta' : 'exilia'} ${nombre}`, 'ok', [F('ok', `${nombre} va a ${ZONAS[destino]}`, '400.7')]);
}
/** Devuelve una carta del cementerio o del exilio a la mano o al campo. */
function moverDeZona(p, zona, idx, destino) {
  const nombre = S[zona][p][idx];
  if (nombre == null) return null;
  S[zona][p].splice(idx, 1);
  if (destino === 'bf') {
    const q = agregarAlCampo(p, nombre, { sick: true });
    const e = push(`${q.name} vuelve al campo desde ${ZONAS[zona]}`, 'note', [F('note', 'Entra como un objeto nuevo', '400.7')]);
    fireTriggers({ type: 'etb', perm: q, ctrl: p }, null);
    return e;
  }
  S[destino][p].push(nombre);
  return push(`${nombre}: de ${ZONAS[zona]} a ${ZONAS[destino]}`, 'note', [F('note', 'Cambio de zona manual', '400.7')]);
}
/** Saca un objeto de la pila: contrarrestar (hechizo al cementerio) o quitar un disparo. */
function quitarDeLaPila(id) {
  const i = S.stack.findIndex(o => o.id === +id);
  if (i < 0) return null;
  const [o] = S.stack.splice(i, 1);
  S.passes = 0; S.priority = S.active;
  if (o.kind === 'spell') {
    if (!o.isCopy && o.card) S.gy[o.ctrl].push(o.card.n);
    return push(`Se contrarresta ${o.name}`, 'ok', [
      F('ok', o.isCopy ? 'La copia deja de existir' : `${o.name} va al cementerio de su dueño`, '701.6a', 'Contrarrestar quita el hechizo de la pila; no se resuelve y nada de su texto ocurre.'),
      ...(o.card && /can't be countered/i.test(fullText(o.card)) ? [F('err', `${o.card.n} no puede ser contrarrestado`, '101.2', 'Un «no puede» gana sobre un «puede»: el contrahechizo no lo saca de la pila.')] : []),
    ]);
  }
  return push(`Se contrarresta ${o.name}`, 'ok', [F('ok', 'La habilidad sale de la pila sin resolverse', '701.6b', 'Algunos efectos contrarrestan habilidades (p. ej. Stifle).')]);
}
/** Mueve un objeto de la pila una posición (hacia el tope: +1). */
function moverEnPila(id, delta) {
  const i = S.stack.findIndex(o => o.id === +id), j = i + delta;
  if (i < 0 || j < 0 || j >= S.stack.length) return false;
  [S.stack[i], S.stack[j]] = [S.stack[j], S.stack[i]];
  return true;
}

/* ---------- habilidades activadas leídas del texto ---------- */
/** Plains, Island, Swamp, Mountain y Forest dan su maná por el tipo, aunque el texto venga vacío o entre paréntesis (CR 305.6). */
const MANA_DE_TIPO = [['Plains', 'W'], ['Island', 'U'], ['Swamp', 'B'], ['Mountain', 'R'], ['Forest', 'G']];
function manaPorTipo(card) {
  const tl = String(card.tl || '').split('//')[0];
  if (!/\bLand\b/.test(tl)) return [];
  return MANA_DE_TIPO.filter(([t]) => new RegExp(`\\b${t}\\b`).test(tl))
    .map(([, c]) => ({ coste: '{T}', efecto: `Add {${c}}.`, tipo: 'mana', texto: `{T}: Add {${c}}.`, gira: true }));
}
/** Lista las habilidades «coste: efecto» de una carta, clasificadas como el motor las espera. */
function habilidadesActivadas(card) {
  if (!card) return [];
  const out = manaPorTipo(card);
  const pars = paragraphs(card);
  for (let ip = 0; ip < pars.length; ip++) {
    const par = pars[ip];
    const t = par.replace(/^[A-ZÁÉÍÓÚ][\w' -]{2,24}\s+—\s+/, '');
    if (/^(whenever|when|at the beginning of|as long as|if\b)/i.test(t)) continue;
    const m = t.match(/^((?:[+−\-]?\d+|[+−\-]X|\{[^}]+\}|[^:."]){1,90}?):\s+(.+)$/);
    if (!m) continue;
    const coste = m[1].trim(), efecto = m[2].trim();
    if (/^(choose|equip only|activate only)/i.test(coste)) continue;
    let tipo = 'normal';
    if (/^[+−\-]?(\d+|X)$/.test(coste)) tipo = 'loyalty';
    else if (/^add\b/i.test(efecto) && !/\btarget\b/i.test(efecto)) tipo = 'mana';
    const h = { coste, efecto, tipo, texto: `${coste}: ${efecto}`, gira: /\{T\}/.test(coste) };
    if (typeof RE_ELIGE_MODO !== 'undefined' && RE_ELIGE_MODO.test(efecto)) {   // «Choose one.» + viñetas (dinamicas.js)
      h.modos = [];
      for (let j = ip + 1; j < pars.length && /^[•●▪]/.test(pars[j]); j++) h.modos.push(pars[j].replace(/^[•●▪]\s*/, ''));
      if (!h.modos.length) delete h.modos;
    }
    out.push(h);
  }
  return out;
}
/** Maná fijo que produce una habilidad («Add {C}{C}»). null si es una elección. */
function manaQueAgrega(efecto) {
  const m = efecto.match(/^add ((?:\{[WUBRGC0-9]\})+)\.?$/i);
  if (!m) return null;
  return m[1].replace(/\{(\d+)\}/g, (_, n) => 'C'.repeat(+n)).replace(/[{}]/g, '');
}
/** Activa una habilidad leída del texto: la pone en la pila con su efecto (o agrega el maná). */
/* ---------- contadores de los jugadores (CR 122.1): veneno, energía, experiencia ---------- */
const CONT_JUG = [['poison', 'veneno'], ['energy', 'energía'], ['experience', 'experiencia']];
const nombreContJug = t => (CONT_JUG.find(x => x[0] === t) || [, t])[1];
const contJug = p => { if (!S.contJug) S.contJug = {}; return S.contJug[p] || (S.contJug[p] = {}); };
function cambiarContJug(p, tipo, d) {
  const c = contJug(p), antes = c[tipo] || 0, ahora = Math.max(0, antes + d);
  if (ahora) c[tipo] = ahora; else delete c[tipo];
  const f = [F('ok', `${pname(p)}: ${nombreContJug(tipo)} ${antes} → ${ahora}`, '122.1')];
  if (tipo === 'poison' && ahora >= 10) f.push(F('err', `${pname(p)} tiene ${ahora} contadores de veneno y pierde la partida`, '704.5c'));
  return push(`Contadores de ${pname(p)}`, worst(f), f);
}
/** Aetheric Amplifier: «Double the number of each kind of counter you have.» (CR 701.10e) */
function doblarContJug(o) {
  const c = contJug(o.ctrl), tipos = Object.keys(c).filter(t => c[t] > 0);
  if (!tipos.length) return [F('note', `${pname(o.ctrl)} no tiene contadores: no cambia nada`, '701.10e', 'Los contadores de un jugador (veneno, energía, experiencia) se cambian tocando su nombre en la mesa.')];
  const antes = tipos.map(t => c[t]);
  tipos.forEach(t => { c[t] *= 2; });
  const f = [F('ok', `Se doblan los contadores de ${pname(o.ctrl)}: ${tipos.map((t, i) => `${nombreContJug(t)} ${antes[i]} → ${c[t]}`).join(', ')}`, '701.10e')];
  if ((c.poison || 0) >= 10) f.push(F('err', `${pname(o.ctrl)} tiene ${c.poison} contadores de veneno y pierde la partida`, '704.5c'));
  return f;
}
/** Activa una habilidad y paga todo su coste, incluido «Sacrifice …» (cementerio.js). */
function activarHabilidad(p, id, h, eleccion = null) {
  const q = buscarPerm(id), sac = q ? sacrificioDe(q, h) : null, falta = sac ? faltaSacrificio(p, h, sac) : null;
  if (falta) return push(`${pname(p)} activa ${q.name}: ${h.texto}`, 'err', [falta]);
  const e = activarSinSacrificar(p, id, h, eleccion);
  if (sac && e.lvl !== 'err') pagarSacrificio(q, h, sac, e);
  return e;
}
function activarSinSacrificar(p, id, h, eleccion = null) {
  const q = buscarPerm(id);
  const yaGirado = q && q.tapped;
  const falta = typeof faltaRequisito === 'function' ? faltaRequisito(p, h) : null;   // dinamicas.js
  if (falta) return push(`${pname(p)} activa ${q ? q.name : ''}: ${h.texto}`, 'err', [falta]);
  const sinLealtad = typeof faltaLealtad === 'function' && q ? faltaLealtad(q, h) : null;   // CR 606.6
  if (sinLealtad) return push(`${pname(p)} activa ${q.name}: ${h.texto}`, 'err', [sinLealtad]);
  const sinContador = typeof faltaContadorCoste === 'function' ? faltaContadorCoste(q, h) : null;   // lanzar.js (CR 602.2b)
  if (sinContador) return push(`${pname(p)} activa ${q.name}: ${h.texto}`, 'err', [sinContador]);
  const comb = h.tipo === 'mana' && typeof manaCombinacion === 'function' ? manaCombinacion(h.efecto) : 0;   // Cascading Cataracts (partida.js)
  if (comb && !(typeof eleccion === 'string' && new RegExp(`^[WUBRG]{${comb}}$`).test(eleccion)))
    return push(`${pname(p)} activa ${q ? q.name : ''}: ${h.texto}`, 'err', [F('err', `Elige ${comb} manás de colores (W, U, B, R o G)`, '106.1a', 'El incoloro no es un color: «any combination of colors» solo da maná de color.')]);
  const vida = String(h.coste).match(/pay (\d+) life/i);
  if (vida && S.life[p] < +vida[1]) return push(`${pname(p)} activa ${q ? q.name : ''}: ${h.texto}`, 'err', [F('err', `No tienes ${vida[1]} de vida para pagar (tienes ${S.life[p]})`, '119.4')]);
  const tObj = h.objetivoId != null ? buscarPerm(h.objetivoId) : null, prObj = tObj && q ? protegidaDe(tObj, q) : null;
  if (prObj) return push(`${pname(p)} activa ${q.name}: ${h.texto}`, 'err', [F('err', `${tObj.name} tiene protección contra ${calidadES(prObj)}: no puede ser objetivo de ${q.name}`, '702.16b')]);
  const e = actActivate(p, id, h.tipo, `${q ? q.name : ''}: ${h.texto}`);
  if (e.lvl === 'err') return e;
  const condRival = faltaRequisitoRival(p, h);   // Tectonic Edge (dinamicas.js)
  if (condRival) { e.findings.push(condRival); e.lvl = worst(e.findings); }
  if (h.tipo !== 'mana' && RE_DEVOLVER_IMPRONTA.test(h.efecto) && q && !cartaImpronta(q)) { e.findings.push(F('warn', `${q.name} no tiene ninguna carta exiliada: se puede activar, pero no devuelve nada`, '607.2a')); e.lvl = worst(e.findings); }
  if (typeof pagarLealtad === 'function' && q && h.tipo === 'loyalty') pagarLealtad(q, h, e);   // CR 606.4
  if (typeof pagarContadorCoste === 'function') pagarContadorCoste(q, h, e);   // Tendo Ice Bridge (lanzar.js)
  if (typeof pagarYAnotar === 'function') pagarYAnotar(p, manaDelCoste(h.coste), 0, e, q && q.card, 'habilidad');   // partida.js
  if (vida) { S.life[p] -= +vida[1]; e.findings.push(F('ok', `Pagas ${vida[1]} vida${vida[1] === '1' ? '' : 's'} → ${S.life[p]}`, '119.4')); avisarSinVidas(p, e); }
  if (h.tipo === 'mana') {
    if (q) q.tapped = yaGirado || h.gira;
    const ops = typeof opcionesDeMana === 'function' ? opcionesDeMana(h.efecto, p) : [];
    const conImpronta = typeof manaConImpronta === 'function' ? manaConImpronta(q, h.efecto) : null;   // dinamicas.js
    const porContadores = typeof manaPorContadores === 'function' ? manaPorContadores(q, h.efecto) : null;   // Everflowing Chalice (lanzar.js)
    let mana = eleccion || conImpronta || manaQueAgrega(h.efecto) || porContadores || (ops.length === 1 ? ops[0] : null);
    if (porContadores === '') e.findings.push(F('warn', `${q ? q.name : 'Este permanente'} no tiene contadores: no agrega maná`, '106.4'));
    if (conImpronta) e.findings.push(F('ok', `Con ${q.imprint} exiliada, ${q.name} agrega ${conImpronta} en vez de lo normal`, '607.2a'));
    const extra = mana && /C/.test(mana) && h.gira ? (S.bf[p] || []).filter(x => !caracteristicas(x).anula && paragraphs(x.card).some(t => /^whenever you tap a permanent for \{C\}, add an additional \{C\}\.?$/i.test(t.trim()))) : [];
    if (extra.length) { S.pool[p] = (S.pool[p] || '') + 'C'.repeat(extra.length);   /* aparte: sin la condición de gasto del maná original */ e.findings.push(F('ok', `${extra.map(x => x.name).join(', ')}: agrega {C} adicional`, '605.1b', 'Es una habilidad disparada de maná: no usa la pila y se resuelve al instante.')); }
    if (mana && typeof agregarManaCondicionado === 'function' && agregarManaCondicionado(p, q, h, mana, e)) return e;   // dinamicas.js
    if (mana) {
      S.pool[p] = (S.pool[p] || '') + mana;
      marcarMana(p, q, h, mana, e);   // Path of Ancestry, Opal Palace (dinamicas.js)
      const deRival = faltaManaRival(p, h, mana);   // Exotic Orchard (partida.js)
      if (deRival) { e.findings.push(deRival); e.lvl = worst(e.findings); }
      e.findings.push(F('ok', `Se agrega ${mana} a la reserva de maná (ahora: ${S.pool[p]})`, '106.4', 'El maná que no se usa se vacía al terminar cada paso y fase (CR 106.4).'));
      const dolor = h.efecto.match(/deals (\d+) damage to you/i);   // tierras de dolor: Caves of Koilos, Battlefield Forge…
      if (dolor) { S.life[p] -= +dolor[1]; anotarDano(p, +dolor[1]); e.findings.push(F('ok', `${q ? q.name : 'La tierra'} te hace ${dolor[1]} de daño → ${S.life[p]} vidas`, '120.3')); avisarSinVidas(p, e); }
    }
    return e;
  }
  if (q && h.gira && !q.tapped) q.tapped = true;
  const top = S.stack[S.stack.length - 1];
  if (top && top.kind === 'ability') { top.effect = typeof efectoSinCondiciones === 'function' ? efectoSinCondiciones(h.efecto) : h.efecto;
    if (h.tipo === 'loyalty') top.lealtad = true;
    if (h.objetivoId) { top.objetivoId = h.objetivoId; const t = buscarPerm(h.objetivoId); if (t) top.targets = t.name; if (typeof dispararCustodia === 'function') e.findings.push(...dispararCustodia(top, [h.objetivoId])); } top.card = top.card || (q && q.card); if (q) top.srcPerm = q.id; }
  return e;
}

/** Quedar con 0 vidas o menos hace perder: se avisa en la misma entrada. */
function avisarSinVidas(p, e) {
  if (S.life[p] > 0) return;
  e.findings.push(F('warn', `${quien(p, 'Quedas', 'queda')} con ${S.life[p]} vidas: ${p === 'you' ? 'pierdes' : 'pierde'} la partida`, '704.5a'));
  e.lvl = worst(e.findings);
}
/* ---------- probar sin hacer: ¿qué diría el juez si lo intento? ---------- */
/** Ejecuta fn sobre una copia del estado y devuelve el veredicto, sin cambiar nada. */
/** Foto de los objetos de la mesa que conserva su identidad (las hojas guardan referencias a ellos). */
function fotoConIdentidad() {
  const listas = { you: S.bf.you.slice(), opp: S.bf.opp.slice() }, pila = S.stack.slice();
  const copias = new Map();
  for (const x of [...listas.you, ...listas.opp, ...pila]) copias.set(x, { ...x });
  return () => {
    for (const [x, c] of copias) { for (const k of Object.keys(x)) if (!(k in c)) delete x[k]; Object.assign(x, c); }
    S.bf = listas; S.stack = pila;
  };
}
function probar(fn) {
  const volver = fotoConIdentidad();
  const bak = snapS(), uidBak = uid, logBak = S.log, cmdBak = { ...S.cmdCast };
  S.log = []; const auditBak = S.audit; S.audit = null;
  const toBak = window.setTimeout; window.setTimeout = () => 0;   // advance() agenda disparos: aquí no
  let e = null;
  try { fn(); e = S.log.find(x => x.lvl === 'err') || S.log[0] || null; }
  catch (err) { e = { lvl: 'err', text: String(err), findings: [] }; }
  finally { window.setTimeout = toBak; restoreS(bak); volver(); S.log = logBak; uid = uidBak; S.cmdCast = cmdBak; S.audit = auditBak; }
  if (!e) return { lvl: 'ok', motivo: null };
  const peor = e.findings.find(f => f.lvl === e.lvl) || e.findings[0];
  return { lvl: e.lvl, motivo: peor ? peor.msg : '', regla: peor ? peor.rule : null };
}

/* ---------- guardar y deshacer ---------- */
const refCarta = c => (!c ? null : c.o ? { o: c.o } : { tok: c });
const deRef = r => (!r ? null : r.o ? (DB.byOracle.get(r.o) || null) : r.tok);
function serializar() {
  const permS = q => ({ ...q, card: refCarta(q.card) });
  const objS = o => ({ ...o, card: refCarta(o.card) });
  return JSON.stringify({
    v: 1, uid,
    S: {
      ...S, audit: null,
      bf: { you: S.bf.you.map(permS), opp: S.bf.opp.map(permS) },
      stack: S.stack.map(objS),
      log: S.log.slice(-150),
    },
    MESA: { decks: MESA.decks },
  });
}
function restaurar(txt) {
  const d = typeof txt === 'string' ? JSON.parse(txt) : txt;
  if (!d || d.v !== 1) throw new Error('Formato de partida desconocido');
  const s = d.S;
  s.bf = { you: s.bf.you.map(q => ({ ...q, card: deRef(q.card) })), opp: s.bf.opp.map(q => ({ ...q, card: deRef(q.card) })) };
  s.stack = s.stack.map(o => ({ ...o, card: deRef(o.card) }));
  s.ex = s.ex || { you: [], opp: [] };
  s.lib = s.lib || { you: [], opp: [] };
  s.partida = s.partida || null;
  s.pend = s.pend || [];
  s.lanzados = s.lanzados || [];
  s.poolR = s.poolR || { you: [], opp: [] };
  s.gratis = s.gratis || [];
  s.hastaFin = s.hastaFin || [];
  s.noBloquean = s.noBloquean || null;
  s.controlHastaFin = s.controlHastaFin || [];
  s.bocaAbajo = s.bocaAbajo || [];
  s.controlJugador = s.controlJugador || null;
  s.rebajaSig = s.rebajaSig || null;
  Object.assign(S, s);
  uid = Math.max(uid, d.uid || 1);
  if (d.MESA) MESA.decks = d.MESA.decks || MESA.decks;
}
const MESA = { deshacer: [], rehacer: [], decks: { you: null, opp: null }, atacantes: new Set(), atacaA: new Map(), bloqueos: [], preguntada: new Set() };
/** Llamar ANTES de cada cambio que el usuario pueda querer deshacer. */
function marcarDeshacer() {
  MESA.deshacer.push(serializar());
  if (MESA.deshacer.length > 80) MESA.deshacer.shift();
  MESA.rehacer = [];
}
function deshacer() {
  if (!MESA.deshacer.length) return false;
  MESA.rehacer.push(serializar());
  restaurar(MESA.deshacer.pop());
  MESA.atacantes.clear(); MESA.atacaA.clear(); MESA.bloqueos = [];
  return true;
}
function rehacer() {
  if (!MESA.rehacer.length) return false;
  MESA.deshacer.push(serializar());
  restaurar(MESA.rehacer.pop());
  return true;
}
const CLAVE_MESA = 'mdj.mesa.v1';
function guardarMesa() { try { localStorage.setItem(CLAVE_MESA, serializar()); } catch (e) { /* sin guardado */ } }
function cargarMesaGuardada() {
  try { const t = localStorage.getItem(CLAVE_MESA); if (t) { restaurar(t); return true; } } catch (e) { /* partida dañada: se empieza de cero */ }
  return false;
}
function mesaNueva() {
  Object.assign(S, {
    contJug: {}, danoTurno: null, arribaConocida: {},
    turn: 1, active: 'you', step: 3, priority: 'you', passes: 0,
    pool: { you: '', opp: '' }, poolR: { you: [], opp: [] }, marcas: { you: [], opp: [] }, gratis: [], hastaFin: [], noBloquean: null, controlHastaFin: [], controlJugador: null, bocaAbajo: [], lands: { you: 0, opp: 0 },
    bf: { you: [], opp: [] }, hand: { you: [], opp: [] }, gy: { you: [], opp: [] }, ex: { you: [], opp: [] },
    lib: { you: [], opp: [] }, partida: null,
    stack: [], log: [], loyalty: {}, pend: [], lanzados: [], rebajaSig: null,
  });
  applyFormat(S.fmt);
  S.log = [];
  resetTally();
  MESA.atacantes.clear(); MESA.atacaA.clear(); MESA.bloqueos = [];
}

/* ---------- ejemplos ---------- */
const EJEMPLOS = {
  ulalek: {
    nombre: 'Ulalek + 2× Echoes of Eternity → lanzar Glaring Fleshraker',
    montar() {
      S.fmt = 'commander';
      mesaNueva();
      S.commander.you = 'Ulalek, Fused Atrocity';
      for (const n of ['Ulalek, Fused Atrocity', 'Echoes of Eternity', 'Echoes of Eternity']) agregarAlCampo('you', n);
      for (const n of ['Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes']) agregarAlCampo('you', n);
      agregarAMano('you', 'Glaring Fleshraker');
      push('Ejemplo cargado: Ulalek + 2× Echoes of Eternity', 'note', [
        F('note', 'Gira las 5 Wastes, toca Glaring Fleshraker en tu mano y elige «Lanzar»: verás los 7 disparos en la pila', '603.3b', 'Fleshraker cuesta 3: te quedan {C}{C}, justo para pagar un disparo de Ulalek. Con varios disparos a la vez, tú eliges el orden; «Analizar el orden» prueba todos y te dice cuál conviene.'),
      ]);
    },
  },
};
