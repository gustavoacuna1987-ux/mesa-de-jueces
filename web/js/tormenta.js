/* =========================================================================
   LANZAR MUCHO (etapa 2e del laboratorio de combos, PLAN.md)
   - Tormenta (CR 702.40): una copia por cada hechizo lanzado antes este turno.
   - Escape (CR 702.138): lanzar desde el cementerio exiliando otras cartas de ahí.
   - «Discard your hand» como coste y «If this spell was kicked, … instead».
   ========================================================================= */

/* ---------- tormenta ---------- */
const vecesTormenta = card => fichaDe(card).claves.filter(c => c.nombre === 'storm').length;
/** Al lanzar: cada tormenta se dispara y ya sabe cuántos hechizos hubo antes, de cualquier jugador (CR 702.40a). */
function dispararTormenta(p, card, spellId) {
  const n = vecesTormenta(card);
  if (!S.autoTriggers || !n) return 0;
  const antes = (S.lanzados || []).filter(x => x.k === claveTurno()).length - 1, hechizo = S.stack.find(o => o.id === spellId);
  for (let i = 0; i < n; i++) {
    S.stack.push({ id: uid++, kind: 'trigger', name: `${card.n} — tormenta`, card, ctrl: p, targets: '', effect: 'Storm.', tormenta: { n: antes, de: spellId, foto: { ...hechizo } }, causeId: spellId, auto: true });
    push(`⚡ Disparo: ${card.n} — tormenta`, 'note', [F('note', `${antes === 1 ? 'Hubo 1 hechizo' : `Hubo ${antes} hechizos`} antes este turno: se ${antes === 1 ? 'copiará 1 vez' : `copiará ${antes} veces`}`, '702.40a', 'Cuenta los que lanzó cualquier jugador, también desde el cementerio. Las copias no se lanzan: no cuentan.')]);
  }
  S.passes = 0;
  return n;
}
registrarResolutor('tormenta', o => {
  const { n, de, foto } = o.tormenta, t = S.stack.find(x => x.id === de) || foto, f = [];   // aunque lo contrarresten, se copia como estaba (CR 608.2h)
  if (n < 1) return [F('note', 'No hubo hechizos antes: no hay copias', '702.40a')];
  for (let i = 0; i < n; i++) otrosObjetivos(copiaEnPila(t, o.ctrl, []));   // copiar.js
  f.push(F('ok', `${n === 1 ? 'Se pone 1 copia' : `Se ponen ${n} copias`} de ${t.card.n} en la pila`, '702.40a', 'Cada copia puede tener otro objetivo. No se lanzan: no disparan «cuando lanzas» ni suman tormenta (CR 707.10).'));
  return f;
});

/* ---------- escape ---------- */
definirCampo('escape', (card, x) => { const m = buscarEnFicha(x, RE_ESCAPE); return m && N_EN[m[2].toLowerCase()] ? { coste: m[1], n: N_EN[m[2].toLowerCase()] } : null; });
/** Underworld Breach: «Each nonland card in your graveyard has escape…». */
registrarLinea('daEscape', /^each (.+?) card in your graveyard has escape\. the escape cost is equal to the card's mana cost plus exile (\w+) other cards from your graveyard\.?$/i, { si: m => filtroEntendido(leerFiltro(m[1])) && !!N_EN[m[2].toLowerCase()] });
/** Las formas de escapar que tiene una carta en el cementerio de p: [{ coste, n, fuente }]. */
function escapesDe(p, card) {
  if (!card) return [];
  const suyo = fichaDe(card).escape, out = suyo ? [{ ...suyo, fuente: card.n }] : [];
  if (card.mc && !isType(card, 'land')) for (const q of S.bf[p] || []) {   // sin coste de maná no se puede pagar (CR 118.6)
    const m = lineaViva(q, 'daEscape');
    if (m && cumpleFiltroCarta(card, leerFiltro(m[1]))) out.push({ coste: card.mc, n: N_EN[m[2].toLowerCase()], fuente: q.name });
  }
  return out;
}
/** Las otras cartas del cementerio que se pueden exiliar: todas menos una copia de la que escapa. Las del combo que se está mirando van al final: «Elegir por mí» no gasta una pieza. */
function combustible(p, nombre) {
  const l = [...(S.gy[p] || [])], i = l.findIndex(x => norm(x) === norm(nombre)), pieza = n => !!S.combo && (S.combo.piezas || []).some(x => norm(x) === norm(n));
  if (i >= 0) l.splice(i, 1);
  return [...l.filter(n => !pieza(n)), ...l.filter(pieza)];
}
/** ¿Se puede lanzar así? Lo pregunta permisoCementerio (cementerio.js). */
function permisoEscape(p, card, esc) {
  const quedan = combustible(p, card.n);
  if (!(S.gy[p] || []).some(n => norm(n) === norm(card.n))) return F('err', `${card.n} no está en tu cementerio`, '702.138a');
  if (!escapesDe(p, card).some(x => x.coste === esc.coste && x.n === esc.n)) return F('err', `${card.n} no tiene escape`, '702.138a');
  const todas = esc.exilia.every(n => { const i = quedan.indexOf(n); if (i < 0) return false; quedan.splice(i, 1); return true; });
  if (!todas || esc.exilia.length !== esc.n) return F('err', `Para escapar hay que exiliar otras ${esc.n} cartas de tu cementerio (${combustible(p, card.n).length} disponibles)`, '702.138a', 'Es parte del coste: sin pagarlo entero no se puede lanzar (CR 601.2h).');
  return F('ok', `Escapa del cementerio: pagas ${esc.coste} y exilias ${esc.exilia.join(', ')}`, '702.138a', 'Escape es un coste alternativo: se paga en vez del coste de maná. Rige el mismo momento que desde la mano.');
}
/** Lanza una carta del cementerio por su escape. exilia: los nombres de las otras cartas que pagan. */
const lanzarConEscape = (p, nombre, exilia, k = 0) => lanzarDesdeMano(p, nombre, { desde: 'gy', escape: { ...(escapesDe(p, cardByName(nombre))[k] || { coste: '', n: 0 }), exilia } });
/** «This creature escapes with two +1/+1 counters on it.» */
registrarLinea('escapaCon', /^(.+?) escapes with (an?|two|three|four|five) (\+1\/\+1) counters? on it\.?$/i, { si: (m, card) => nombraA(m[1], card.n) });
registrarReemplazo({ tipo: 'entra', si: ev => !!ev.q.escapado && !!lineaDe(ev.q.card, 'escapaCon'), cambia: ev => {
  const m = lineaDe(ev.q.card, 'escapaCon'), n = cantidadEn(m[2]);
  entraConContadores(ev, m[3], n);
  return [F('ok', `${ev.q.name} escapó: entra con ${n === 1 ? 'un contador' : `${n} contadores`} ${m[3]}`, '702.138c')];
} });
/** «Sacrifice it unless it escaped» (Uro, Kroxa, Phlage). */
registrarFrase({ id: 'sacrificaSiNoEscapo', re: /^sacrifice it unless it escaped\.?$/i, en: ['trigger'], hacer: o => {
  const q = buscarPerm(o.srcPerm);
  if (!q) return [F('note', 'Ya no está en el campo: no hay nada que sacrificar', '400.7')];
  if (q.escapado) return [F('ok', `${q.name} escapó: se queda`, '702.138b')];
  moverPermanente(q.id, 'gy');
  return [F('ok', `Sacrificas ${q.name}: no escapó`, '701.21a')];
} });

/* ---------- «Discard your hand» como coste: Lion's Eye Diamond ---------- */
CLASES_COSTE.splice(CLASES_COSTE.findIndex(c => c.id === 'sacrificar'), 0, { id: 'descartarMano',
  leer: t => (/^discard your hand$/i.test(t) ? {} : null),
  falta: () => null,   // con la mano vacía también se paga
  pagar: c => { const l = [...S.hand[c.p]]; l.forEach(() => c.f.push(...hallazgosDe(moverCarta(c.p, 'hand', 0, 'gy')))); c.f.push(F('ok', l.length ? `Descartas tu mano: ${l.join(', ')}` : 'Tu mano está vacía: descartarla no cuesta nada', '602.2b')); },
  aviso: c => (S.hand[c.p].length ? `${quienPaga(c.p, 'Descartas', 'Descarta')} toda la mano (${S.hand[c.p].length})` : '') });

/* ---------- «If this spell was kicked, X [instead]» (CR 702.33d) ---------- */
const RE_SI_FUE_PATEADO = /^(.*?)\s*\bif this spell was kicked, ([^.]+\.)$/i;
/** Las dos versiones del texto: { sin, con }. null si no lo dice, o si no se sabe qué reemplaza. */
function versionesKicker(texto) {
  let hubo = false, mal = false;
  const lee = pagado => String(texto || '').split('\n').map(par => {
    const m = par.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().match(RE_SI_FUE_PATEADO);
    if (!m) return par;
    hubo = true;
    const otra = m[2].match(/^instead (.+)$/i) || m[2].match(/^(.+) instead\.$/i), may = t => t.charAt(0).toUpperCase() + t.slice(1).replace(/\.?$/, '.');
    if (!pagado) return m[1];
    if (!otra) return `${m[1]} ${may(m[2])}`;
    const dano = otra[1].match(/^it deals (\d+) damage\.?$/i);   // «Shivan Fire deals 2 damage to target creature. …it deals 4 damage instead»
    if (dano && (m[1].match(/deals \d+ damage/g) || []).length === 1) return m[1].replace(/deals \d+ damage/, `deals ${dano[1]} damage`);
    if (/\.\s/.test(m[1]) || !m[1] || /\b(?:that|those|it|them)\b/i.test(otra[1])) mal = true;
    return may(otra[1]);
  }).filter(Boolean).join('\n');
  const con = lee(true);
  return hubo && !mal ? { sin: lee(false), con } : null;
}
const fuePateado = o => !!((o.kicker || []).length || o.multikicker);
