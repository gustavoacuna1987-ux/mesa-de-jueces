/* =========================================================================
   Habilidades que funcionan desde el cementerio (paso 15 del plan): World Breaker y Ugin's Binding.
   Una habilidad que saca la carta del cementerio funciona solo ahí (CR 113.6m).
   ========================================================================= */

const RE_DESDE_CEMENTERIO = /\bthis card from your graveyard\b/i;
/** Habilidades activadas que solo se usan con la carta en el cementerio («Return this card from your graveyard…»). */
const habilidadesDeCementerio = card => (card ? habilidadesActivadas(card).filter(h => h.tipo !== 'mana' && RE_DESDE_CEMENTERIO.test(h.efecto)) : []);
/** «{2}{C}, Sacrifice a land» → { n: 1, tipo: 'land' } (null si no pide sacrificar). */
function costeSacrificio(coste) {
  const m = String(coste || '').match(/sacrifice (a|an|one|two|three) ([a-z ]+?)s?(?:,|$)/i);
  return m ? { n: NUMW[m[1].toLowerCase()] || 1, tipo: m[2].trim().toLowerCase() } : null;
}
/** Qué sacrifica el coste de una habilidad de q: { propio } (se sacrifica a sí misma), { n, tipo } (se elige), { raro } o null. */
function sacrificioDe(q, h) {
  const m = String((h && h.coste) || '').match(/\bsacrifice (.+)$/i);
  if (!m) return null;
  const que = norm(m[1]), nombre = norm((q.card && q.card.n) || q.name), corto = nombre.split(',')[0];
  if (/^(this|it)\b/.test(que) || que.startsWith(nombre) || que.startsWith(corto)) return { propio: true };
  return costeSacrificio(h.coste) || { raro: m[1] };
}
const sirveParaSacrificar = (q, p, sac) => !!q && q.ctrl === p && sac.tipo.split(' ').every(w => w === 'permanent' || (w === 'token' ? !!q.token : descriptorVivo(q, w)));
const candidatosSacrificio = (p, sac) => (S.bf[p] || []).filter(q => sirveParaSacrificar(q, p, sac));
const textoSacrificio = sac => `${sac.n === 1 ? 'un permanente' : sac.n + ' permanentes'} de tipo ${TIPO_SAC_ES[sac.tipo] || sac.tipo}`;
function faltaSacrificio(p, h, sac) {
  if (sac.propio || sac.raro) return null;
  const ids = [...new Set(h.sacrificados || [])];
  if (ids.length === sac.n && ids.every(i => sirveParaSacrificar(buscarPerm(i), p, sac))) return null;
  return F('err', `Hay que sacrificar ${textoSacrificio(sac)}${candidatosSacrificio(p, sac).length < sac.n ? ' y no tienes' : ': elige cuál'}`, '602.2b', 'Sacrificar es parte del coste: se elige y se hace al activarla.');
}
/** Paga el «Sacrifice …»: ocurre al activar, antes de que alguien pueda responder. */
function pagarSacrificio(q, h, sac, e) {
  if (sac.raro) { e.findings.push(F('warn', `El coste también pide sacrificar «${sac.raro}»: hazlo a mano`, '602.2b')); e.lvl = worst(e.findings); return; }
  const qs = sac.propio ? [q] : h.sacrificados.map(buscarPerm);
  e.findings.push(F('ok', `Sacrificas ${qs.map(x => x.name).join(', ')}: es parte del coste`, '602.2b', 'Se sacrifica al activar, no al resolver: aunque contrarresten la habilidad, no vuelve.'));
  e.destacar = true;
  qs.forEach(x => moverPermanente(x.id, 'gy'));
}
const TIPO_SAC_ES = { land: 'tierra', creature: 'criatura', artifact: 'artefacto', permanent: 'permanente' };
/** Activa la habilidad k de una carta de tu cementerio, sacrificando esos permanentes si el coste lo pide. */
function activarDesdeCementerio(p, nombre, k = 0, sacrificados = []) {
  const card = cardByName(nombre), h = habilidadesDeCementerio(card)[k];
  const titulo = `${pname(p)} activa ${nombre} desde el cementerio`;
  if (!h) return push(titulo, 'err', [F('err', `${nombre} no tiene una habilidad que se use desde el cementerio`, '113.6m')]);
  if (!(S.gy[p] || []).some(x => norm(x) === norm(nombre))) return push(titulo, 'err', [F('err', `${nombre} no está en tu cementerio: esta habilidad solo funciona ahí`, '113.6m')]);
  const f = [];
  if (!step().prio) f.push(F('err', `En "${step().n}" nadie recibe prioridad: no se puede activar`, step().r));
  else if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad`, '117.1b'));
  const sac = costeSacrificio(h.coste), qs = sacrificados.map(buscarPerm).filter(Boolean);
  if (sac && (qs.length !== sac.n || qs.some(q => q.ctrl !== p || (sac.tipo !== 'permanent' && !tipoVivo(q, sac.tipo)))))
    f.push(F('err', `Hay que sacrificar ${sac.n === 1 ? 'una' : sac.n} ${TIPO_SAC_ES[sac.tipo] || sac.tipo} tuya${sac.n === 1 ? '' : 's'}`, '602.2b', 'Sacrificar es parte del coste: se elige y se hace al activarla.'));
  const mana = manaDelCoste(h.coste);
  if (mana && canPay(mana, S.pool[p] || '') === false) f.push(F('warn', `El maná declarado (${S.pool[p] || 'nada'}) no alcanza para ${mana}`, '602.2b'));
  if (f.some(x => x.lvl === 'err')) return push(titulo, 'err', f);
  const nombres = qs.map(q => q.name);
  qs.forEach(q => moverPermanente(q.id, 'gy'));
  f.push(F('ok', `Pagas ${mana || 'el coste'}${nombres.length ? ` y sacrificas ${nombres.join(', ')}` : ''}`, '602.2b', 'Funciona solo desde el cementerio porque la saca de ahí (CR 113.6m).'));
  f.push(F('note', 'La habilidad va a la pila: se puede responder', '602.2'));
  S.stack.push({ id: uid++, kind: 'ability', name: `${card.n} — desde el cementerio`, card, ctrl: p, targets: '', effect: h.efecto, desdeCementerio: { p, nombre: card.n } });
  S.priority = p; S.passes = 0;
  const e = push(titulo, worst(f), f);
  if (mana && typeof pagarYAnotar === 'function') pagarYAnotar(p, mana, 0, e, card, 'habilidad');   // partida.js
  return e;
}
/** «Return this card from your graveyard to your hand.»: vuelve si sigue en el cementerio. */
function resolverDesdeCementerio(o) {
  const { p, nombre } = o.desdeCementerio;
  if (!/return this card from your graveyard to your hand/i.test(o.effect || '')) return null;
  const i = S.gy[p].findIndex(x => norm(x) === norm(nombre));
  if (i < 0) return [F('note', `${nombre} ya no está en tu cementerio: no vuelve`, '400.7', 'Si salió del cementerio, es otro objeto y la habilidad ya no lo encuentra.')];
  S.gy[p].splice(i, 1); S.hand[p].push(nombre);
  return [F('ok', `${nombre} vuelve de tu cementerio a tu mano`, '400.7')];
}

/* ---------- Ugin's Binding: «Whenever you cast …, you may exile this card from your graveyard. When you do, …» ---------- */
const RE_EXILIAR_DEL_CEMENTERIO = /^you may exile this card from your graveyard\. when you do, (.+)$/i;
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
