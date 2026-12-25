/* =========================================================================
   Habilidades que funcionan desde el cementerio (paso 15 del plan): World Breaker y Ugin's Binding.
   Una habilidad que saca la carta del cementerio funciona solo ahí (CR 113.6m).
   ========================================================================= */

const RE_DESDE_CEMENTERIO = /\bthis card from your graveyard\b/i;
/** Habilidades activadas que solo se usan con la carta en el cementerio («Return this card from your graveyard…»). */
const habilidadesDeCementerio = card => (card ? habilidadesActivadas(card).filter(h => h.tipo !== 'mana' && RE_DESDE_CEMENTERIO.test(h.efecto)) : []);
/** Activa la habilidad k de una carta de tu cementerio. elegidos: los permanentes que el coste pide sacrificar (World Breaker) o girar (Purple Pentapus). */
function activarDesdeCementerio(p, nombre, k = 0, elegidos = []) {
  const card = cardByName(nombre), h0 = habilidadesDeCementerio(card)[k], pide = h0 && costePorElegir(p, { name: card.n, card }, h0);   // costes.js
  const h = pide ? { ...h0, [pide.campo]: elegidos } : h0;
  const titulo = `${pname(p)} activa ${nombre} desde el cementerio`;
  if (!h) return push(titulo, 'err', [F('err', `${nombre} no tiene una habilidad que se use desde el cementerio`, '113.6m')]);
  if (!(S.gy[p] || []).some(x => norm(x) === norm(nombre))) return push(titulo, 'err', [F('err', `${nombre} no está en tu cementerio: esta habilidad solo funciona ahí`, '113.6m')]);
  const f = [];
  if (!step().prio) f.push(F('err', `En "${step().n}" nadie recibe prioridad: no se puede activar`, step().r));
  else if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad`, '117.1b'));
  const fuente = { name: card.n, card }, qs = pide ? elegidos.map(buscarPerm).filter(Boolean) : [], gira = !!pide && pide.campo === 'girados';
  const falta = faltaCoste(p, fuente, h);   // costes.js
  if (falta) f.push(falta);
  const mana = manaDelCoste(h.coste), sinMana = mana ? faltaMana(p, costeDeHabilidad(p, null, h, mana).coste, card, 'habilidad') : null;
  if (sinMana) f.push(sinMana);
  if (f.some(x => x.lvl === 'err')) return push(titulo, 'err', f);
  const nombres = qs.map(q => q.name);
  qs.forEach(q => { if (gira) q.tapped = true; else moverPermanente(q.id, 'gy'); });
  f.push(F('ok', `Pagas ${mana || 'el coste'}${nombres.length ? ` ${mana ? 'y' : ':'} ${gira ? 'giras' : 'sacrificas'} ${nombres.join(', ')}` : ''}`, '602.2b', 'Funciona solo desde el cementerio porque la saca de ahí (CR 113.6m).'));
  f.push(F('note', 'La habilidad va a la pila: se puede responder', '602.2'));
  S.stack.push({ id: uid++, kind: 'ability', name: `${card.n} — desde el cementerio`, card, ctrl: p, targets: '', effect: h.efecto, desdeCementerio: { p, nombre: card.n } });
  S.priority = p; S.passes = 0;
  const e = push(titulo, worst(f), f);
  const o = S.stack[S.stack.length - 1];
  if (mana) pagarManaHabilidad(p, null, h, mana, e, card);   // costes.js
  dispararActivada(p, null, h, o, card);   // copiar.js
  return e;
}
/** «Return this card from your graveyard to your hand», «… to the battlefield tapped with a +1/+1 counter on it»: vuelve si sigue en el cementerio. */
registrarFrase({ id: 'vuelveDelCementerio', re: /\breturn this card from your graveyard to (?:your hand|(the battlefield)( tapped)?(?: with (an?|one|two|three) ([+-]1\/[+-]1) counters? on (?:it|her|him))?)(?=\.|$)/i, en: ['ability'], hacer: (o, m) => resolverDesdeCementerio(o, m) });
/** De tu cementerio al campo, como un objeto nuevo (CR 400.7). */
function volverAlCampo(p, nombre, { girada = false, contador = null, n = 0, porque = '400.7' } = {}) {
  if (!moverCarta(p, 'gy', nombre, 'pila')) return [F('note', `${nombre} ya no está en el cementerio: no vuelve`, '400.7', 'Si salió del cementerio, es otro objeto y la habilidad ya no lo encuentra.')];
  const ev = entrar(p, nombre, { sick: true, girada, volvio: true }), c = n ? entraConContadores(ev, contador, n) : null;   // pizarra.js
  const f = [F('ok', `${nombre} vuelve del cementerio al campo${girada ? ' girado' : ''}${c && c.ahora > c.previo ? ` con ${c.d === 1 ? 'un contador' : `${c.d} contadores`} ${contador}` : ''}`, porque, 'Es un objeto nuevo: no recuerda nada de antes y dispara «cuando entra».'), ...hallazgosDe(ev), ...(c ? hallazgosDe(c) : [])];
  disparar(ev);
  return f;
}
function resolverDesdeCementerio(o, m = []) {
  if (!o.desdeCementerio) return [F('note', 'La carta no está en el cementerio: no vuelve', '400.7')];
  const { p, nombre } = o.desdeCementerio;
  if (m[1]) return volverAlCampo(p, nombre, { girada: !!m[2], contador: m[4], n: m[4] ? cantidadEn(m[3]) : 0 });
  const ev = moverCarta(p, 'gy', nombre, 'hand');
  if (!ev) return [F('note', `${nombre} ya no está en tu cementerio: no vuelve`, '400.7', 'Si salió del cementerio, es otro objeto y la habilidad ya no lo encuentra.')];
  return conMensaje(ev, F('ok', `${nombre} vuelve de tu cementerio a tu mano`, '400.7'));
}

/* ---------- lanzarla desde el cementerio: Gravecrawler (CR 601.3) ---------- */
registrarLinea('lanzaDelCementerio', /^you may cast (.+?) from your graveyard(?: as long as you control (?:an? )(.+?))?\.?$/i, {
  si: (m, card) => (/^this card$/i.test(m[1]) || nombraA(m[1], card.n)) && (!m[2] || filtroEntendido(leerFiltro(m[2]))) });
const seLanzaDelCementerio = card => !!lineaDe(card, 'lanzaDelCementerio');
/** ¿Se puede ahora? Se mira al empezar a lanzarla: después puedes sacrificar al Zombi para pagar. */
function permisoCementerio(p, card) {
  const m = lineaDe(card, 'lanzaDelCementerio');
  if (!m) return F('err', `${card.n} no se puede lanzar desde el cementerio`, '601.3');
  if (!(S.gy[p] || []).some(n => norm(n) === norm(card.n))) return F('err', `${card.n} no está en tu cementerio`, '601.3');
  const F0 = m[2] && leerFiltro(m[2]);
  if (F0 && !S.bf[p].some(q => cumpleFiltroPerm(q, F0, p))) return F('err', `Para lanzar ${card.n} desde el cementerio tienes que controlar: ${filtroAlEspanol(F0)}`, '601.3');
  return F('ok', `Su texto permite lanzarla desde el cementerio${F0 ? ` porque controlas: ${filtroAlEspanol(F0)}` : ''}`, '601.3', 'Pagas su coste normal y rige el mismo momento que desde la mano.');
}
const lanzarDelCementerio = (p, nombre) => lanzarDesdeMano(p, nombre, { desde: 'gy' });   // costes.js

/* ---------- persistir (CR 702.79) e inmortal (CR 702.93), impresos o dados por otra carta (Mikaeus) ---------- */
const VUELVEN = [{ clave: 'persist', contador: '-1/-1', regla: '702.79a' }, { clave: 'undying', contador: '+1/+1', regla: '702.93a' }];
registrarDisparo({ tipo: 'zona', hacer: ev => {
  const q = ev.perm;
  if (!S.autoTriggers || !q || ev.a !== 'gy') return;
  for (const v of VUELVEN.filter(x => ev.era.claves.has(x.clave))) {   // como era justo antes de irse (CR 603.10a)
    const que = CLAVE_ES[v.clave], tenia = contadoresDe(q)[v.contador] || 0;
    if (tenia || ev.desaparece) { push(`${q.name}: ${que} no la devuelve`, 'note', [tenia ? F('note', `Tenía ${tenia === 1 ? 'un contador' : `${tenia} contadores`} ${v.contador}: no se dispara`, v.regla) : F('note', 'Es una ficha: deja de existir en el cementerio y no vuelve', '111.7')]); continue; }
    S.stack.push({ id: uid++, kind: 'trigger', name: `${q.name} — ${que}`, card: q.card, ctrl: q.ctrl, targets: '', effect: `Return it to the battlefield under its owner's control with a ${v.contador} counter on it.`, vuelveCon: { p: ev.p, nombre: ev.nombre, contador: v.contador, porque: v.regla }, auto: true });
    push(`⚡ Disparo: ${q.name} — ${que}`, 'note', [F('note', `No tenía contadores ${v.contador}: al resolverse vuelve al campo con uno`, v.regla, 'Vuelve bajo el control de su dueño. Si en respuesta alguien la saca del cementerio, no vuelve.')]);
    S.passes = 0;
  }
} });
registrarResolutor('vuelveCon', o => volverAlCampo(o.vuelveCon.p, o.vuelveCon.nombre, { contador: o.vuelveCon.contador, n: 1, porque: o.vuelveCon.porque }));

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
  if (!moverCarta(d.p, 'gy', d.nombre, 'ex')) return push(`${d.nombre}: ya no está en el cementerio`, 'note', [F('note', 'No se puede exiliar: no pasa nada', '603.12')]);
  const efecto = d.luego.charAt(0).toUpperCase() + d.luego.slice(1);
  S.stack.push({ id: uid++, kind: 'trigger', name: `${d.nombre} — cuando lo haces`, card: cardByName(d.nombre), ctrl: d.p, targets: '', effect: efecto, auto: true });
  S.passes = 0;
  return push(`Exilias ${d.nombre} de tu cementerio`, 'ok', [F('ok', `Se dispara «cuando lo haces»: ${textoLuego(d.luego)}`, '603.12', 'Es un disparo reflejo: va a la pila y se puede responder.')]);
}
