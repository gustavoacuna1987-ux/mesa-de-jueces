/* =========================================================================
   QUÉ ENTIENDE PLAYMAT DE CADA CARTA
   Recorre el texto de una carta y dice, habilidad por habilidad, si el motor
   la hace solo, a medias o hay que hacerla a mano. Lo usan:
   - el aviso al resolver («Playmat no sabe hacer esto: hazlo a mano»),
   - el aviso al entrar al campo (habilidades que no aplica solo),
   - el mapa «Qué entiende Playmat» de la vista Mazos.
   Es un módulo sin interfaz: solo lee texto y las reglas que ya conoce el motor.
   ========================================================================= */

/* ---------- momentos: ¿el motor detecta cuándo se dispara? ---------- */
/** { ok, parcial, motivo } para la condición de un disparo («Whenever you cast…») de la carta con ese nombre. */
function momentoDe(cond, nombre = '') {
  const c = String(cond || '').toLowerCase().trim();
  if (/^when you cast this spell$/.test(c)) return { ok: true };
  if (/^when you cast this spell and whenever this \w+ attacks$/.test(c)) return { ok: true };
  if (/^when(?:ever)? (?:you|an opponent|another player|a player|each player|one or more opponents) casts? /.test(c)) return { ok: true };
  if (quienSale(cond, nombre)) return { ok: true };   // motor-disparos.js
  if (/\bleaves?\b/.test(c)) return { ok: false, motivo: `No detecta cuándo sale del campo: «${cond}»` };
  if (cuandoEntendido(cond, nombre)) return { ok: true };   // biblioteca.js
  if (/\benters\b/.test(c)) return { ok: true };
  if (/\battacks\b/.test(c) && /^when/.test(c)) return { ok: true };
  if (/^at the beginning of /.test(c)) return { ok: true };
  if (/\b(dies|is put into a graveyard)\b/.test(c)) return { ok: true };
  if (/^whenever you attack$/.test(c)) return { ok: true };
  if (/^whenever one or more \+1\/\+1 counters are put on this \w+$/.test(c)) return { ok: true };
  if (RE_CUANDO_VIDA.test(c) || condicionActivaEntendida(c)) return { ok: true };   // motor-disparos.js
  if (/^whenever you tap a permanent for \{c\}$/.test(c)) return { ok: true };
  return { ok: false, motivo: `No detecta este momento: «${cond}»` };
}

/* ---------- habilidades estáticas y palabras clave ---------- */
const CLAVE_SI = ['ward', 'evoke', 'devoid', 'flying', 'reach', 'menace', 'haste', 'vigilance', 'defender', 'flash', 'equip', 'enchant',
  'annihilator', 'trample', 'deathtouch', 'lifelink', 'first strike', 'double strike', 'indestructible',   // paso 4: combate.js
  'kicker',   // paso 5: lanzar.js
  'multikicker',   // paso 8: lanzar.js
  'cascade',   // paso 10: cascada.js
  'storm', 'escape',   // etapa 2e: tormenta.js
  'bloodthirst', 'soulbond',   // paso 16: lanzar.js
  'persist', 'undying', 'intimidate'];   // cementerio.js, motor-reglas.js
const CLAVE_AVISA = ['hexproof', 'shroud', 'protection'];
/** Palabras clave que solo cuentan fuera del campo (al lanzar, desde la mano): no se avisan al entrar. */
const CLAVE_FUERA_DEL_CAMPO = ['cycling', 'basic landcycling', 'landcycling', 'evoke', 'kicker', 'multikicker', 'cascade', 'storm', 'escape', 'emerge', 'flash', 'enchant'];
const nombreClave = k => { const m = k.trim().match(PALABRAS_CLAVE); return m ? m[0].toLowerCase().replace(/ from$/, '') : /^enchant\b/i.test(k) ? 'enchant' : k.toLowerCase(); };

/** Entiende una parte o nada. */
const estadoParcial = ef => (ef.faltan.length < ef.total ? 'parcial' : 'no');
/** Junta los planes de una habilidad con modos. */
const juntar = planes => ({ faltan: planes.flatMap(x => x.faltan), total: planes.reduce((n, x) => n + x.total, 0) });

/* ---------- la carta completa ---------- */
const COBERTURA = new Map();
/**
 * Habilidades de una carta y si el motor las hace: [{ tipo, texto, estado: 'si'|'parcial'|'no', motivo, enCampo }].
 * tipo: 'disparo' | 'activada' | 'hechizo' | 'estática' | 'clave'. enCampo: importa mientras está en el campo.
 */
function coberturaCarta(card) {
  if (!card) return [];
  if (!COBERTURA.has(card.n)) COBERTURA.set(card.n, leerCobertura(card));
  return COBERTURA.get(card.n);
}
function leerCobertura(card) {
  const out = [];
  const habs = habilidadesActivadas(card);
  const esHechizo = /\b(instant|sorcery)\b/i.test(card.tl || '');
  const pars = fichaDe(card).parrafos;
  for (let i = 0; i < pars.length; i++) {
    const par = pars[i];
    if (/^[•●▪]/.test(par) && out.length && out[out.length - 1].modos) continue;   // viñeta de una habilidad con modos
    const sinNombre = par.replace(RE_PALABRA_HABILIDAD, '');
    const cl = RE_EMPIEZA_DISPARO.test(sinNombre) ? splitClause(par) : null;
    if (cl) {
      const mo = momentoDe(cl.cond, card.n);
      const ck = /^when you cast this spell$/i.test(cl.cond.trim()) ? condicionKicker(cl.effect) : null;   // lanzar.js
      const modos = (triggerClauses(card).find(x => x.raw === cl.raw) || {}).modos;   // lanzar.js
      const ef = modos ? juntar(modos.opciones.map(e => leerEfecto(conNombrePropio(e, card)))) : leerEfecto(conNombrePropio(ck ? ck.resto : efectoParaLeer(cl), card));
      const estado = !mo.ok ? 'no' : ef.faltan.length ? estadoParcial(ef) : 'si';
      const motivo = !mo.ok ? mo.motivo : ef.faltan.length ? `No sabe hacer: «${conSuNombre(ef.faltan.join(' '), card)}»` : '';
      out.push({ tipo: 'disparo', texto: par, estado, motivo, enCampo: !/^when you cast this spell/i.test(cl.cond), momentoNo: !mo.ok, ...(modos ? { modos: true } : {}) });
      continue;
    }
    const h = habs.find(x => sinNombre === x.texto || par.endsWith(x.texto));
    if (h) {
      const sinCobrar = partesDeCoste({ name: card.n, card }, h).filter(c => c.clase === 'otro').map(c => `«${c.texto}»`).join(' y ');   // costes.js
      const limite = restriccionSinRevisar(par) || limiteDeUso(h), costeAMano = sinCobrar ? `El coste pide ${sinCobrar}: hazlo a mano` : limite ? `No revisa cuándo se puede activar: «${limite}»` : '';   // dinamicas.js
      if (h.tipo === 'mana') {
        const ok = /commander's color identity/i.test(h.efecto) || (typeof opcionesDeMana === 'function' && opcionesDeMana(h.efecto, 'you').length) || (typeof manaCombinacion === 'function' && manaCombinacion(h.efecto)) || manaQueAgrega(h.efecto) || RE_MANA_IMPRONTA.test(h.efecto) || !!leerManaContado(h.efecto, card.n) || RE_MANA_POR_CONTADOR.test(h.efecto.trim());
        out.push({ tipo: 'activada', texto: par, estado: !ok ? 'no' : costeAMano ? 'parcial' : 'si', motivo: ok ? costeAMano : 'No sabe cuánto maná agrega: anótalo en la reserva' });
      } else {
        const efectos = h.modos ? h.modos : [h.efecto];
        const r = efectos.map(e => leerEfecto(conNombrePropio(e, card), { kind: 'ability', lealtad: h.tipo === 'loyalty' })), junto = juntar(r);
        const estado = junto.faltan.length ? estadoParcial(junto) : costeAMano ? 'parcial' : 'si';
        out.push({ tipo: 'activada', texto: par, estado, motivo: junto.faltan.length ? `No sabe hacer: «${conSuNombre(junto.faltan.join(' '), card)}»` : costeAMano, modos: !!h.modos });
      }
      continue;
    }
    const modal = esHechizo && RE_MODOS_HECHIZO.test(par) ? modosDeHechizo(card) : null;   // lanzar.js
    if (modal) {   // «Choose three.» + viñetas: una sola habilidad, como las activadas con modos
      const ef = juntar(modal.opciones.map(e => leerEfecto(e, { kind: 'spell' }))), otra = par.match(/\bif [^.]*\binstead\b/i);
      if (otra) { ef.faltan.push(otra[0]); ef.total++; }   // «If you control a commander…, you may choose both instead»
      out.push({ tipo: 'hechizo', texto: par, estado: ef.faltan.length ? estadoParcial(ef) : 'si', motivo: ef.faltan.length ? `No sabe hacer: «${ef.faltan.join(' ')}»` : '', modos: true });
      continue;
    }
    if (esHechizo && !esLineaClave(par) && !lineaConocida(card, par)) {
      const ef = fichaDe(card).dosMitades ? { faltan: [par], total: 1 } : leerEfecto(par, { kind: 'spell' });
      out.push({ tipo: 'hechizo', texto: par, estado: ef.faltan.length ? estadoParcial(ef) : 'si', motivo: ef.faltan.length ? `No sabe hacer: «${ef.faltan.join(' ')}»` : '' });
      continue;
    }
    if (esLineaClave(par)) {
      for (const k of piezasClave(par)) {
        const nk = nombreClave(k);
        const estado = CLAVE_SI.includes(nk) || /cycling$/.test(nk) || (nk === 'protection' && proteccionConocida(k)) ? 'si' :   // ciclo: lanzar.js (paso 11); protección: caracteristicas.js (paso 16)
           CLAVE_AVISA.includes(nk) ? 'parcial' : 'no';
        out.push({ tipo: 'clave', texto: k.trim(), estado, motivo: estado === 'parcial' ? 'Solo avisa al elegir objetivos' : estado === 'no' ? 'No la aplica solo' : '', enCampo: !CLAVE_FUERA_DEL_CAMPO.includes(nk) });
      }
      continue;
    }
    const ok = lineaConocida(card, par);   // ficha.js
    const dadas = ok ? habilidadesQueDa(par).flatMap(t => leerCobertura(cartaDeTexto(t))).filter(h => h.estado !== 'si') : [];
    if (dadas.length) { out.push({ tipo: 'estática', texto: par, estado: dadas.some(h => h.estado === 'no') ? 'no' : 'parcial', motivo: `En la habilidad que da: ${dadas[0].motivo.replace(/^./, x => x.toLowerCase())}`, enCampo: true }); continue; }
    const sobra = ok ? sobraDeUnida(par) : [];   // caracteristicas.js
    out.push({ tipo: 'estática', texto: par, estado: sobra.length ? 'parcial' : ok ? 'si' : 'no', motivo: sobra.length ? `No aplica «${sobra.join('», «')}»` : ok ? '' : 'No la aplica solo: tenla en cuenta', enCampo: !/^this spell\b/i.test(par) });
  }
  return out;
}
/** Resumen de un mazo: { si, parcial, no, total, cartas: [{ card, qty, habs }] } ordenado de peor a mejor. */
function coberturaMazo(leido) {
  const lista = [...leido.cmd.map(card => ({ qty: 1, card })), ...leido.main];
  const r = { si: 0, parcial: 0, no: 0, total: 0, cartas: [] };
  const peso = x => x.habs.filter(h => h.estado === 'no').length * 10 + x.habs.filter(h => h.estado === 'parcial').length;
  for (const x of lista) {
    const habs = coberturaCarta(x.card);
    if (!habs.length) continue;
    for (const h of habs) { r[h.estado]++; r.total++; }
    r.cartas.push({ card: x.card, qty: x.qty, habs });
  }
  r.cartas.sort((a, b) => peso(b) - peso(a) || a.card.n.localeCompare(b.card.n));
  return r;
}
/** Al entrar al campo: un aviso con lo que el motor no aplica solo de este permanente. [] si no falta nada. */
function avisoAlEntrar(q) {
  if (!q || !q.card || q.token) return [];
  const falta = coberturaCarta(q.card).filter(h => h.estado === 'no' && h.enCampo && (h.tipo === 'estática' || h.tipo === 'clave' || h.momentoNo));
  if (!falta.length) return [];
  return [F('warn', `Playmat no aplica solo: ${falta.slice(0, 3).map(h => `«${h.texto.length > 70 ? h.texto.slice(0, 68) + '…' : h.texto}»`).join(', ')}${falta.length > 3 ? ` y ${falta.length - 3} más` : ''}`, null,
    'Tenlo en cuenta en la mesa. El mapa «Qué entiende Playmat» (vista Mazos) muestra todas las habilidades de tus cartas.')];
}
/** Al resolverse: un aviso con lo que el motor no sabe hacer de este objeto. [] si lo hace todo. */
function avisoNoEntiende(o) {
  const { faltan } = planDe(o);
  if (!faltan.length) return [];
  return [F('warn', `Playmat no sabe hacer esto solo: «${conSuNombre(faltan.join(' '), o.card).replace(/\.$/, '')}». Hazlo a mano en la mesa`, '608.2',
    'Al resolverse se siguen sus instrucciones en orden. Lo que Playmat no entiende queda para ti; si algo no calza, usa Deshacer.')];
}
