/* =========================================================================
   RESOLUCIÓN DE EFECTOS SIMPLES
   Aplica automáticamente los efectos mecánicos e inequívocos (daño a cada
   oponente, pérdida/ganancia de vidas, creación de fichas) para poder llevar
   la cuenta de combos largos sin hacerlo a mano.
   ========================================================================= */

const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10, x: 0 };
const numOf = w => (/^\d+$/.test(w) ? +w : (NUMW[String(w).toLowerCase()] ?? 1));
const COLORW2 = /\b(colorless|white|blue|black|red|green|multicolored)\b/gi;

/** Lee el texto de un efecto y devuelve las acciones que sabemos ejecutar. */
function parseEffects(text) {
  const t = (text || '').replace(/\([^)]*\)/g, ' ');
  const acts = [];
  let m;

  // «… for each colorless creature you control»: se multiplica al resolverse; otro «for each» no se sabe contar
  const poner = (m, acto) => {
    const cada = t.slice(m.index + m[0].length).match(/^\s*for each ([^.,]+)/i);
    if (!cada) acts.push(acto);
    else if (/^[\w -]+ you control$/i.test(cada[1].trim())) acts.push({ ...acto, porCada: cada[1].trim() });
  };
  // daño / pérdida de vida a cada oponente
  if ((m = t.match(/deals?\s+(\d+)\s+damage\s+to\s+each\s+(?:of\s+your\s+)?opponents?/i))) poner(m, { k: 'dmgOpp', n: +m[1] });
  else if ((m = t.match(/each\s+opponent\s+loses\s+(\d+)\s+life/i))) poner(m, { k: 'dmgOpp', n: +m[1], loss: true });
  if ((m = t.match(/deals?\s+(\d+)\s+damage\s+to\s+each\s+player/i))) poner(m, { k: 'dmgAll', n: +m[1] });
  if ((m = t.match(/you\s+gain\s+(\d+)\s+life/i))) poner(m, { k: 'gain', n: +m[1] });
  if ((m = t.match(/you\s+lose\s+(\d+)\s+life/i))) poner(m, { k: 'lose', n: +m[1] });
  if ((m = t.match(/\bdraws?\s+(a|two|three|four|five|\d+)\s+cards?/i))) poner(m, { k: 'draw', n: numOf(m[1]) });

  // fichas de criatura:  create a 0/1 colorless Eldrazi Spawn creature token
  const re = /creates?\s+(a|an|one|two|three|four|five|\d+)\s+([\dX*+\-]+\/[\dX*+\-]+)\s+(.+?)\s+creature\s+tokens?/gi;
  while ((m = re.exec(t))) {
    const name = m[3].replace(COLORW2, '').replace(/\s*and\s*/g, ' ').replace(/\s+/g, ' ').trim();
    acts.push({ k: 'token', n: numOf(m[1]), pt: m[2], name, colorless: /colorless/i.test(m[3]) });
  }
  // fichas de artefacto conocidas
  const re2 = /creates?\s+(a|an|one|two|three|four|five|\d+)\s+(Treasure|Clue|Food|Blood|Map|Powerstone)\s+tokens?/gi;
  while ((m = re2.exec(t))) acts.push({ k: 'token', n: numOf(m[1]), pt: '', name: m[2], colorless: true });

  return acts;
}

/** Construye la carta que representa a la ficha, usando la base si existe. */
function tokenCard(a) {
  const real = cardByName(a.name);
  if (real && /token/i.test(real.tl || '') && (!a.pt || `${real.p}/${real.t}` === a.pt) && (!a.colorless || !real.c)) return real;   // si no coincide (Espíritu 1/1 blanco), se arma la ficha pedida
  const [p, tt] = (a.pt || '').split('/');
  return { n: a.name, o: '', i: '', tl: `Token Creature — ${a.name}`, cmc: 0, ot: '', p, t: tt, c: a.colorless ? '' : '' };
}

/** Ejecuta los efectos de un objeto que se está resolviendo. Devuelve hallazgos. */
/** De dónde salen los efectos que se ejecutan AL RESOLVERSE este objeto. */
function effectSource(obj) {
  if (obj.kind === 'trigger' || obj.kind === 'ability') return obj.effect || '';
  if (!obj.card) return '';
  // Un hechizo de permanente solo entra al campo: su texto son habilidades del
  // permanente, no instrucciones que se ejecuten al resolver (CR 608.3a).
  if (!isType(obj.card, 'instant') && !isType(obj.card, 'sorcery')) return '';
  // Con modos elegidos: solo esos, en el orden impreso (CR 700.2a; lanzar.js).
  const modos = typeof textoDeModos === 'function' ? textoDeModos(obj) : null;
  if (modos != null) return modos;
  // Y dentro de un instantáneo/conjuro, descartar los párrafos que sean habilidades.
  return fullText(obj.card).split('\n')
    .filter(l => !/^\s*(whenever|when|at the beginning of)\b/i.test(l.replace(/^[A-Z][\w' -]{2,24}\s+—\s+/, '')))
    .join('\n');
}

function applyEffects(obj) {
  if (obj.cascadaMV != null && typeof resolverCascada === 'function') return resolverCascada(obj);   // cascada.js
  if (obj.devolverExiliada && typeof resolverDevolverExiliada === 'function') return resolverDevolverExiliada(obj);
  if (obj.custodia && typeof resolverCustodia === 'function') return resolverCustodia(obj);   // custodia.js (CR 702.21a)
  if (obj.desdeCementerio && typeof resolverDesdeCementerio === 'function') { const fx = resolverDesdeCementerio(obj); if (fx) return fx; }   // World Breaker (cementerio.js)
  if (obj.exiliarDelCementerio && typeof resolverExiliarDelCementerio === 'function') return resolverExiliarDelCementerio(obj);   // Ugin's Binding (cementerio.js)
  if (obj.evocar && typeof resolverEvocar === 'function') return resolverEvocar(obj);   // lanzar.js (CR 702.74a)
  if (typeof resolverExilioBocaAbajo === 'function') { const fx = resolverExilioBocaAbajo(obj); if (fx) return fx; }   // +1 de Ugin, the Ineffable
  if (typeof resolverExilioRival === 'function') { const fx = resolverExilioRival(obj); if (fx) return fx; }   // los dos Ulamog (cascada.js)
  const falta = typeof avisoNoEntiende === 'function' ? avisoNoEntiende(obj) : [];   // nunca en silencio (cobertura.js)
  if (typeof exiliaEseJugador === 'function') falta.unshift(...exiliaEseJugador(obj));   // Sire of Stagnation (cascada.js)
  if (typeof resolverMirar === 'function') { const fx = resolverMirar(obj); if (fx) return fx.concat(falta); }   // mirar las de arriba (mirar.js)
  if (typeof efectosEspeciales === 'function') { const fx = efectosEspeciales(obj); if (fx) return fx.concat(falta); }   // dinamicas.js
  const g = typeof resolverGramatica === 'function' ? resolverGramatica(obj) : null;   // verbos y objetivos (gramatica.js)
  const src = g ? oracionesEfecto(effectSource(obj)).filter(s => !leerOracion(s)).join(' ') : effectSource(obj);
  const acts = parseEffects(src);
  const f = g || [];
  if (!acts.length) return f.concat(falta);
  const ctrl = obj.ctrl, opps = seatList().filter(s => s !== ctrl);
  const born = [];

  for (const a0 of acts) {
    let a = a0;
    if (a0.porCada) {
      const F0 = leerFiltro(a0.porCada), hay = S.bf[ctrl].filter(q => cumpleFiltroPerm(q, F0, ctrl)).length;
      f.push(F('note', `Cuenta ${hay} (${filtroAlEspanol(F0)}): ${a0.n} por cada una`, '608.2i', 'Se cuenta al resolverse, no al activar.'));
      if (!hay) continue;
      a = { ...a0, n: a0.n * hay };
    }
    if (a.k === 'dmgOpp') {
      for (const s of opps) { S.life[s] -= a.n; S.tally.dmg[s] = (S.tally.dmg[s] || 0) + a.n; if (!a.loss) anotarDano(s, a.n); }
      f.push(F('ok', `${a.loss ? 'Cada oponente pierde' : 'Hace'} ${a.n} ${a.loss ? 'vida(s)' : 'de daño a cada oponente'} → ${opps.map(s => `${pname(s)} ${S.life[s]}`).join(', ')}`,
        a.loss ? '119.3' : '120.3', `Acumulado en esta secuencia: ${S.tally.dmg[opps[0]] || 0} a cada oponente.`));
    } else if (a.k === 'dmgAll') {
      for (const s of seatList()) { S.life[s] -= a.n; anotarDano(s, a.n); if (s !== ctrl) S.tally.dmg[s] = (S.tally.dmg[s] || 0) + a.n; }
      f.push(F('ok', `${a.n} de daño a cada jugador (incluido tú)`, '120.3'));
    } else if (a.k === 'gain') { S.life[ctrl] += a.n; f.push(F('ok', `${pname(ctrl)} gana ${a.n} vida(s) → ${S.life[ctrl]}`, '119.3')); }
    else if (a.k === 'lose') { S.life[ctrl] -= a.n; f.push(F('ok', `${pname(ctrl)} pierde ${a.n} vida(s) → ${S.life[ctrl]}`, '119.3')); }
    else if (a.k === 'draw') {
      if (typeof hayBiblioteca === 'function' && hayBiblioteca(ctrl)) f.push(...robarCartas(ctrl, a.n));
      else f.push(F('note', `${pname(ctrl)} roba ${a.n} carta(s)`, '121.1', 'Sin partida en curso no hay biblioteca: apúntalo si importa.'));
    }
    else if (a.k === 'token') {
      const card = tokenCard(a);
      for (let i = 0; i < a.n; i++) {
        const q = { id: uid++, name: card.n, card, ctrl, tapped: false, sick: true, token: true };
        S.bf[ctrl].push(q); born.push(q); S.tally.tokens++;
      }
      f.push(F('ok', `Se crea${a.n > 1 ? 'n' : ''} ${a.n} ficha(s) ${a.pt ? a.pt + ' ' : ''}${card.n}`, '111.1',
        a.n > 1 ? 'Entran SIMULTÁNEAMENTE: cada una ve entrar a las otras y dispara las habilidades de "otra criatura entra".' : ''));
    }
  }
  for (const q of born) f.push(...contadoresPorSed(q).filter(x => x.lvl === 'ok'));   // Twins of Discord les da sed de sangre (lanzar.js)
  // las fichas entran a la vez: se disparan los "entra" ya con todas en mesa (CR 603.6)
  for (const q of born) fireTriggers({ type: 'etb', perm: q, ctrl }, null);
  return f.concat(falta);
}

