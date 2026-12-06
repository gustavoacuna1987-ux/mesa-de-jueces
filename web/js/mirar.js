/* =========================================================================
   MIRAR LAS DE ARRIBA Y TOMAR UNA (paso 6 de PLAN.md)
   Ancient Stirrings, Herald's Horn y Matter Reshaper. Con partida en curso Playmat conoce tu
   biblioteca: muestra las cartas y pregunta cuál tomar (solo las que cumplen).
   ========================================================================= */

const N_MIRAR = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const RE_MIRAR_TOMAR = /look at the top (one|two|three|four|five|six|seven|\d+) cards? of your library\. you may reveal an? ([\w ,-]+?) card from among them and put (?:it|that card) into your hand\. (?:then )?put the rest on the bottom of your library in (?:any|a random) order\.?/i;
const RE_MIRAR_TIPO = /look at the top card of your library\. if it's a creature card of the chosen type, you may reveal it and put it into your hand\.?/i;
const RE_REVELAR_CAMPO = /reveal the top card of your library\. you may put that card onto the battlefield if it's a permanent card with mana value (\d+) or less\. otherwise, put that card into your hand\.?/i;
/** Las tres frases que este archivo entiende (el mapa de cobertura las descuenta). */
const RE_MIRAR_TODOS = [RE_MIRAR_TOMAR, RE_MIRAR_TIPO, RE_REVELAR_CAMPO];

const textoPlano = t => String(t || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const cumplePalabras = (c, filtro) => !!c && filtro.trim().split(/\s+/).every(w => descriptorMatches(c, w));
function esDelTipo(c, tipo) {
  if (!c || !tipo || !isType(c, 'creature')) return false;
  return norm(c.tl || '').split(/[\s—-]+/).includes(norm(tipo)) || /\bchangeling\b/i.test(fullText(c) || '');
}

/** Al resolverse: si el efecto es uno de estos, deja la decisión y devuelve los avisos; si no, null. */
function resolverMirar(o) {
  const t = textoPlano(typeof textoQueResuelve === 'function' ? textoQueResuelve(o) : effectSource(o));
  const p = o.ctrl, fuente = o.card ? o.card.n : o.name.split(' — ')[0];
  let m, d = null;
  if ((m = t.match(RE_MIRAR_TOMAR))) d = { n: N_MIRAR[m[1].toLowerCase()] || +m[1], elige: m[2].trim(), resto: 'fondo', destinos: ['hand'], puedes: true, regla: '401.4' };
  else if (RE_MIRAR_TIPO.test(t)) d = { n: 1, tipoElegido: true, resto: 'arriba', destinos: ['hand'], puedes: true, regla: '701.20a' };
  else if ((m = t.match(RE_REVELAR_CAMPO))) d = { n: 1, mvMax: +m[1], resto: 'hand', destinos: ['bf', 'hand'], puedes: false, regla: '701.20a' };
  if (!d) return null;
  if (!hayBiblioteca(p) || !S.lib[p].length)
    return [F('note', `${fuente}: sin partida en curso Playmat no conoce tu biblioteca; mira las de arriba en la mesa`, d.regla)];
  const cartas = S.lib[p].slice(0, d.n);
  let elegibles, motivo = '';
  if (d.elige) { elegibles = cartas.map((n, i) => (cumplePalabras(cardByName(n), d.elige) ? i : -1)).filter(i => i >= 0); motivo = d.elige; }
  else if (d.tipoElegido) {
    const src = o.srcPerm ? buscarPerm(o.srcPerm) : null, tipo = src && src.tipo;
    if (!tipo) return [F('warn', `${fuente}: no sé qué tipo elegiste; mira la de arriba en la mesa`, '607.2a')];
    elegibles = esDelTipo(cardByName(cartas[0]), tipo) ? [0] : [];
    motivo = `criatura ${tipo}`;
  } else elegibles = [0];
  if (d.mvMax != null) {   // Matter Reshaper: si no puede ir al campo, va directo a la mano
    const c = cardByName(cartas[0]), alCampo = c && isPermanentSpell(c) && (c.cmc || 0) <= d.mvMax;
    if (!alCampo) {
      S.lib[p].shift(); S.hand[p].push(cartas[0]);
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
  const vistas = S.lib[p].splice(0, d.cartas.length);
  const tomada = k != null ? vistas.splice(k, 1)[0] : null;
  if (tomada && destino === 'hand') { S.hand[p].push(tomada); f.push(F('ok', `Revelas ${tomada} y va a tu mano`, '701.20a')); }
  if (d.resto === 'arriba') S.lib[p].unshift(...vistas);
  else if (d.resto === 'fondo') { S.lib[p].push(...vistas); if (vistas.length) f.push(F('ok', `Al fondo de tu biblioteca: ${vistas.join(', ')}`, '401.4')); }
  else if (d.resto === 'hand') { S.hand[p].push(...vistas); vistas.forEach(n => f.push(F('ok', `${n} va a tu mano`, '701.20a'))); }
  if (!tomada && d.puedes) f.push(F('ok', d.resto === 'fondo' ? 'No tomas ninguna' : 'No la tomas: queda arriba', '608.2'));
  const e = push(`${d.fuente}: ${tomada ? (destino === 'bf' ? `${tomada} al campo` : `${tomada} a la mano`) : 'no tomas ninguna'}`, 'ok', f);
  if (tomada && destino === 'bf') {
    const q = agregarAlCampo(p, tomada, { sick: true });
    f.push(F('ok', `${tomada} entra al campo`, '701.20a'));
    f.push(...alEntrar(q));
    fireTriggers({ type: 'etb', perm: q, ctrl: p }, null);
  }
  return e;
}
