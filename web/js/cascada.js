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
const vecesCascada = card => (card ? paragraphs(card).filter(t => /^cascade\b/i.test(t.trim())).length : 0);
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
    if ((S.bf[p] || []).some(q => /copy all other activated and triggered abilities you control/i.test(fullText(q.card))))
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
/** Al resolverse: exilia la de arriba boca abajo y crea la ficha unida a esa carta. null si no es esta frase. */
function resolverExilioBocaAbajo(o) {
  const t = textoPlano(effectSource(o));
  if (!RE_UGIN_MAS.test(t)) return null;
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
