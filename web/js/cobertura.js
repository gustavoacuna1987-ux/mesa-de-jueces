/* =========================================================================
   QUÉ ENTIENDE PLAYMAT DE CADA CARTA
   Recorre el texto de una carta y dice, habilidad por habilidad, si el motor
   la hace solo, a medias o hay que hacerla a mano. Lo usan:
   - el aviso al resolver («Playmat no sabe hacer esto: hazlo a mano»),
   - el aviso al entrar al campo (habilidades que no aplica solo),
   - el mapa «Qué entiende Playmat» de la vista Mazos.
   Es un módulo sin interfaz: solo lee texto y las reglas que ya conoce el motor.
   ========================================================================= */

/** Oraciones que no son instrucciones (restricciones y conectores que el motor ya trata). */
const RE_NO_ES_INSTRUCCION = [
  /^activate only\b/i, /^spend this mana only\b/i, /^(?:,?\s*)?(?:then )?shuffle\.?$/i,
  /^it'?s still a land\.?$/i, /^[\s.,;—-]*$/, /^(?:it|they) (?:has|have) "/i,   // habilidades de la ficha creada
  /^add an additional \{C\}\.?$/i,   // Forsaken Monument: lo suma al girar para maná (mesa-estado.js, CR 605.1b)
];
/** Restos de una oración ya leída por otra regla («this way.»): menos de tres palabras. */
const esResto = s => s.replace(/[^\w\s{}]/g, ' ').trim().split(/\s+/).filter(Boolean).length < 3;
/** Efectos especiales que resuelve dinamicas.js (mismo orden y condiciones que efectosEspeciales). */
function reglasEspeciales(kind, lealtad) {
  const L = [];
  if (kind === 'ability') L.push([RE_DOBLAR_PERM, 'si'], [RE_DOBLAR_JUGADOR, 'si']);   // contadores de jugador: mesa-estado.js
  if (kind === 'ability' && lealtad) L.push([RE_MANA_LEALTAD, 'si']);
  if (kind === 'ability') L.push([RE_EQUIPAR, 'si']);
  L.push([RE_IMPRONTA, 'si'], [RE_DEVOLVER_IMPRONTA, 'si'], [RE_ADIVINAR, 'si'], [RE_BUSCAR_ARRIBA, 'si'],
    [RE_BUSCAR_VARIAS, 'si'], [RE_BUSCAR, 'si'], [RE_CONTADORES, 'si']);
  return L;
}
/** Parte un efecto en oraciones, sin el texto recordatorio. */
const oracionesDe = efecto => String(efecto || '').replace(/\([^)]*\)/g, ' ').split(/(?<=\.)\s+/).map(s => s.trim()).filter(Boolean);
/**
 * Lo que el motor NO sabe hacer de un efecto que se resuelve (disparo, habilidad o hechizo).
 * Devuelve { faltan: [oraciones], parcial: bool }. faltan vacío = lo hace todo.
 */
function queNoEntiende(efecto, { kind = 'trigger', lealtad = false } = {}) {
  let resto = String(efecto || '').replace(/\([^)]*\)/g, ' ');
  if (kind !== 'spell') {
    const a = analyseEffect(resto);
    if (a.copy || a.copyAbil) return { faltan: [], parcial: false };   // copias: las maneja la pila (CR 707.10)
  }
  let parcial = false;
  if (typeof RE_MIRAR_TODOS !== 'undefined') { resto = resto.replace(/[ \t]+/g, ' '); for (const re of RE_MIRAR_TODOS) resto = resto.replace(re, ' '); }   // mirar.js
  if (typeof RE_UGIN_MAS !== 'undefined' && RE_UGIN_MAS.test(resto.trim())) resto = ' ';   // +1 de Ugin (cascada.js)
  if (typeof RE_EXILIA_RIVAL !== 'undefined') resto = resto.replace(RE_EXILIA_RIVAL, ' ');   // los dos Ulamog (cascada.js)
  if (typeof RE_DESDE_CEMENTERIO !== 'undefined') resto = resto.replace(/you may exile this card from your graveyard\. when you do, /i, ' ').replace(/return this card from your graveyard to your hand\.?/i, ' ');   // cementerio.js
  if (kind !== 'spell') for (const [re, nivel] of reglasEspeciales(kind, lealtad)) {
    const m = resto.match(re);
    if (!m) continue;
    resto = resto.replace(m[0], ' ');
    if (nivel === 'parcial') parcial = true;
  }
  resto = resto.replace(RE_GASTO, ' ').replace(RE_ACTIVAR_SI, ' ');
  const faltan = oracionesDe(resto).filter(s => !RE_NO_ES_INSTRUCCION.some(re => re.test(s)) && !esResto(s) && !parseEffects(s).length && !leerOracion(s));
  return { faltan, parcial };
}

/* ---------- momentos: ¿el motor detecta cuándo se dispara? ---------- */
/** { ok, parcial, motivo } para la condición de un disparo («Whenever you cast…»). */
function momentoDe(cond) {
  const c = String(cond || '').toLowerCase().trim();
  if (/^when you cast this spell$/.test(c)) return { ok: true };
  if (/^when you cast this spell and whenever this \w+ attacks$/.test(c)) return { ok: true };
  if (/^when(?:ever)? (?:you|an opponent|another player|a player|each player|one or more opponents) casts? /.test(c)) return { ok: true };
  if (/\bleaves?\b/.test(c)) return { ok: false, motivo: `No detecta cuándo sale del campo: «${cond}»` };
  if (/\benters\b/.test(c)) return { ok: true };
  if (/\battacks\b/.test(c) && /^when/.test(c)) return { ok: true };
  if (/^at the beginning of /.test(c)) return { ok: true };
  if (/\b(dies|is put into a graveyard)\b/.test(c)) return { ok: true };
  if (/^whenever you attack$/.test(c)) return { ok: true };
  if (/^whenever one or more \+1\/\+1 counters are put on this \w+$/.test(c)) return { ok: true };
  if (/^whenever you tap a permanent for \{c\}$/.test(c)) return { ok: true };
  return { ok: false, motivo: `No detecta este momento: «${cond}»` };
}

/* ---------- habilidades estáticas y palabras clave ---------- */
const CLAVE_SI = ['ward', 'evoke', 'devoid', 'flying', 'reach', 'menace', 'haste', 'vigilance', 'defender', 'flash', 'equip', 'enchant',
  'annihilator', 'trample', 'deathtouch', 'lifelink', 'first strike', 'double strike', 'indestructible',   // paso 4: combate.js
  'kicker',   // paso 5: lanzar.js
  'multikicker',   // paso 8: lanzar.js
  'cascade',   // paso 10: cascada.js
  'bloodthirst'];   // paso 16: lanzar.js
const CLAVE_AVISA = ['hexproof', 'shroud', 'protection'];
/** Palabras clave que solo cuentan fuera del campo (al lanzar, desde la mano): no se avisan al entrar. */
const CLAVE_FUERA_DEL_CAMPO = ['cycling', 'basic landcycling', 'landcycling', 'evoke', 'kicker', 'multikicker', 'cascade', 'emerge', 'flash', 'enchant'];
/* PALABRAS_CLAVE y esLineaClave viven en caracteristicas.js (se cargan antes). */
const RE_LINEA_CLAVE = { test: esLineaClave };
/** Estáticas que el motor sí aplica (rebajas, entrar girada, elegir tipo, disparos extra, mano sin máximo). */
function estaticaConocida(par) {
  const t = par.trim();
  if (RE_REBAJA.test(t) && !/\b(opponents?|that|this)\b/i.test((t.match(RE_REBAJA) || [])[1] || '')) return true;
  if (RE_REBAJA_CEMENTERIO.test(t) || RE_ENTRA_GIRADA.test(t) || RE_ELEGIR_TIPO.test(t)) return true;
  if (/triggers? an additional time/i.test(t) || /^you have no maximum hand size/i.test(t)) return true;
  if (typeof RE_ATACA_SIEMPRE !== 'undefined' && RE_ATACA_SIEMPRE.test(t)) return true;   // combate.js (CR 508.1d)
  if (esEstaticaDeCapas(t)) return true;   // con el aniquilador X de Ulamog: combate.js lo dispara
  if (RE_NO_SE_ENDEREZA.test(t)) return true;
  if (typeof RE_ENTRA_POR_KICKER !== 'undefined' && RE_ENTRA_POR_KICKER.test(t)) return true;   // multikicker (lanzar.js)
  if (typeof RE_ENTRA_CON_CONTADORES !== 'undefined' && RE_ENTRA_CON_CONTADORES.test(t)) return true;   // Tendo Ice Bridge (lanzar.js)
  if (typeof RE_ENTRA_MAYOR_EXILIO !== 'undefined' && RE_ENTRA_MAYOR_EXILIO.test(t)) return true;   // Ulamog, the Defiler (cascada.js)
  if (/^[\w ,'-]+? enters tapped\.?$/i.test(t)) return true;   // «Timeless Lotus enters tapped.» (entraGirada, dinamicas.js)
  if (/^(?:this \w+|[\w ,'-]+?) can't be blocked(?: except by \w+ or more creatures)?\.?$/i.test(t)) return true;   // Pathrazer (actBlock, motor-reglas.js)
  if (typeof RE_REVELAR_INICIAL !== 'undefined' && RE_REVELAR_INICIAL.test(t) && RE_MIRAR_TODOS.some(re => re.test(t))) return true;   // mano inicial (mirar.js)   // características vivas (caracteristicas.js); aniquilador espera al combate
  return false;
}
const nombreClave = k => { const m = k.trim().match(PALABRAS_CLAVE); return m ? m[0].toLowerCase().replace(/ from$/, '') : /^enchant\b/i.test(k) ? 'enchant' : k.toLowerCase(); };

/* ---------- la carta completa ---------- */
const COBERTURA = new Map();
/**
 * Habilidades de una carta y si el motor las hace: [{ tipo, texto, estado: 'si'|'parcial'|'no', motivo, enCampo }].
 * tipo: 'disparo' | 'activada' | 'hechizo' | 'estática' | 'clave'. enCampo: importa mientras está en el campo.
 */
function coberturaCarta(card) {
  if (!card) return [];
  if (COBERTURA.has(card.n)) return COBERTURA.get(card.n);
  const out = [];
  const habs = habilidadesActivadas(card);
  const esHechizo = /\b(instant|sorcery)\b/i.test(card.tl || '');
  const pars = paragraphs(card);
  for (let i = 0; i < pars.length; i++) {
    const par = pars[i];
    if (/^[•●▪]/.test(par) && out.length && out[out.length - 1].modos) continue;   // viñeta de una habilidad con modos
    const sinNombre = par.replace(/^[A-ZÁÉÍÓÚ][\w' -]{2,24}\s+—\s+/, '');
    const cl = /^(whenever|when|at the beginning of)\b/i.test(sinNombre) ? splitClause(par) : null;
    if (cl) {
      const mo = momentoDe(cl.cond);
      const ck = typeof condicionKicker === 'function' && /^when you cast this spell$/i.test(cl.cond.trim()) ? condicionKicker(cl.effect) : null;   // lanzar.js
      const ef = queNoEntiende(ck ? ck.resto : cl.effect);
      let estado;
      if (!mo.ok) estado = 'no';
      else if (ef.faltan.length) estado = ef.faltan.length < oracionesDe(cl.effect).length ? 'parcial' : 'no';
      else estado = mo.parcial || ef.parcial ? 'parcial' : 'si';
      const motivo = !mo.ok ? mo.motivo : ef.faltan.length ? `No sabe hacer: «${ef.faltan.join(' ')}»` : mo.motivo || '';
      out.push({ tipo: 'disparo', texto: par, estado, motivo, enCampo: !/^when you cast this spell/i.test(cl.cond), momentoNo: !mo.ok });
      continue;
    }
    const h = habs.find(x => par.replace(/^[A-ZÁÉÍÓÚ][\w' -]{2,24}\s+—\s+/, '') === x.texto || par.endsWith(x.texto));
    if (h) {
      const sinCobrar = partesDeCoste({ name: card.n, card }, h).filter(c => c.clase === 'otro').map(c => `«${c.texto}»`).join(' y ');   // costes.js
      const costeAMano = sinCobrar ? `El coste pide ${sinCobrar}: hazlo a mano` : '';
      if (h.tipo === 'mana') {
        const ok = /commander's color identity/i.test(h.efecto) || (typeof opcionesDeMana === 'function' && opcionesDeMana(h.efecto, 'you').length) || (typeof manaCombinacion === 'function' && manaCombinacion(h.efecto)) || manaQueAgrega(h.efecto) || RE_MANA_IMPRONTA.test(h.efecto) || RE_MANA_POR_CONTADOR.test(h.efecto.trim());
        out.push({ tipo: 'activada', texto: par, estado: !ok ? 'no' : costeAMano ? 'parcial' : 'si', motivo: ok ? costeAMano : 'No sabe cuánto maná agrega: anótalo en la reserva' });
      } else {
        const efectos = h.modos ? h.modos : [h.efecto];
        const r = efectos.map(e => queNoEntiende(e, { kind: 'ability', lealtad: h.tipo === 'loyalty' }));
        const faltan = r.flatMap(x => x.faltan);
        const todas = efectos.flatMap(oracionesDe).filter(s => !RE_NO_ES_INSTRUCCION.some(re => re.test(s))).length;
        const estado = !faltan.length ? (costeAMano || r.some(x => x.parcial) ? 'parcial' : 'si') : faltan.length < todas ? 'parcial' : 'no';
        out.push({ tipo: 'activada', texto: par, estado, motivo: faltan.length ? `No sabe hacer: «${faltan.join(' ')}»` : costeAMano || (r.some(x => x.parcial) ? 'Una parte se anota a mano' : ''), modos: !!h.modos });
      }
      continue;
    }
    const modal = esHechizo && typeof modosDeHechizo === 'function' && RE_MODOS_HECHIZO.test(par) ? modosDeHechizo(card) : null;   // lanzar.js
    if (modal) {   // «Choose three.» + viñetas: una sola habilidad, como las activadas con modos
      const r = modal.opciones.map(e => queNoEntiende(e, { kind: 'spell' }));
      const faltan = r.flatMap(x => x.faltan), todas = modal.opciones.flatMap(oracionesDe).length;
      out.push({ tipo: 'hechizo', texto: par, estado: !faltan.length ? 'si' : faltan.length < todas ? 'parcial' : 'no', motivo: faltan.length ? `No sabe hacer: «${faltan.join(' ')}»` : '', modos: true });
      continue;
    }
    if (esHechizo && !RE_LINEA_CLAVE.test(par)) {
      const ef = queNoEntiende(par, { kind: 'spell' });
      const total = oracionesDe(par).length;
      out.push({ tipo: 'hechizo', texto: par, estado: !ef.faltan.length ? 'si' : ef.faltan.length < total ? 'parcial' : 'no', motivo: ef.faltan.length ? `No sabe hacer: «${ef.faltan.join(' ')}»` : '' });
      continue;
    }
    if (esLineaClave(par)) {
      const piezas = /^enchant\b/i.test(par) ? [par.replace(/\.$/, '')] : par.replace(/\.$/, '').split(/,\s*(?![^{]*\})/);
      for (const k of piezas) {
        const nk = nombreClave(k);
        const estado = CLAVE_SI.includes(nk) || /cycling$/.test(nk) || (nk === 'protection' && proteccionConocida(k)) ? 'si' :   // ciclo: lanzar.js (paso 11); protección: caracteristicas.js (paso 16)
           CLAVE_AVISA.includes(nk) ? 'parcial' : 'no';
        out.push({ tipo: 'clave', texto: k.trim(), estado, motivo: estado === 'parcial' ? 'Solo avisa al elegir objetivos' : estado === 'no' ? 'No la aplica solo' : '', enCampo: !CLAVE_FUERA_DEL_CAMPO.includes(nk) });
      }
      continue;
    }
    const ok = estaticaConocida(par);
    out.push({ tipo: 'estática', texto: par, estado: ok ? 'si' : 'no', motivo: ok ? '' : 'No la aplica solo: tenla en cuenta', enCampo: !/^this spell\b/i.test(par) });
  }
  COBERTURA.set(card.n, out);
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
  if (!o) return [];
  let ef, kind;
  if (o.kind === 'trigger' || o.kind === 'ability') { ef = o.effect || ''; kind = o.kind; }
  else if (o.kind === 'spell' && o.card && /\b(instant|sorcery)\b/i.test(o.card.tl || '')) {
    const modos = typeof textoDeModos === 'function' ? textoDeModos(o) : null;   // solo los modos elegidos (lanzar.js)
    ef = modos != null ? modos.replace(/\n/g, ' ') : paragraphs(o.card).filter(p => !/^(whenever|when|at the beginning of)\b/i.test(p) && !RE_LINEA_CLAVE.test(p)).join(' ');
    kind = 'spell';
  } else return [];
  if (typeof cumpleSiIntermedio === 'function' && cumpleSiIntermedio(o.ctrl, ef) === false) return [];   // no hace nada (CR 603.4)
  const { faltan } = queNoEntiende(ef, { kind, lealtad: !!o.lealtad });
  if (!faltan.length) return [];
  return [F('warn', `Playmat no sabe hacer esto solo: «${faltan.join(' ').replace(/\.$/, '')}». Hazlo a mano en la mesa`, '608.2',
    'Al resolverse se siguen sus instrucciones en orden. Lo que Playmat no entiende queda para ti; si algo no calza, usa Deshacer.')];
}
