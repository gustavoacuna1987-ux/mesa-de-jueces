/* =========================================================================
   MIRAR LAS DE ARRIBA Y TOMAR UNA (paso 6 de PLAN.md)
   Ancient Stirrings, Herald's Horn y Matter Reshaper. Con partida en curso Playmat conoce tu
   biblioteca: muestra las cartas y pregunta cuál tomar (solo las que cumplen).
   ========================================================================= */

const N_MIRAR = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const RE_MIRAR_TOMAR = /look at the top (one|two|three|four|five|six|seven|\d+) cards? of your library\. you may reveal an? ([\w ,-]+?) card from among them and put (?:it|that card) into your hand\. (?:then )?put the rest on the bottom of your library in (?:any|a random) order\.?/i;
const RE_MIRAR_TIPO = /look at the top card of your library\. if it's a creature card of the chosen type, you may reveal it and put it into your hand\.?/i;
const RE_REVELAR_CAMPO = /reveal the top card of your library\. you may put that card onto the battlefield if it's a permanent card with mana value (\d+) or less\. otherwise, put that card into your hand\.?/i;
/** Devourer of Destiny (paso 9): mira 4, puedes dejar una arriba y el resto se exilia. */
const RE_MIRAR_DEJAR = /look at the top (one|two|three|four|five|six|seven|\d+) cards of your library\. you may put one of those cards back on top of your library\. exile the rest\.?/i;
const cuantasMira = w => N_MIRAR[w.toLowerCase()] || +w;
/** Cada frase dice cuántas mira, cuáles puedes tomar, dónde van y qué pasa con el resto. */
for (const [id, re, lee] of [
  ['mirarTomar', RE_MIRAR_TOMAR, m => ({ n: cuantasMira(m[1]), elige: m[2].trim(), resto: 'fondo', destinos: ['hand'], puedes: true, regla: '401.4' })],
  ['mirarTipo', RE_MIRAR_TIPO, () => ({ n: 1, tipoElegido: true, resto: 'arriba', destinos: ['hand'], puedes: true, regla: '701.20a' })],
  ['revelarCampo', RE_REVELAR_CAMPO, m => ({ n: 1, mvMax: +m[1], resto: 'hand', destinos: ['bf', 'hand'], puedes: false, regla: '701.20a' })],
  ['mirarDejar', RE_MIRAR_DEJAR, m => ({ n: cuantasMira(m[1]), todas: true, resto: 'ex', destinos: ['arriba'], puedes: true, regla: '401.4' })],
]) registrarFrase({ id, re, en: ['trigger', 'ability', 'spell'], decide: true, hacer: (o, m) => resolverMirar(o, lee(m)) });

const textoPlano = t => String(t || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const cumplePalabras = (c, filtro) => !!c && filtro.trim().split(/\s+/).every(w => descriptorMatches(c, w));
function esDelTipo(c, tipo) {
  if (!c || !tipo || !isType(c, 'creature')) return false;
  return norm(c.tl || '').split(/[\s—-]+/).includes(norm(tipo)) || has(c, 'changeling');
}

/** Al resolverse: mira (o revela) las de arriba y deja la decisión de cuál tomar. */
function resolverMirar(o, d) {
  const p = o.ctrl, fuente = o.card ? o.card.n : o.name.split(' — ')[0];
  if (!hayBiblioteca(p) || !S.lib[p].length)
    return [F('note', `${fuente}: sin partida en curso Playmat no conoce tu biblioteca; mira las de arriba en la mesa`, d.regla)];
  const cartas = S.lib[p].slice(0, d.n);
  let elegibles, motivo = '';
  if (d.todas) elegibles = cartas.map((_, i) => i);
  else if (d.elige) { elegibles = cartas.map((n, i) => (cumplePalabras(cardByName(n), d.elige) ? i : -1)).filter(i => i >= 0); motivo = d.elige; }
  else if (d.tipoElegido) {
    const src = o.srcPerm ? buscarPerm(o.srcPerm) : null, tipo = src && src.tipo;
    if (!tipo) return [F('warn', `${fuente}: no sé qué tipo elegiste; mira la de arriba en la mesa`, '607.2a')];
    elegibles = esDelTipo(cardByName(cartas[0]), tipo) ? [0] : [];
    motivo = `criatura ${tipo}`;
  } else elegibles = [0];
  if (d.mvMax != null) {   // Matter Reshaper: si no puede ir al campo, va directo a la mano
    const c = cardByName(cartas[0]), alCampo = c && isPermanentSpell(c) && (c.cmc || 0) <= d.mvMax;
    if (!alCampo) {
      moverDeArriba(p, 1, 'hand');
      return [F('ok', `Revelas ${cartas[0]}: ${c && isPermanentSpell(c) ? `vale ${c.cmc}, más de ${d.mvMax}` : 'no es un permanente'}, así que va a tu mano`, '701.20a')];
    }
  }
  if (!elegibles.length && d.puedes) {
    return [F('ok', `Miras ${cartas.join(', ')}: ninguna es ${motivo}${d.resto === 'fondo' ? '; van al fondo' : ', queda arriba'}`, d.regla)].concat(d.resto === 'fondo' ? alFondo(p, cartas.length) : []);
  }
  decisionPendiente(o, { tipo: 'tomarArriba', cartas, elegibles, destinos: d.destinos, resto: d.resto, puedes: d.puedes, motivo, fuente });
  return [F('warn', `${fuente}: miras ${cartas.length === 1 ? 'la de arriba' : `las ${cartas.length} de arriba`}; elige qué hacer`, d.regla, 'Solo tú ves estas cartas, salvo la que reveles.')];
}
/** Manda al fondo las n de arriba, en el mismo orden (CR 401.4: el orden lo eliges tú). */
function alFondo(p, n) {
  const fuera = S.lib[p].splice(0, n);
  S.lib[p].push(...fuera);
  return fuera.length ? [F('ok', `${fuera.length === 1 ? 'Va' : 'Van'} al fondo de tu biblioteca: ${fuera.join(', ')}`, '401.4')] : [];
}
/** Cumple «tomar una»: k = índice en d.cartas (o null para no tomar), destino 'hand' | 'bf'. */
function cumplirTomarArriba(id, k, destino) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Mirar las de arriba', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  const f = [];
  if (k == null && !d.puedes) return push(d.fuente, 'err', [F('err', 'Esta carta no es opcional: elige dónde va', '608.2')]);
  if (k != null && (!d.elegibles.includes(k) || !d.destinos.includes(destino))) return push(d.fuente, 'err', [F('err', 'Esa carta no se puede tomar así', '608.2')]);
  const p = d.p, arriba = S.lib[p].slice(0, d.cartas.length);
  if (arriba.join('|') !== d.cartas.join('|')) f.push(F('warn', 'La biblioteca cambió desde que miraste: se usan las de arriba de ahora', '608.2'));
  quitarPend(id);
  const vistas = arriba, tomada = k != null ? vistas.splice(k, 1)[0] : null;
  if (tomada) {   // la tomada sale (o queda arriba); después, las demás
    const ev = moverCarta(p, 'lib', k, { bf: 'pila', arriba: 'pila' }[destino] || destino);
    f.push(...hallazgosDe(ev));
  }
  if (tomada && destino === 'hand') { f.push(F('ok', `Revelas ${tomada} y va a tu mano`, '701.20a')); }
  if (d.resto === 'fondo') { const l = S.lib[p].splice(0, vistas.length); S.lib[p].push(...(d.azar ? barajarLista(l) : l)); if (vistas.length) f.push(F('ok', `Al fondo de tu biblioteca${d.azar ? ', en orden al azar' : ''}: ${vistas.join(', ')}`, '401.4')); }
  else if (d.resto === 'hand') { moverDeArriba(p, vistas.length, 'hand'); vistas.forEach(n => f.push(F('ok', `${n} va a tu mano`, '701.20a'))); }
  else if (d.resto === 'ex') { moverDeArriba(p, vistas.length, 'ex'); if (vistas.length) f.push(F('ok', `Se exilian: ${vistas.join(', ')}`, '406.3', 'Quedan boca arriba en el exilio.')); }
  if (tomada && destino === 'arriba') { S.lib[p].unshift(tomada); f.push(F('ok', `Dejas ${tomada} arriba de tu biblioteca: la robas en tu próximo robo`, '401.4')); }
  if (!tomada && d.puedes) f.push(F('ok', d.resto === 'fondo' ? 'No tomas ninguna' : d.resto === 'ex' ? 'No dejas ninguna arriba' : 'No la tomas: queda arriba', '608.2'));
  const e = push(`${d.fuente}: ${tomada ? (destino === 'bf' ? `${tomada} al campo` : destino === 'arriba' ? `${tomada} queda arriba` : `${tomada} a la mano`) : d.resto === 'ex' ? 'se exilian todas' : 'no tomas ninguna'}`, 'ok', f);
  if (tomada && destino === 'bf') {
    const x = entrar(p, tomada, { sick: true });
    f.push(F('ok', `${tomada} entra al campo`, '701.20a'), ...hallazgosDe(x));
    disparar(x);
  }
  return e;
}

/* ---------- revelar desde la mano inicial (paso 9: Devourer of Destiny, CR 103.6b) ---------- */
registrarLinea('revelarInicial', /^you may reveal this card from your opening hand\. if you do, at the beginning of your first upkeep, (.+)$/i,
  { mapa: m => !leerEfecto(m[1]).faltan.length });
const efectoRevelada = card => { const m = lineaDe(card, 'revelarInicial'); return m ? m[1] : null; };
/** Cartas de la mano que se pueden revelar al quedarse con ella (sin repetir nombre: cada copia se cuenta aparte). */
const revelablesIniciales = p => (S.hand[p] || []).filter(n => efectoRevelada(cardByName(n)));
/** Al quedarse con la mano: anota las reveladas (siguen en la mano, CR 701.20b). */
function revelarIniciales(p, nombres, f) {
  const quedan = [...S.hand[p]], ok = [];
  for (const n of nombres) { const i = quedan.findIndex(x => norm(x) === norm(n)); if (i >= 0 && efectoRevelada(cardByName(n))) { quedan.splice(i, 1); ok.push(n); } }
  if (!ok.length) return;
  S.partida.revelados = [...(S.partida.revelados || []), ...ok.map(nombre => ({ p, nombre }))];
  f.push(F('ok', `${quien(p, 'Revelas', 'revela')} ${ok.join(' y ')} de la mano inicial`, '103.6b', 'Sigue en la mano. Al empezar tu primer mantenimiento se dispara su habilidad.'));
}
/** Al empezar el primer mantenimiento de p: sus cartas reveladas disparan (CR 603.2). */
function dispararReveladas(p, f) {
  const lista = (S.partida && S.partida.revelados) || [];
  const mias = lista.filter(x => x.p === p);
  if (!mias.length) return;
  S.partida.revelados = lista.filter(x => x.p !== p);
  for (const x of mias) {
    const card = cardByName(x.nombre);
    S.stack.push({ id: uid++, kind: 'trigger', name: `${x.nombre} — revelada en la mano inicial`, card, ctrl: p, targets: '', effect: efectoRevelada(card) });
    f.push(F('warn', `Se dispara ${x.nombre}: la revelaste en la mano inicial`, '603.2', 'Está en la pila: resuélvela para mirar las de arriba de tu biblioteca.'));
  }
  S.priority = p; S.passes = 0;
}
