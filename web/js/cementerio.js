/* =========================================================================
   Habilidades que funcionan desde el cementerio (paso 15 del plan): World Breaker y Ugin's Binding.
   Una habilidad que saca la carta del cementerio funciona solo ahí (CR 113.6m).
   ========================================================================= */

const RE_DESDE_CEMENTERIO = /\bthis card from your graveyard\b/i;
/** Habilidades activadas que solo se usan con la carta en el cementerio («Return this card from your graveyard…»). */
const habilidadesDeCementerio = card => (card ? habilidadesActivadas(card).filter(h => h.tipo !== 'mana' && RE_DESDE_CEMENTERIO.test(h.efecto)) : []);
/** Activa la habilidad k de una carta de tu cementerio, sacrificando esos permanentes si el coste lo pide. */
function activarDesdeCementerio(p, nombre, k = 0, sacrificados = []) {
  const card = cardByName(nombre), h = habilidadesDeCementerio(card)[k];
  const titulo = `${pname(p)} activa ${nombre} desde el cementerio`;
  if (!h) return push(titulo, 'err', [F('err', `${nombre} no tiene una habilidad que se use desde el cementerio`, '113.6m')]);
  if (!(S.gy[p] || []).some(x => norm(x) === norm(nombre))) return push(titulo, 'err', [F('err', `${nombre} no está en tu cementerio: esta habilidad solo funciona ahí`, '113.6m')]);
  const f = [];
  if (!step().prio) f.push(F('err', `En "${step().n}" nadie recibe prioridad: no se puede activar`, step().r));
  else if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad`, '117.1b'));
  const fuente = { name: card.n, card }, sac = sacrificioDe(fuente, h), qs = sac ? sacrificados.map(buscarPerm).filter(Boolean) : [];
  const falta = faltaCoste(p, fuente, { ...h, sacrificados });   // costes.js
  if (falta) f.push(falta);
  const mana = manaDelCoste(h.coste), sinMana = mana ? faltaMana(p, mana, card, 'habilidad') : null;
  if (sinMana) f.push(sinMana);
  if (f.some(x => x.lvl === 'err')) return push(titulo, 'err', f);
  const nombres = qs.map(q => q.name);
  qs.forEach(q => moverPermanente(q.id, 'gy'));
  f.push(F('ok', `Pagas ${mana || 'el coste'}${nombres.length ? ` y sacrificas ${nombres.join(', ')}` : ''}`, '602.2b', 'Funciona solo desde el cementerio porque la saca de ahí (CR 113.6m).'));
  f.push(F('note', 'La habilidad va a la pila: se puede responder', '602.2'));
  S.stack.push({ id: uid++, kind: 'ability', name: `${card.n} — desde el cementerio`, card, ctrl: p, targets: '', effect: h.efecto, desdeCementerio: { p, nombre: card.n } });
  S.priority = p; S.passes = 0;
  const e = push(titulo, worst(f), f);
  pagarMana(p, mana, e, card, 'habilidad');   // costes.js
  return e;
}
/** «Return this card from your graveyard to your hand.»: vuelve si sigue en el cementerio. */
registrarFrase({ id: 'vuelveDelCementerio', re: /\breturn this card from your graveyard to your hand\b/i, en: ['ability'], hacer: o => resolverDesdeCementerio(o) });
function resolverDesdeCementerio(o) {
  if (!o.desdeCementerio) return [F('note', 'La carta no está en el cementerio: no vuelve', '400.7')];
  const { p, nombre } = o.desdeCementerio;
  const i = S.gy[p].findIndex(x => norm(x) === norm(nombre));
  if (i < 0) return [F('note', `${nombre} ya no está en tu cementerio: no vuelve`, '400.7', 'Si salió del cementerio, es otro objeto y la habilidad ya no lo encuentra.')];
  S.gy[p].splice(i, 1); S.hand[p].push(nombre);
  return [F('ok', `${nombre} vuelve de tu cementerio a tu mano`, '400.7')];
}

/* ---------- Ugin's Binding: «Whenever you cast …, you may exile this card from your graveyard. When you do, …» ---------- */
const RE_EXILIAR_DEL_CEMENTERIO = /^you may exile this card from your graveyard\. when you do, (.+)$/i;
registrarFrase({ id: 'exiliarDelCementerio', re: RE_EXILIAR_DEL_CEMENTERIO, en: ['trigger'], dentro: m => m[1], hacer: o => (o.exiliarDelCementerio ? resolverExiliarDelCementerio(o) : []) });
/** Al lanzar un hechizo: se disparan las cartas de tu cementerio que lo piden (cada copia por separado, CR 113.6k). */
function dispararDesdeCementerio(p, card, spellId) {
  let n = 0;
  for (const nombre of (S.gy[p] || []).slice()) {
    const c = cardByName(nombre);
    if (!c) continue;
    for (const cl of triggerClauses(c)) {
      const m = cl.cond.trim().match(/^whenever you cast (.+)$/i), r = cl.effect.trim().match(RE_EXILIAR_DEL_CEMENTERIO);
      if (!m || !r || !spellMatchesFilter(card, m[1]).ok) continue;
      S.stack.push({ id: uid++, kind: 'trigger', name: `${c.n} — desde el cementerio`, card: c, ctrl: p, targets: '', effect: cl.effect, exiliarDelCementerio: { p, nombre: c.n, luego: r[1] }, auto: true });
      push(`⚡ Disparo: ${c.n} — desde el cementerio`, 'note', [F('note', `Lanzaste ${card.n}: se dispara ${c.n} desde tu cementerio. Al resolverse decides si la exilias`, '113.6m', 'Es una habilidad disparada: va a la pila encima del hechizo y se resuelve antes.')]);
      n++;
    }
  }
  if (n) S.passes = 0;
  return n;
}
function resolverExiliarDelCementerio(o) {
  const x = o.exiliarDelCementerio;
  if (!(S.gy[x.p] || []).some(n => norm(n) === norm(x.nombre))) return [F('note', `${x.nombre} ya no está en tu cementerio: no se puede exiliar y no pasa nada`, '603.12')];
  decisionPendiente(o, { tipo: 'exiliarCementerio', p: x.p, nombre: x.nombre, luego: x.luego });
  return [F('warn', `¿Exilias ${x.nombre} de tu cementerio? Si lo haces, se dispara lo demás`, '603.12')];
}
/** Lo que hace el «cuando lo haces», en palabras. */
const textoLuego = t => (/^return each nonland permanent you don't control to its owner's hand\.?$/i.test(t.trim()) ? 'Devuelve a la mano de su dueño cada permanente que no sea tierra y que no controles' : `«${t}»`);
function cumplirExiliarCementerio(id, si) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return null;
  quitarPend(id);
  if (!si) return push(`${d.nombre}: se queda en el cementerio`, 'ok', [F('ok', 'Decidiste no exiliarla: el «cuando lo haces» no se dispara', '603.12')]);
  const i = S.gy[d.p].findIndex(n => norm(n) === norm(d.nombre));
  if (i < 0) return push(`${d.nombre}: ya no está en el cementerio`, 'note', [F('note', 'No se puede exiliar: no pasa nada', '603.12')]);
  S.gy[d.p].splice(i, 1); S.ex[d.p].push(d.nombre);
  const efecto = d.luego.charAt(0).toUpperCase() + d.luego.slice(1);
  S.stack.push({ id: uid++, kind: 'trigger', name: `${d.nombre} — cuando lo haces`, card: cardByName(d.nombre), ctrl: d.p, targets: '', effect: efecto, auto: true });
  S.passes = 0;
  return push(`Exilias ${d.nombre} de tu cementerio`, 'ok', [F('ok', `Se dispara «cuando lo haces»: ${textoLuego(d.luego)}`, '603.12', 'Es un disparo reflejo: va a la pila y se puede responder.')]);
}
