/* =========================================================================
   CASCADA Y EL +1 DE UGIN, THE INEFFABLE (paso 10 de PLAN.md)
   Las dos exilian desde arriba de tu biblioteca. Con partida en curso Playmat la conoce.
   - Cascada (Ingenuity Engine, CR 702.85): al lanzar se dispara; al resolverse exilia hasta una
     carta que no es tierra de valor de maná menor y puedes lanzarla gratis durante la resolución
     (608.2g). Las demás van al fondo en orden al azar.
   - Ugin, the Ineffable +1: exilia la de arriba boca abajo (406.3) y crea una ficha Espíritu 2/2;
     cuando la ficha deja el campo, la carta exiliada va a tu mano (disparo retrasado, 603.7).
   ========================================================================= */

/* ---------- cascada ---------- */
/** Cuántas veces tiene Cascada (cada una dispara aparte, CR 702.85c). */
const vecesCascada = card => fichaDe(card).claves.filter(k => k.nombre === 'cascade').length;
/** Al lanzar un hechizo con Cascada: un disparo por cada una, encima del hechizo (CR 702.85a, 603.3). */
function dispararCascada(p, card, spellId) {
  const n = vecesCascada(card);
  if (!S.autoTriggers || !n) return 0;
  const mv = card.cmc || 0;
  for (let i = 0; i < n; i++) {
    S.stack.push({ id: uid++, kind: 'trigger', name: `${card.n} — cascada`, card, ctrl: p, targets: '', effect: 'Cascade.', cascadaMV: mv, causeId: spellId, srcPerm: null, auto: true });
    const f = [F('note', `Va a la pila encima de ${card.n}: se resuelve antes que él`, '702.85a', `Buscará una carta que no sea tierra de valor de maná menor que ${mv}.`)];
    const rebaja = (S.stack.find(o => o.id === spellId) || {}).rebajas;
    if (rebaja) f.push(F('note', `Aunque pagaste menos, su valor de maná sigue siendo ${mv}: la Cascada cuenta eso`, '202.3', 'Las rebajas cambian lo que pagas, no el valor de maná de la carta.'));
    if ((S.bf[p] || []).some(q => fichaDe(q.card).disparos.some(d => analyseEffect(d.effect).copyAbil)))
      f.push(F('note', 'Si Ulalek copia tus habilidades mientras la Cascada está en la pila, la copia también hace Cascada (con el mismo valor)', '707.10'));
    push(`⚡ Disparo: ${card.n} — cascada`, 'note', f);
  }
  S.passes = 0;
  return n;
}
/** Al resolverse la Cascada: exilia desde arriba y deja la decisión de lanzar la carta. */
function resolverCascada(o) {
  const p = o.ctrl, mv = o.cascadaMV, fuente = o.card ? o.card.n : o.name.split(' — ')[0];
  if (!hayBiblioteca(p) || !S.lib[p].length)
    return [F('note', `${fuente}: sin partida en curso Playmat no conoce tu biblioteca; haz la Cascada en la mesa (exilia hasta una que no sea tierra de valor menor que ${mv})`, '702.85a')];
  const exiliadas = [];
  let carta = null;
  while (S.lib[p].length) {
    const n = S.lib[p].shift();
    exiliadas.push(n);
    const c = cardByName(n);
    if (c && !isType(c, 'land') && (c.cmc || 0) < mv) { carta = n; break; }
  }
  S.ex[p].push(...exiliadas);
  const f = [F('ok', `Exilias desde arriba: ${exiliadas.join(', ')}`, '702.85a', 'Se exilia hasta la primera carta que no es tierra con valor de maná menor.')];
  if (!carta) {
    f.push(F('note', `No apareció ninguna que no sea tierra de valor menor que ${mv}`, '702.85a'));
    return f.concat(cascadaAlFondo(p, exiliadas));
  }
  decisionPendiente(o, { tipo: 'cascada', carta, exiliadas, mv, fuente });
  f.push(F('warn', `${carta} vale ${cardByName(carta).cmc || 0}, menos que ${mv}: puedes lanzarla sin pagar su coste`, '702.85a', 'Se decide ahora, mientras se resuelve la Cascada.'));
  return f;
}
/** Saca del exilio las cartas de la Cascada y las pone al fondo en orden al azar. */
function cascadaAlFondo(p, nombres) {
  for (const n of nombres) { const i = S.ex[p].lastIndexOf(n); if (i >= 0) S.ex[p].splice(i, 1); }
  if (!nombres.length) return [];
  S.lib[p].push(...barajarLista(nombres.slice()));
  return [F('ok', `Al fondo de tu biblioteca, en orden al azar: ${nombres.join(', ')}`, '702.85a')];
}
/** Cumple la Cascada: lanzar = true lanza la carta gratis; false la manda al fondo con las demás. */
function cumplirCascada(id, lanzar) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Cascada', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  quitarPend(id);
  const p = d.p, resto = d.exiliadas.slice();
  if (lanzar) resto.splice(resto.lastIndexOf(d.carta), 1);
  const f = cascadaAlFondo(p, resto);
  if (!lanzar) {
    f.unshift(F('ok', `No lanzas ${d.carta}`, '702.85a'));
    return push(`${d.fuente}: no lanzas ${d.carta}`, 'ok', f);
  }
  const e = actCast(p, d.carta, { desde: 'ex', gratis: true, alResolver: true });
  const card = cardByName(d.carta);
  const extra = [F('ok', `Lanzas ${d.carta} desde el exilio sin pagar su coste de maná (Cascada de ${d.fuente})`, '702.85a', 'Se lanza: dispara lo de «cuando lanzas un hechizo».')];
  if (card && /\{X\}/.test(card.mc || '')) extra.push(F('note', 'Su X vale 0, porque no pagas su coste de maná', '107.3b'));
  e.findings.unshift(...extra, ...f);
  e.text = `${quien(p, 'Lanzas', 'lanza')} ${d.carta} gratis por la Cascada`;
  e.lvl = worst(e.findings);
  e.destacar = true;
  return e;
}

/* ---------- +1 de Ugin, the Ineffable ---------- */
const RE_UGIN_MAS = /^exile the top card of your library face down and look at it\. create a 2\/2 colorless spirit creature token\. when that token leaves the battlefield, put the exiled card into your hand\.?$/i;
registrarResolutor('cascadaMV', o => resolverCascada(o));
registrarFrase({ id: 'exilioBocaAbajo', re: RE_UGIN_MAS, hacer: o => resolverExilioBocaAbajo(o) });
/** Al resolverse: exilia la de arriba boca abajo y crea la ficha unida a esa carta. */
function resolverExilioBocaAbajo(o) {
  const p = o.ctrl, fuente = o.card ? o.card.n : o.name.split(' — ')[0], f = [];
  const a = parseEffects('Create a 2/2 colorless Spirit creature token.')[0];
  const ficha = { id: uid++, name: 'Spirit', card: tokenCard(a), ctrl: p, tapped: false, sick: true, token: true };
  if (hayBiblioteca(p) && S.lib[p].length) {
    const n = S.lib[p].shift();
    S.ex[p].push(n);
    S.bocaAbajo = [...(S.bocaAbajo || []), { p, nombre: n, ficha: ficha.id, fuente }];
    ficha.vuelveCon = n;
    f.push(F('ok', `Exilias boca abajo la de arriba de tu biblioteca: ${p === 'you' ? n : 'una carta'}`, '406.3', 'Boca abajo: solo tú puedes mirarla.'));
  } else f.push(F('note', 'Sin partida en curso Playmat no conoce tu biblioteca: exilia la de arriba boca abajo en la mesa', '406.3'));
  S.bf[p].push(ficha); S.tally.tokens++;
  f.push(F('ok', 'Se crea una ficha Espíritu 2/2 incolora', '111.1'));
  if (ficha.vuelveCon) f.push(F('note', `Cuando la ficha deje el campo, ${ficha.vuelveCon} va a tu mano`, '603.7', 'Es un disparo retrasado: se dispara aunque la ficha se vaya por cualquier motivo.'));
  fireTriggers({ type: 'etb', perm: ficha, ctrl: p }, null);
  return f;
}
/** La ficha dejó el campo: va a la pila el disparo que devuelve la carta exiliada (CR 603.7c). */
function alDejarElCampo(q) {
  const x = (S.bocaAbajo || []).find(b => b.ficha === q.id);
  if (!x) return;
  S.stack.push({ id: uid++, kind: 'trigger', name: `${x.fuente} — la ficha dejó el campo`, card: cardByName(x.fuente), ctrl: x.p, targets: '', effect: 'Put the exiled card into your hand.', devolverExiliada: x.ficha, auto: true });
  S.passes = 0;
  push(`⚡ Disparo: ${x.fuente} — la ficha dejó el campo`, 'note', [F('note', `Al resolverse, la carta exiliada boca abajo (${x.p === 'you' ? x.nombre : 'una carta'}) va a tu mano`, '603.7c')]);
}
registrarResolutor('devolverExiliada', o => resolverDevolverExiliada(o));
/** Resuelve ese disparo: la carta exiliada vuelve a la mano. */
function resolverDevolverExiliada(o) {
  const x = (S.bocaAbajo || []).find(b => b.ficha === o.devolverExiliada);
  if (!x) return [F('note', 'La carta exiliada ya no está', '400.7')];
  S.bocaAbajo = S.bocaAbajo.filter(b => b !== x);
  const i = S.ex[x.p].lastIndexOf(x.nombre);
  if (i < 0) return [F('note', `${x.nombre} ya no está en el exilio: no vuelve`, '400.7')];
  S.ex[x.p].splice(i, 1);
  S.hand[x.p].push(x.nombre);
  return [F('ok', `${x.nombre} vuelve del exilio a tu mano`, '603.7c')];
}
/** Para la hoja del exilio: ¿esta carta está boca abajo por Ugin? */
const estaBocaAbajo = (p, n) => (S.bocaAbajo || []).some(b => b.p === p && norm(b.nombre) === norm(n));

/* ---------- paso 13: el rival exilia de su biblioteca y los contadores de Ulamog, the Defiler ---------- */
/** «target opponent exiles the top half of their library, rounded up» / «defending player exiles the top twenty cards…» */
const RE_EXILIA_RIVAL = /(target opponent|defending player) exiles the top (half of their library, rounded up|(\w+) cards of their library)\.?/i;
const NUM_EXILIO = { ...NUMW, nine: 9, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
registrarFrase({ id: 'exiliaRival', re: RE_EXILIA_RIVAL, hacer: (o, m) => resolverExilioRival(o, m) });
function resolverExilioRival(o, m) {
  const mitad = /^half/i.test(m[2]), n = mitad ? null : (NUM_EXILIO[m[3].toLowerCase()] || +m[3] || 0);
  const def = o.defensor || OPP(o.ctrl);
  const queCosa = mitad ? 'la mitad de arriba de su biblioteca, redondeando hacia arriba' : `las ${n} cartas de arriba de su biblioteca`;
  if (def === 'you' && hayBiblioteca('you')) {   // lo lanzó un rival: tu biblioteca sí la lleva Playmat
    const k = mitad ? Math.ceil(S.lib.you.length / 2) : Math.min(n, S.lib.you.length);
    S.ex.you.push(...S.lib.you.splice(0, k));
    const f = [F('ok', `Exilias ${k} carta${k === 1 ? '' : 's'} de arriba de tu biblioteca (te quedan ${S.lib.you.length})`, mitad ? '107.1a' : '701.13a')];
    if (!S.lib.you.length) f.push(F('warn', 'Te quedaste sin biblioteca: pierdes la próxima vez que tengas que robar', '704.5b'));
    return f;
  }
  decisionPendiente(o, { tipo: 'exilioRival', def, n, mitad, elegir: /^target/i.test(m[1]) });
  return [F('warn', `${pname(def)} exilia ${queCosa}`, mitad ? '107.1a' : '701.13a', 'Playmat no lleva la biblioteca de los rivales: anota cuántas cartas tenía y, si quieres, la de mayor valor de maná que exilió.')];
}
/** «that player exiles the top two cards of their library» (Sire of Stagnation): el que jugó la tierra. */
registrarFrase({ id: 'exiliaEseJugador', re: /that player exiles the top (\w+) cards? of their library/i, hacer: (o, m) => exiliaEseJugador(o, m) });
function exiliaEseJugador(o, m) {
  const n = NUM_EXILIO[m[1].toLowerCase()] || +m[1] || numOf(m[1]) || 1, def = OPP(o.ctrl);
  if (!hayBiblioteca(def)) return [F('note', `Ese rival exilia ${n} cartas de arriba de su biblioteca: hazlo en la mesa`, '701.13a', 'Playmat no lleva la biblioteca de los rivales. Si necesitas esas cartas (Ulamog, the Defiler las cuenta), anótalas en su exilio.')];
  const k = Math.min(n, S.lib[def].length);
  S.ex[def].push(...S.lib[def].splice(0, k));
  return [F('ok', `${pname(def)} exilia ${k} de arriba de su biblioteca (le quedan ${S.lib[def].length})`, '701.13a')];
}
/** Anota lo que exilió el rival: con cuántas cartas tenía calcula cuántas exilia; la carta queda en su exilio. */
function cumplirExilioRival(id, { biblioteca = null, carta = '', def = null } = {}) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return null;
  quitarPend(id);
  const quien = def || d.def, f = [];
  if (biblioteca != null && biblioteca >= 0) {
    const n = d.mitad ? Math.ceil(biblioteca / 2) : Math.min(d.n, biblioteca), queda = biblioteca - n;
    f.push(F('ok', `${pname(quien)} exilia ${n} carta${n === 1 ? '' : 's'} de ${biblioteca} y le ${queda === 1 ? 'queda 1' : `quedan ${queda}`}`, d.mitad ? '107.1a' : '701.13a',
      d.mitad ? 'La mitad se redondea hacia arriba porque la carta lo dice (CR 107.1a).' : biblioteca < d.n ? 'Tenía menos: exilia todas las que tiene.' : ''));
    if (!queda) f.push(F('warn', `${pname(quien)} se quedó sin biblioteca: pierde la próxima vez que tenga que robar`, '704.5b'));
  } else f.push(F('note', `${pname(quien)} exilia ${d.mitad ? 'la mitad de arriba de su biblioteca, redondeando hacia arriba' : `las ${d.n} cartas de arriba de su biblioteca`}`, '701.13a'));
  const c = carta ? cardByName(carta) : null;
  if (carta) {
    (S.ex[quien] || S.ex.opp).push(c ? c.n : carta);
    f.push(F('ok', `Anotada en su exilio: ${c ? c.n : carta}${c ? ` (valor de maná ${c.cmc || 0})` : ''}`, '406.3', 'Las cartas exiliadas quedan boca arriba: cualquiera puede mirarlas.'));
  }
  return push(`${pname(quien)} exilia de su biblioteca (${d.fuente})`, worst(f), f);
}

/** «Ulamog enters with a number of +1/+1 counters on it equal to the greatest mana value among cards in exile.» */
registrarLinea('entraMayorExilio', /^(.+?) enters with a number of \+1\/\+1 counters on it equal to the greatest mana value among cards in exile\.?$/i, { si: (m, card) => nombraA(m[1], card.n) });
/** La carta de mayor valor de maná en el exilio de todos; las boca abajo no tienen valor de maná (CR 406.3a). */
function mayorValorEnExilio() {
  let max = 0, cual = null;
  for (const p of Object.keys(S.ex || {})) for (const n of S.ex[p] || []) {
    if (estaBocaAbajo(p, n)) continue;
    const c = cardByName(n), mv = c ? c.cmc || 0 : 0;
    if (mv > max) { max = mv; cual = c.n; }
  }
  return { max, cual };
}
function contadoresPorExilio(q) {
  if (!q || !lineaDe(q.card, 'entraMayorExilio')) return [];
  if (q.contExilio) return [];
  q.contExilio = true;
  const { max, cual } = mayorValorEnExilio();
  if (max) fijarContador(q, '+1/+1', (contadoresDe(q)['+1/+1'] || 0) + max);
  return [max ? F('ok', `${q.name} entra con ${max} contadores +1/+1: lo de mayor valor de maná en el exilio es ${cual} (${max})`, '614.1c', 'Se mira el exilio de todos los jugadores; las cartas boca abajo no tienen valor de maná (CR 406.3a).')
    : F('warn', `${q.name} entra sin contadores +1/+1: no hay cartas con valor de maná en el exilio`, '614.1c', 'Si un rival exilió cartas y no las anotaste, agrégalas a su exilio y ajusta los contadores.')];
}
