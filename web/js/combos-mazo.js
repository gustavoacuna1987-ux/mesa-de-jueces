/* =========================================================================
   COMBOS Y MAZOS (sin pantalla):
   - combosDeMazo: qué combos de la lista ya tiene un mazo y a cuáles les falta una sola carta.
   - cortesDeCombo: en qué momentos un rival puede cortarlo. No está escrito a mano: Playmat juega el combo, saca una pieza
     (o contrarresta) cada vez que hay algo en la pila, sigue los pasos y mira si la vuelta todavía sale.
   `ayuda` (en cada combo, combos.js) dice qué cartas de la mesa no son piezas fijas:
     { de: [nombres], pide: 'texto', sirve: carta => bool, cuantas }   otra carta parecida también sirve
     { de, pide, mana: n }                                             aceleradores que den n de maná entre todos
     uno: cómo se llama a cualquiera de ellas cuando son varias
     { de, pide, siempre: true }                                       lo tiene cualquier mazo, o no es una carta: solo se avisa
   ========================================================================= */
const piezasDeCombo = c => [...new Set(c.cartas.map(x => x[0]))].filter(n => !(c.ayuda || []).some(a => a.de.includes(n)));

/* ---------- qué combos tiene un mazo ---------- */
/** Por qué esa carta no puede ir en el mazo, o ''. */
function noPuedeIr(card, leido, fk) {
  const F0 = FORMATS[fk] || FORMATS.any;
  if (fk !== 'any' && FORMATS[fk] && !(card.lg || []).includes(fk)) return `no es legal en ${F0.n}`;
  if (F0.cmd && leido.cmd.length) {
    const id = new Set(leido.cmd.flatMap(k => (k.ci || '').split('')));   // CR 903.4
    if ((card.ci || '').split('').some(k => !id.has(k))) return 'no es de los colores de tu comandante';
  }
  return '';
}
/** Un combo contra un mazo leído: { c, faltan: [nombres], ayudas: [{ pide, hay, faltan, siempre }], total: cuántas cartas faltan }. */
function comboEnMazo(c, leido) {
  const lista = [...leido.cmd.map(card => ({ card, qty: 1 })), ...leido.main], piezas = piezasDeCombo(c), son = new Set(piezas);
  const tiene = new Set(lista.map(x => x.card.n)), faltan = piezas.filter(n => !tiene.has(n)), otras = lista.filter(x => !son.has(x.card.n));
  const ayudas = (c.ayuda || []).map(a => {
    if (a.siempre) return { ...a, hay: [], faltan: 0 };
    if (a.mana) {
      const l = otras.map(x => perfilCarta(x.card)).filter(p => p.acelerador).sort((x, y) => y.mana - x.mana), hay = [];
      let n = 0; for (const p of l) if (n < a.mana) { n += p.mana; hay.push(p.n); }
      return { ...a, hay, faltan: Math.max(0, a.mana - n) };
    }
    const l = otras.filter(x => a.sirve(x.card)), n = l.reduce((s, x) => s + x.qty, 0);
    return { ...a, hay: l.sort((x, y) => a.de.includes(y.card.n) - a.de.includes(x.card.n) || (x.card.cmc || 0) - (y.card.cmc || 0)).map(x => x.card.n), faltan: Math.max(0, (a.cuantas || 1) - n) };
  });
  return { c, faltan, ayudas, total: faltan.length + ayudas.reduce((s, a) => s + a.faltan, 0) };
}
/** { tiene, falta: [a una carta], noCaben: [a una carta, pero esa no puede ir en este mazo] } */
function combosDeMazo(leido, fk) {
  const r = { tiene: [], falta: [], noCaben: [] };
  for (const c of COMBOS) {
    const x = comboEnMazo(c, leido);
    if (!x.total) { r.tiene.push(x); continue; }
    if (x.total > 1 || x.faltan.length === piezasDeCombo(c).length) continue;   // con ninguna de las piezas no es «te falta una»
    const card = x.faltan.length && cardByName(x.faltan[0]);
    x.porque = card ? noPuedeIr(card, leido, fk) : '';
    (x.porque ? r.noCaben : r.falta).push(x);
  }
  return r;
}

/* ---------- dónde se corta ---------- */
/** Corre fn con la mesa de combos prestada y deja todo como estaba. */
function sinTocarLaMesa(fn) {
  const txt = serializar(), combo = { ...COMBO }, mesa = { ...MESA };
  try { return fn(); } finally { restaurar(txt); Object.assign(COMBO, combo); Object.assign(MESA, mesa); }
}
/** El objeto de la pila, dicho en palabras. */
function nombreEnPila(o) {
  const copia = / \((?:ficha|copia)\)/.test(o.name), n = o.name.split(o.kind === 'trigger' ? ' — ' : ': ')[0].replace(/ \((?:ficha|copia)\)/g, '');
  if (o.kind === 'spell') return copia ? `la copia de ${n}` : n;
  return `${o.kind === 'trigger' ? 'el disparo' : 'la habilidad'} de ${copia ? `la copia de ${n}` : n}`;
}
/**
 * Juega el combo entero. En la respuesta número `cual` hace `corte()`; sin corte, devuelve los momentos.
 * Con corte devuelve { sigue, da }: si después de eso la vuelta todavía sale (o el combo todavía termina) y qué clases de cosas suma.
 */
function jugarConCorte(c, cual = -1, corte = null) {
  montarCombo(c);
  const l = pasosDelCombo(c), ini = (c.inicio || []).length, momentos = [];
  let k = 0, paso = 0;
  const J = Object.create(JUGAR);
  J.resuelve = function (veces = 1) {
    while (veces-- > 0) {
      const o = S.stack[S.stack.length - 1];
      if (!o) throw new Error('la pila está vacía');
      if (!corte) momentos.push(momentoDeCorte(c, paso));
      else if (k++ === cual) { corte(); if (S.stack[S.stack.length - 1] !== o) continue; }   // lo contrarrestaron: ya no hay nada que resolver ahí
      this.bien(actNoResponse());
    }
  };
  const hacer = i => { paso = i; l[i].h(J); };
  if (!corte) { l.forEach((_, i) => hacer(i)); return momentos; }
  let sigue = false, da = new Set();
  try {
    l.forEach((_, i) => hacer(i));
    if (!c.vuelta) sigue = !!finDeCombo();
    else {
      sigue = true;
      for (let v = 0; v < 2 && sigue; v++) { const antes = fotoDeCombo(); for (let i = ini; i < l.length; i++) hacer(i); const r = compararFotos(antes, fotoDeCombo()); sigue = !!r; da = new Set(Object.entries((r || {}).gana || {}).filter(x => x[1] > 0).map(x => x[0].split('|')[0])); }   // dos vueltas más: lo que quedaba en la pila no alcanza para fingir
    }
  } catch (e) { sigue = false; }
  return { sigue, da };
}
/** Lo que un rival puede tocar en este momento: las piezas en el campo, los hechizos de la pila y tu cementerio. */
function momentoDeCorte(c, paso) {
  const son = piezasDeCombo(c).concat((c.ayuda || []).filter(a => !a.siempre).flatMap(a => a.de)), tope = S.stack[S.stack.length - 1];
  const perms = S.bf.you.filter((q, i, l) => !q.token && son.includes(q.name) && l.findIndex(x => x.name === q.name && !x.token) === i);
  return { paso, sinBiblioteca: !!S.combo.biblioteca && !S.lib.you.length, que: nombreEnPila(tope), habilidad: tope.kind !== 'spell',
    perms: perms.map(q => ({ n: q.name, vuelve: (c.soloExilio || []).includes(q.name) || tieneClave(q, 'indestructible') || VUELVEN.some(v => tieneClave(q, v.clave) && !contadoresDe(q)[v.contador]) })),
    hechizos: [...new Set(S.stack.filter(o => o.kind === 'spell').map(o => o.name))], gy: S.gy.you.length > 0 };
}
/** Lo que suma una vuelta, por clase, para decir qué se pierde cuando sigue a medias. */
const DA_COMBO = { rival: 'les quita vidas a los oponentes', molida: 'muele a los oponentes', mana: 'da maná', vida: 'te da vidas', ficha: 'crea fichas', contador: 'pone contadores', mano: 'te da cartas' };
/**
 * Los momentos en que un rival puede responder: [{ paso, ques, corta, sigue, pierdes }].
 * corta: [{ k: 'sacar' | 'exiliar' | 'contra' | 'cementerio' | 'anular', n }] · sigue: [{ n, sin: [lo que la vuelta deja de dar] }] ·
 * pierdes: ya no tienes biblioteca, así que un corte ahí te cuesta la partida. Los momentos de un mismo paso que dan lo mismo van juntos.
 */
function cortesDeCombo(c) {
  if (!pasosDelCombo(c).length) return [];
  return sinTocarLaMesa(() => {
    const out = [], entera = jugarConCorte(c, -1, () => {}).da;
    jugarConCorte(c).forEach((m, i) => {
      const corta = [], sigue = [], deMesa = n => S.bf.you.find(q => q.name === n && !q.token);
      const probar = (k, n, corte) => { const r = jugarConCorte(c, i, corte); if (!r.sigue) corta.push({ k, n }); return r; };
      for (const { n, vuelve } of m.perms) {
        const r = probar('sacar', n, () => moverPermanente(deMesa(n).id, 'ex'));
        if (r.sigue) sigue.push({ n, sin: Object.keys(DA_COMBO).filter(x => entera.has(x) && !r.da.has(x)).map(x => DA_COMBO[x]) });
        else if (vuelve) corta[corta.length - 1].k = 'exiliar';   // indestructible, persistir, inmortal
      }
      for (const n of m.hechizos) probar('contra', n, () => quitarDeLaPila([...S.stack].reverse().find(o => o.name === n && o.kind === 'spell').id));
      if (m.gy) probar('cementerio', '', () => { while (S.gy.you.length) moverCarta('you', 'gy', 0, 'ex'); });
      if (m.habilidad) probar('anular', m.que, () => quitarDeLaPila(S.stack[S.stack.length - 1].id));
      const x = { paso: m.paso, ques: [m.que], corta, sigue, pierdes: m.sinBiblioteca && corta.length > 0 };
      const igual = y => JSON.stringify([y.paso, y.corta.filter(z => z.k !== 'anular').map(z => z.k + z.n).sort(), y.sigue.map(z => [z.n, z.sin]).sort(), y.pierdes]), ya = out.find(y => igual(y) === igual(x));
      if (!ya) { out.push(x); return; }
      if (!ya.ques.includes(m.que)) ya.ques.push(m.que);
      ya.corta.push(...corta.filter(z => z.k === 'anular' && !ya.corta.some(w => w.k === 'anular' && w.n === z.n)));
    });
    return out;
  });
}
