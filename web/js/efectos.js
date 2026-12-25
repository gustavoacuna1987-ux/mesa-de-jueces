/* =========================================================================
   RESOLUCIÓN DE EFECTOS SIMPLES
   Aplica automáticamente los efectos mecánicos e inequívocos (daño a cada
   oponente, pérdida/ganancia de vidas, creación de fichas) para poder llevar
   la cuenta de combos largos sin hacerlo a mano.
   ========================================================================= */

const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10, x: 0 };
const numOf = w => (/^\d+$/.test(w) ? +w : (NUMW[String(w).toLowerCase()] ?? 1));
const COLORW2 = /\b(colorless|white|blue|black|red|green|multicolored)\b/gi;

/**
 * Lee daño, vida, robar y fichas en una oración y devuelve las acciones que sabemos ejecutar. En `sobra` queda lo
 * que la oración dice además («…, then discard a card»): si no es vacío, esa parte se avisa (ficha.js).
 */
function parseEffects(text) {
  const entero = (text || '').replace(/\([^)]*\)/g, ' '), t = entero.replace(/"[^"]*"/g, '');   // lo que va entre comillas lo dice otro objeto
  const acts = [];
  let m, sobra = entero.replace(/^[^.,]*?(?=\bdeals?\s+\d)/i, ' ');   // el sujeto de «Glaring Fleshraker deals 1 damage»
  const leida = txt => { const i = entero.indexOf(txt); if (i >= 0 && i < acts.desde) acts.desde = i; sobra = sobra.replace(txt, ' '); };
  acts.desde = Infinity;

  // «… for each colorless creature you control»: se multiplica al resolverse; otro «for each» no se sabe contar
  const poner = (m, acto) => {
    const cada = t.slice(m.index + m[0].length).match(/^\s*for each ([^.,]+)/i);
    if (!cada) acts.push(acto);
    else if (/^spell you've cast this turn$/i.test(cada[1].trim())) acts.push({ ...acto, porHechizos: true });   // Aetherflux Reservoir
    else if (/^[\w -]+ you control$/i.test(cada[1].trim()) && filtroEntendido(leerFiltro(cada[1].trim()))) acts.push({ ...acto, porCada: cada[1].trim() });
    else return;
    leida(m[0]); if (cada) leida(cada[0].trim());
  };
  // «draw», «gain» o «lose» sin sujeto son tuyos, salvo que la oración hable de otro («target opponent discards, then draw…»)
  const deOtro = /^(?:then )?(?:target|each|that|its|an|any|another|the|those)\b[^.]*?\b(?:players?|opponents?|controllers?|owners?)\b/i.test(t);
  const mio = m => m && (!deOtro || /\byou(?:\s+may)?\s*$/i.test(t.slice(0, m.index)));
  // daño / pérdida de vida a cada oponente
  if ((m = t.match(/deals?\s+(\d+)\s+damage\s+to\s+each\s+(?:of\s+your\s+)?opponents?/i))) poner(m, { k: 'dmgOpp', n: +m[1] });
  else if ((m = t.match(/each\s+opponent\s+loses\s+(\d+)\s+life/i))) poner(m, { k: 'dmgOpp', n: +m[1], loss: true });
  if ((m = t.match(/deals?\s+(\d+)\s+damage\s+to\s+each\s+player/i))) poner(m, { k: 'dmgAll', n: +m[1] });
  if ((m = t.match(/\byou\s+gain\s+(\d+)\s+life/i)) || mio(m = t.match(/(?<=^|,|\band|\bthen)\s*gain\s+(\d+)\s+life/i))) poner(m, { k: 'gain', n: +m[1] });
  if ((m = t.match(/\byou\s+lose\s+(\d+)\s+life/i)) || mio(m = t.match(/(?<=^|,|\band|\bthen)\s*lose\s+(\d+)\s+life/i))) poner(m, { k: 'lose', n: +m[1] });
  if (mio(m = t.match(/\bdraw\s+(a|two|three|four|five|six|seven|\d+)\s+cards?/i)))   // «draws» siempre es de otro
    poner(m, { k: 'draw', n: numOf(m[1]) });

  // fichas de criatura:  create a 0/1 colorless Eldrazi Spawn creature token («creates» es otro jugador)
  const re = /\bcreate\s+(a|an|one|two|three|four|five|\d+)\s+([\dX*+\-]+\/[\dX*+\-]+)\s+(.+?)\s+creature\s+tokens?/gi;
  while ((m = re.exec(t))) {
    if (!mio(m)) continue;
    const name = m[3].replace(COLORW2, '').replace(/\s*and\s*/g, ' ').replace(/\s+/g, ' ').trim();
    acts.push({ k: 'token', n: numOf(m[1]), pt: m[2], name, colores: coloresEn(m[3]) });
    leida(m[0]);
  }
  // fichas de artefacto conocidas
  const re2 = /\bcreate\s+(a|an|one|two|three|four|five|\d+)\s+(Treasure|Clue|Food|Blood|Map|Powerstone)\s+tokens?/gi;
  while ((m = re2.exec(t))) if (mio(m)) { acts.push({ k: 'token', n: numOf(m[1]), pt: '', name: m[2], colores: '' }); leida(m[0]); }

  acts.sobra = sobra; acts.antes = acts.length ? entero.slice(0, acts.desde).replace(/^[^.,]*(?=$)/, x => (/^\s*deals?\s+\d/i.test(entero.slice(acts.desde)) ? '' : x)) : '';   // lo que va antes de lo primero que entendió
  return acts;
}

/** «white and black» → 'WB'; 'colorless' o nada → ''. */
const coloresEn = txt => Object.keys(COLORES_W).filter(c => new RegExp(`\\b${c}\\b`, 'i').test(txt)).map(c => COLORES_W[c]).join('');
/** Construye la carta que representa a la ficha, usando la base si hay una igual: mismo tamaño y color (CR 111.3). */
function tokenCard(a) {
  const mismosColores = c => [...(c.c || '')].sort().join('') === [...(a.colores || '')].sort().join('');
  const calza = c => c && /token/i.test(c.tl || '') && (!a.pt || `${c.p}/${c.t}` === a.pt) && mismosColores(c);
  const real = cardByName(a.name);
  if (calza(real)) return real;
  if (!DB.fichas) { DB.fichas = new Map(); for (const c of DB.cards) if (/token/i.test(c.tl || '')) DB.fichas.set(norm(c.n), [...(DB.fichas.get(norm(c.n)) || []), c]); }
  const otra = (DB.fichas.get(norm(a.name)) || []).find(c => calza(c) && !fichaDe(c).parrafos.length);   // varias se llaman igual: la que calza, sin habilidades que nadie nombró
  if (otra) return otra;
  const [p, tt] = (a.pt || '').split('/');
  return { n: a.name, o: '', i: '', tl: `Token Creature — ${a.name}`, cmc: 0, ot: '', p, t: tt, c: a.colores || '' };
}

/** De dónde salen los efectos que se ejecutan AL RESOLVERSE este objeto. */
function effectSource(obj) {
  if (obj.kind === 'trigger' || obj.kind === 'ability') return (obj.modosDe && textoDeModos(obj)) || obj.effect || '';
  if (!obj.card) return '';
  // Un hechizo de permanente solo entra al campo: su texto son habilidades del
  // permanente, no instrucciones que se ejecuten al resolver (CR 608.3a).
  if (!isType(obj.card, 'instant') && !isType(obj.card, 'sorcery')) return '';
  // Con modos elegidos: solo esos, en el orden impreso (CR 700.2a; lanzar.js).
  const modos = textoDeModos(obj);
  if (modos != null) return modos;
  // Y dentro de un instantáneo/conjuro, descartar los párrafos que sean habilidades disparadas.
  const texto = fichaDe(obj.card).instrucciones.join('\n'), v = versionesKicker(texto);   // tormenta.js: «If this spell was kicked, … instead»
  return v ? (fuePateado(obj) ? v.con : v.sin) : texto;
}

/** Ejecuta los efectos de un objeto que se está resolviendo, en el orden escrito (CR 608.2c). Devuelve hallazgos. */
function applyEffects(obj) {
  for (const [campo, hacer] of RESOLUTORES) if (obj[campo] != null) return hacer(obj);   // cascada, custodia, evocar…
  const texto = effectSource(obj);
  const deEsta = obj.srcPerm ? buscarPerm(obj.srcPerm) : null;
  if (obj.kind !== 'spell' && cumpleSiIntermedio(obj.ctrl, texto, deEsta) === false)
    return [F('note', `Al resolverse ya no se cumple su condición (${faltaSiIntermedio(texto)}): no hace nada`, '603.4')];
  const plan = planDe(obj), c = { f: [], k: 0, previos: [], born: [] };
  if (plan.objetivos.length && !obj.objetivos)
    c.f.push(F('warn', 'No se eligieron objetivos: Playmat no hace la parte con «target»', '601.2c', 'Elige el objetivo cuando el objeto llega a la pila (se abre solo), o hazlo a mano.'));
  plan.pasos.forEach((paso, i) => {
    if (paso.si && i > 0) {   // «If you control…» en una oración que no es la primera
      const vale = cumpleSiIntermedio(obj.ctrl, paso.si, deEsta);
      if (vale !== true) {
        c.f.push(vale === false ? F('note', `No se cumple la condición (${faltaSiIntermedio(paso.si)}): esa parte no hace nada`, '608.2c') : F('warn', `Revisa la condición y hazlo a mano: «${paso.s}»`, '608.2c'));
        if (paso.g && paso.g.objetivo) c.k++;
        return;
      }
    }
    if (paso.siHizo && c.noHecho) {   // «Sacrifice this land. If you do, draw a card.» y ya no estaba
      c.f.push(F('note', `No se hizo lo anterior: «${paso.s}» no hace nada`, '608.2c'));
      if (paso.g && paso.g.objetivo) c.k++;
      return;
    }
    c.noHecho = false;
    if (paso.frase) c.f.push(...(paso.frase.hacer(obj, paso.m) || []));
    else if (paso.g) hacerOracion(obj, paso.g, paso.s, c);
    else {
      const ya = c.born.length;
      for (const a of paso.acts) hacerAccion(obj, a, c);
      if (c.born.length > ya) c.previos = c.born.slice(ya).map(ev => ev.q);   // «create a token… Sacrifice it at…»
    }
  });
  // las fichas entran a la vez: se disparan los "entra" ya con todas en mesa (CR 603.6)
  for (const ev of c.born) disparar(ev);
  return c.f.concat(avisoNoEntiende(obj));   // lo que no sabe hacer, nunca en silencio (cobertura.js)
}

/** Daño, vida, robar y fichas: una acción leída por parseEffects. */
function hacerAccion(obj, a0, { f, born }) {
  const ctrl = obj.ctrl, opps = seatList().filter(s => s !== ctrl), fuente = obj.srcPerm ? buscarPerm(obj.srcPerm) : null;
  /** El mensaje va entre lo que cambió el suceso y sus consecuencias; al final, quién quedó sin vidas. */
  const anotar = (evs, ps, msg) => f.push(...evs.flatMap(ev => ev.antes), msg, ...evs.flatMap(ev => ev.despues), ...sinVidas(ps));
  let a = a0;
  if (a0.porCada) {
    const F0 = leerFiltro(a0.porCada), hay = S.bf[ctrl].filter(q => cumpleFiltroPerm(q, F0, ctrl)).length;
    f.push(F('note', `Cuenta ${hay} (${filtroAlEspanol(F0)}): ${a0.n} por cada una`, '608.2i', 'Se cuenta al resolverse, no al activar.'));
    if (!hay) return;
    a = { ...a0, n: a0.n * hay };
  }
  if (a0.porHechizos) {
    const hay = lanzadosEsteTurno(ctrl).length;   // costes.js
    f.push(F('note', `Llevas ${hay} ${hay === 1 ? 'hechizo lanzado' : 'hechizos lanzados'} este turno: ${a0.n} por cada uno`, '608.2i', 'Se cuenta al resolverse.'));
    if (!hay) return;
    a = { ...a0, n: a0.n * hay };
  }
  if (a.k === 'dmgOpp') {
    const evs = opps.map(s => (a.loss ? cambiarVida(s, -a.n, { por: ctrl }) : hacerDano({ fuente, por: ctrl, jugador: s, n: a.n })));
    anotar(evs, opps, F('ok', `${a.loss ? 'Cada oponente pierde' : 'Hace'} ${a.n} ${a.loss ? 'vida(s)' : 'de daño a cada oponente'} → ${opps.map(s => `${pname(s)} ${S.life[s]}`).join(', ')}`,
      a.loss ? '119.3' : '120.3', `Acumulado en esta secuencia: ${S.tally.dmg[opps[0]] || 0} a cada oponente.`));
  } else if (a.k === 'dmgAll') {
    anotar(seatList().map(s => hacerDano({ fuente, por: ctrl, jugador: s, n: a.n })), seatList(), F('ok', `${a.n} de daño a cada jugador (incluido tú)`, '120.3'));
  } else if (a.k === 'gain') { anotar([cambiarVida(ctrl, a.n, { por: ctrl })], [], F('ok', `${quien(ctrl, 'Ganas', 'gana')} ${a.n} vida${a.n === 1 ? '' : 's'} → ${S.life[ctrl]}`, '119.3')); }
  else if (a.k === 'lose') { anotar([cambiarVida(ctrl, -a.n, { por: ctrl })], [ctrl], F('ok', `${quien(ctrl, 'Pierdes', 'pierde')} ${a.n} vida${a.n === 1 ? '' : 's'} → ${S.life[ctrl]}`, '119.3')); }
  else if (a.k === 'draw') {
    if (hayBiblioteca(ctrl)) f.push(...robarCartas(ctrl, a.n));
    else f.push(F('note', `${pname(ctrl)} roba ${a.n} carta(s)`, '121.1', 'Sin partida en curso no hay biblioteca: apúntalo si importa.'));
  } else if (a.k === 'token') {
    const card = tokenCard(a);
    const evs = Array.from({ length: a.n }, () => entrar(ctrl, card.n, { card, sick: true, token: true }));
    born.push(...evs);
    f.push(F('ok', `Se crea${a.n > 1 ? 'n' : ''} ${a.n} ficha(s) ${a.pt ? a.pt + ' ' : ''}${card.n}`, '111.1',
      a.n > 1 ? 'Entran SIMULTÁNEAMENTE: cada una ve entrar a las otras y dispara las habilidades de "otra criatura entra".' : ''), ...evs.flatMap(ev => ev.antes.filter(x => x.lvl === 'ok')));   // Twins of Discord les da sed de sangre (lanzar.js)
  }
}
