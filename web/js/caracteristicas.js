/* =========================================================================
   CARACTERÍSTICAS VIVAS (CR 613)
   Cómo está cada permanente AHORA: tipos, colores, habilidades, poder y
   resistencia, contando los efectos de otras cartas, auras, equipos y
   contadores. Todo lo que pregunta «¿es incolora?», «¿tiene poder 4 o más?»,
   «¿tiene prisa?» lee de aquí, en vez del texto impreso.
   Capas que se calculan (CR 613.1): 4 tipo, 5 color, 6 habilidades, 7 poder y
   resistencia (7a impreso, 7c modificaciones y contadores). No hay copias (1),
   control (2) ni cambios de texto (3) en el mazo, así que no se calculan.
   ========================================================================= */

/* ---------- palabras clave ---------- */
const PALABRAS_CLAVE = /^(?:flying|first strike|double strike|deathtouch|defender|haste|hexproof|indestructible|lifelink|menace|reach|trample|vigilance|ward|flash|devoid|annihilator|kicker|multikicker|cycling|basic landcycling|\w+cycling|evoke|cascade|storm|escape(?=\s*[—–])|bloodthirst|emerge|equip|protection from|shroud|soulbond|prowess|convoke|changeling|split second|fear|intimidate|persist|undying|\w+walk)\b/i;
/** ¿El párrafo es una línea de palabras clave («Flying, trample, protection from instants»)? */
const piezasClave = par => (/^enchant\b/i.test(par) || RE_ESCAPE.test(par) ? [par.replace(/\.$/, '')] : par.replace(/\.$/, '').split(/,\s*(?![^{]*\})/));
/** «Escape—{2}{U}, Exile five other cards from your graveyard.» (tormenta.js) */
const RE_ESCAPE = /^escape\s*[—–-]\s*((?:\{[^}]+\})+), exile (\w+) other cards from your graveyard\.?$/i;
const esLineaClave = par => /^enchant\b/i.test(par) || RE_ESCAPE.test(par) || piezasClave(par).every(k => PALABRAS_CLAVE.test(k.trim()));
/** «Annihilator 2» → { nombre: 'annihilator', valor: 2 }; «Ward—Pay 7 life» → { nombre: 'ward' }. */
function leerClave(k) {
  const m = k.trim().match(PALABRAS_CLAVE);
  if (!m) return null;
  const nombre = m[0].toLowerCase().replace(/ from$/, '');
  const n = k.match(/^\s*\w+\s+(\d+)\b/), pr = k.match(/protection from (.+)$/i);
  return { nombre, valor: pr ? pr[1].trim().toLowerCase() : n ? +n[1] : true };   // protección: guarda la cualidad (CR 702.16a)
}
/** Palabras clave en español (Comprehensive Rules en español, CR 702). */
const CLAVE_ES = { flying: 'volar', trample: 'arrolladora', haste: 'prisa', vigilance: 'vigilancia', menace: 'amenaza', reach: 'alcance',
  shroud: 'manto', hexproof: 'antimaleficio', annihilator: 'aniquilador', deathtouch: 'toque mortal', lifelink: 'vínculo vital',
  'first strike': 'daña primero', 'double strike': 'doble daño', indestructible: 'indestructible', defender: 'defensor', ward: 'custodia',
  devoid: 'desprovisto', flash: 'destello', protection: 'protección', bloodthirst: 'sed de sangre', soulbond: 'emparejar',
  persist: 'persistir', undying: 'inmortal', intimidate: 'intimidar' };

/* ---------- efectos que cambian características ---------- */
const RE_MEJORA = /^(?:each )?(other )?(.+?) you control gets? ([+-]\d+)\/([+-]\d+)(?: and (?:have|has) (.+?))?\.?$/i;   // Forsaken Monument, It That Heralds the End, Mikaeus
const RE_CONCEDE = /^(?:each )?(other )?(.+?) you control (?:have|has) (.+?)\.?$/i;               // Garruk's Uprising, Path of Annihilation, Chromatic Lantern, Twins of Discord
const RE_UNIDA = /^(enchanted|equipped|fortified) (creature|permanent|land|artifact|planeswalker)(?: gets ([+-]\d+)\/([+-]\d+))?(?: and)?(?: (?:has|have) (.+?))?\.?$/i;   // Eldrazi Conscription, Lightning Greaves
const RE_ES_TIERRA = /^enchanted permanent is an? (colorless )?(\w+) with "([^"]+)" and loses all other card types and abilities\.?$/i;   // Imprisoned in the Moon
const RE_TIPO_ELEGIDO = /^this creature is the chosen type in addition to its other types\.?$/i;  // Roaming Throne
const RE_ANIQUILA_X = /^.+? has annihilator x, where x is the number of \+1\/\+1 counters on it\.?$/i;   // Ulamog, the Defiler
const SUPERTIPOS = ['legendary', 'basic', 'snow', 'world'];
/** Lo que concede un efecto: «trample and annihilator 2» → claves; «"{T}: Add {C}."» → habilidad. */
function leerConcedido(txt) {
  const out = { claves: [], habilidades: [], sobra: [] };   // sobra: lo que no es palabra clave ni habilidad («can't be blocked»)
  const comillas = [...String(txt).matchAll(/"([^"]+)"/g)].map(m => m[1]);
  out.habilidades.push(...comillas);
  const t = String(txt).replace(/"[^"]*"/g, '').replace(/\b(protection from \w+) and from\b/gi, '$1 and protection from');   // Mask of Law and Grace
  if (/\b(?:as long as|during|unless|if(?! able))\b/i.test(t)) { out.sobra.push(t.trim()); return out; }   // «has deathtouch during your turn»: con condición no se da siempre; se avisa
  for (const k of t.split(/,\s*(?:and\s+)?|\s+and\s+/)) { const c = leerClave(k); if (c) out.claves.push(c); else if (/[a-z]/i.test(k)) out.sobra.push(k.trim()); }
  return out;
}
/** Lo que se dan mientras están emparejadas (CR 702.95): Deadeye Navigator, Silverblade Paladin. */
const RE_EMPAREJADA = /^as long as (.+?) is paired with another creature, (?:each of those creatures|both creatures) (?:gets? ([+-]\d+)\/([+-]\d+))?(?: and )?(?:(?:has|have) ((?:[^."]|"[^"]*")+?))?\.?$/i;
registrarLinea('emparejada', RE_EMPAREJADA, { si: (m, card) => nombraA(m[1], card.n), mapa: m => { const c = leerConcedido(m[4] || ''); return !!(m[2] || c.claves.length || c.habilidades.length); } });
/** A quiénes alcanza: «Goblins and Orcs» → [['goblins'], ['orcs']]; «Skeletons you control and other Zombies»: el «other» vale solo para los segundos (Death Baron), y esos llevan `otras`. null si hay algo que Playmat no revisa («equipped creatures»): entonces no se aplica y se avisa. */
const GRUPOS = new Map();
function gruposDe(txt) {
  const k = txt.toLowerCase();
  if (!GRUPOS.has(k)) {
    const dos = k.match(/^(.+?)(?: you control)? and other (.+)$/), partes = dos ? [dos[1], dos[2]] : [k];
    const grupos = partes.map((t, i) => { const F0 = filtroPlural(t); return F0.zona === 'bf' && !F0.mv && filtroEntendido(F0) ? F0.alternativas.map(ws => (i ? Object.assign([...ws], { otras: true }) : ws)) : null; });   // gramatica.js
    GRUPOS.set(k, grupos.every(Boolean) ? grupos.flat() : null);
  }
  return GRUPOS.get(k);
}
const RE_CONDICIONADO = /\b(?:as long as|during|unless|until|if(?! able))\b/i;
registrarLinea('mejora', RE_MEJORA, { activa: true, si: m => !!gruposDe(m[2]) && !RE_CONDICIONADO.test((m[5] || '').replace(/"[^"]*"/g, '')) });
registrarLinea('concede', RE_CONCEDE, { activa: true, si: m => !RE_MEJORA.test(m[0]) && !!gruposDe(m[2]), mapa: m => { const c = leerConcedido(m[3]); return !!(c.claves.length || c.habilidades.length); } });
registrarLinea('unida', RE_UNIDA);
/** «hexproof and can't be blocked»: lo que un aura o equipo dice y no se aplica. */
const loQueDa = par => (par.match(RE_MEJORA) || [])[5] || (par.match(RE_CONCEDE) || [])[3];
const sobraDeUnida = par => { const m = par.match(RE_UNIDA), c = m ? m[5] : loQueDa(par); return c ? leerConcedido(c).sobra : []; };
/** Lo que un párrafo le da entre comillas a otro permanente: el mapa revisa además si Playmat sabe hacer eso (cobertura.js). */
const habilidadesQueDa = par => { const m = par.match(RE_UNIDA), c = m ? m[5] : loQueDa(par) || (par.match(RE_EMPAREJADA) || [])[4]; return c ? leerConcedido(c).habilidades : []; };
registrarLinea('esTierra', RE_ES_TIERRA);
registrarLinea('tipoElegido', RE_TIPO_ELEGIDO);
registrarLinea('aniquilaX', RE_ANIQUILA_X);

registrarLinea('devocion', /^as long as your devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))? is less than (\w+), .+ isn't a creature\.?$/i, { si: m => !!N_EN[m[3].toLowerCase()] });

/* ---------- el cálculo ---------- */
const COLORES_W = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
/** Devoción: los símbolos de esos colores en los costes de tus permanentes; los híbridos y pirexianos cuentan (CR 700.5). */
function devocionDe(p, colores) {
  const letras = colores.filter(Boolean).map(c => COLORES_W[c.toLowerCase()]);
  return S.bf[p].reduce((n, q) => n + ((q.card && (q.card.mc || (q.card.f && q.card.f[0].mc)) || '').match(/\{[^}]+\}/g) || []).filter(s => letras.some(l => s.includes(l))).length, 0);
}
function baseDe(q) {
  const c = q.card || {};
  return { tipos: norm(fullTypes(c)), colores: c.c || '', anula: false, claves: new Map(), concedidas: [], p: null, t: null, origen: [], unidaA: null };
}
const numPT = v => (/^-?\d+$/.test(String(v)) ? +v : null);
function sumarClave(C, nombre, valor, fuente) {
  if (!C.claves.has(nombre)) C.claves.set(nombre, []);
  C.claves.get(nombre).push(valor);
  if (fuente) C.origen.push({ fuente, texto: `${CLAVE_ES[nombre] || nombre}${valor === true ? '' : nombre === 'protection' ? ' contra ' + calidadES(valor) : ' ' + valor}` });
}
let CAR_CACHE = { firma: null, mapa: null };
function firmaMesa() {
  let s = '';
  for (const p of ['you', 'opp']) { for (const q of S.bf[p]) s += `${q.id},${q.adj || ''},${q.tipo || ''},${q.color || ''},${q.cont ? JSON.stringify(q.cont) : ''},${q.par || ''},${q.gana ? JSON.stringify(q.gana) : ''};`; s += '|'; }
  return s + JSON.stringify(S.hastaFin || []);
}
/** Calcula las características de todos los permanentes de la mesa (por capas). */
function calcularMesa() {
  const todos = [...S.bf.you, ...S.bf.opp];
  const M = new Map(todos.map(q => [q.id, baseDe(q)]));
  const enMesa = id => todos.find(x => x.id === +id) || null;
  // capa 4: los dioses de Theros con poca devoción no son criaturas. Vale aunque pierdan sus habilidades (CR 613.6)
  for (const q of todos) {
    const m = lineaDe(q.card, 'devocion');
    if (!m || devocionDe(q.ctrl, [m[1], m[2]]) >= N_EN[m[3].toLowerCase()]) continue;
    const C = M.get(q.id);
    C.tipos = C.tipos.split(/\s*[—-]\s*/)[0].replace(/\bcreature\b/, '').replace(/\s+/g, ' ').trim();
    C.origen.push({ fuente: q.name, texto: `no es criatura: tu devoción es ${devocionDe(q.ctrl, [m[1], m[2]])} y necesita ${N_EN[m[3].toLowerCase()]}` });
  }
  // capa 4: tipo elegido (Roaming Throne)
  for (const q of todos) if (q.tipo && lineaDe(q.card, 'tipoElegido')) M.get(q.id).tipos += ' ' + norm(q.tipo);
  // capas 4, 5 y 6: «es una tierra incolora con "{T}: Add {C}" y pierde lo demás» (Imprisoned in the Moon)
  for (const a of todos) {
    const t = a.adj && enMesa(a.adj);
    if (!t) continue;
    for (const m of lineasDe(a.card, 'esTierra')) {
      const C = M.get(t.id);
      C.tipos = [...SUPERTIPOS.filter(s => C.tipos.includes(s)), m[2].toLowerCase()].join(' ');
      if (m[1]) C.colores = '';
      C.anula = true; C.concedidas = [m[3]];
      C.origen.push({ fuente: a.name, texto: `es una tierra${m[1] ? ' incolora' : ''} con «${m[3]}» y pierde sus otras habilidades` });
    }
  }
  const pintados = coloresPintados();   // capa 5: Painter's Servant (biblioteca.js)
  if (pintados) for (const q of todos) M.get(q.id).colores = sumarColores(M.get(q.id).colores, pintados);
  for (const a of todos) if (a.adj && enMesa(a.adj)) M.get(a.id).unidaA = enMesa(a.adj);
  for (const q of todos) {   // emparejadas: las dos siguen siendo criaturas del mismo jugador (CR 702.95e)
    const b = q.par && enMesa(q.par), esC = x => M.get(x.id).tipos.includes('creature');
    if (b && b.par === q.id && b.ctrl === q.ctrl && esC(q) && esC(b)) M.get(q.id).pareja = b.id;
  }
  // capa 6: palabras clave impresas, y lo que conceden las cartas que conservan sus habilidades
  for (const q of todos) {
    const C = M.get(q.id);
    if (C.anula) continue;
    for (const c of fichaDe(q.card).claves) if (c.nombre) sumarClave(C, c.nombre, c.valor);
  }
  const coincide = (q, txt, src) => (gruposDe(txt) || []).some(ws => !(ws.otras && q === src) && ws.every(w => descriptorEn(M.get(q.id), q, w)));
  for (const src of todos) {
    if (M.get(src.id).anula) continue;
    for (const [otras, cuales, da] of [...lineasDe(src.card, 'concede').map(m => [m[1], m[2], m[3]]), ...lineasDe(src.card, 'mejora').filter(m => m[5]).map(m => [m[1], m[2], m[5]])]) {
      const dado = leerConcedido(da);
      for (const q of S.bf[src.ctrl]) {
        if ((otras && q === src) || !coincide(q, cuales, src)) continue;
        const C = M.get(q.id);
        for (const c of dado.claves) sumarClave(C, c.nombre, c.valor, src.name);
        for (const h of dado.habilidades) { C.concedidas.push(h); C.origen.push({ fuente: src.name, texto: `«${h}»` }); }
      }
    }
    const unida = M.get(src.id).unidaA;
    if (unida) for (const m of lineasDe(src.card, 'unida')) {
      if (!m[5] || (m[2].toLowerCase() !== 'permanent' && !M.get(unida.id).tipos.includes(m[2].toLowerCase()))) continue;
      const dado = leerConcedido(m[5]), C = M.get(unida.id);
      for (const c of dado.claves) sumarClave(C, c.nombre, c.valor, src.name);
      for (const h of dado.habilidades) { C.concedidas.push(h); C.origen.push({ fuente: src.name, texto: `«${h}»` }); }   // Splinter Twin
    }
    const pareja = M.get(src.id).pareja;
    if (pareja) for (const m of lineasDe(src.card, 'emparejada')) {
      const dado = leerConcedido(m[4] || '');
      for (const id of [src.id, pareja]) {
        const C = M.get(id);
        for (const c of dado.claves) sumarClave(C, c.nombre, c.valor, src.name);
        for (const h of dado.habilidades) { C.concedidas.push(h); C.origen.push({ fuente: src.name, texto: `«${h}»` }); }
      }
    }
    if (lineaDe(src.card, 'aniquilaX')) sumarClave(M.get(src.id), 'annihilator', contadoresDe(src)['+1/+1'] || 0, 'sus contadores +1/+1');
  }
  for (const q of todos) for (const [k, v, fuente] of q.gana || []) sumarClave(M.get(q.id), k, v, fuente);   // «that token gains haste»
  for (const x of S.hastaFin || []) {   // habilidades «hasta el fin del turno» (Hideous Taskmaster, capa 6)
    const q = x.claves && todos.find(y => y.id === x.id);
    if (q) for (const [k, v] of x.claves) sumarClave(M.get(q.id), k, v, x.fuente + ', hasta el fin del turno');
  }
  // capa 7: poder y resistencia
  for (const q of todos) {
    const C = M.get(q.id);
    if (!C.tipos.includes('creature')) continue;
    const c = q.card || {};
    C.p = numPT(c.p); C.t = numPT(c.t);
  }
  const mod = (q, dp, dt, fuente) => {
    const C = M.get(q.id);
    if (C.p == null && C.t == null) return;
    if (C.p != null) C.p += dp; if (C.t != null) C.t += dt;
    C.origen.push({ fuente, texto: `${dp >= 0 ? '+' : ''}${dp}/${dt >= 0 ? '+' : ''}${dt}` });
  };
  for (const src of todos) {
    if (M.get(src.id).anula) continue;
    for (const m of lineasDe(src.card, 'mejora')) for (const q of S.bf[src.ctrl]) if (!(m[1] && q === src) && coincide(q, m[2], src)) mod(q, +m[3], +m[4], src.name);
    const unida = M.get(src.id).unidaA;
    if (unida) for (const m of lineasDe(src.card, 'unida')) if (m[3]) mod(unida, +m[3], +m[4], src.name);
    const pareja = M.get(src.id).pareja && enMesa(M.get(src.id).pareja);
    if (pareja) for (const m of lineasDe(src.card, 'emparejada')) if (m[2]) { mod(src, +m[2], +m[3], src.name); mod(pareja, +m[2], +m[3], src.name); }
  }
  for (const x of S.hastaFin || []) { const q = todos.find(y => y.id === x.id); if (q && (x.dp || x.dt)) mod(q, x.dp || 0, x.dt || 0, x.fuente + ' (hasta el fin del turno)'); }
  for (const q of todos) {
    const ct = contadoresDe(q), mas = ct['+1/+1'] || 0, menos = ct['-1/-1'] || 0;
    if (mas || menos) mod(q, mas - menos, mas - menos, 'contadores');
  }
  return M;
}
/** «elves» → elf, «allies» → ally, «goblins» → goblin: las formas en que puede estar en la línea de tipo. */
const singulares = w => [w, w.replace(/s$/, ''), w.replace(/ves$/, 'f'), w.replace(/ies$/, 'y'), w === 'mice' ? 'mouse' : w];
/** ¿Cumple la palabra del filtro («colorless», «Eldrazi», «creatures»…) con estas características? */
function descriptorEn(C, q, word) {
  const w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  if (!w || ['spell', 'spells', 'a', 'an', 'another', 'other', 'permanent', 'permanents'].includes(w)) return true;
  if (w === 'colorless') return !C.colores;
  if (w === 'colored') return !!C.colores;
  if (w === 'multicolored') return C.colores.length > 1;
  if (w === 'monocolored') return C.colores.length === 1;
  if (COLORES_W[w]) return C.colores.includes(COLORES_W[w]);
  if (w.startsWith('non')) return !descriptorEn(C, q, w.slice(3));
  if (w === 'token' || w === 'tokens') return !!q.token;
  if (w === 'historic') return /legendary|artifact|saga/.test(C.tipos);
  const palabras = C.tipos.split(/[\s—-]+/);
  return singulares(w).some(x => palabras.includes(x));
}

/* ---------- lo que usa el resto del motor ---------- */
/** Características de un permanente ahora. Si ya no está en la mesa, las impresas con sus contadores. */
function caracteristicas(q) {
  if (!q) return baseDe({});
  const firma = firmaMesa();
  if (CAR_CACHE.firma !== firma) CAR_CACHE = { firma, mapa: calcularMesa() };
  if (CAR_CACHE.mapa.has(q.id)) return CAR_CACHE.mapa.get(q.id);
  const C = baseDe(q);   // ya salió del campo: su última información conocida, sin los efectos de otras cartas
  if (C.tipos.includes('creature')) {
    const ct = contadoresDe(q), d = (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0);
    C.p = numPT(q.card && q.card.p); C.t = numPT(q.card && q.card.t);
    if (C.p != null) C.p += d; if (C.t != null) C.t += d;
  }
  return C;
}
const poderDe = q => caracteristicas(q).p;
const resistenciaDe = q => caracteristicas(q).t;
/** ¿Es del tipo o del filtro («creature», «colorless», «Eldrazi»…) ahora? */
const descriptorVivo = (q, w) => descriptorEn(caracteristicas(q), q, w);
const tipoVivo = (q, t) => descriptorVivo(q, t);
/** ¿Tiene la palabra clave ahora («haste», «flying», «protection»…)? */
const tieneClave = (q, kw) => caracteristicas(q).claves.has(String(kw).toLowerCase());
/* ---------- protección (CR 702.16): «protection from instants», de colores, de tipos o de todo ---------- */
/** «instants and from red» → ['instants', 'red']. */
const partirCalidades = v => String(v).split(/\s*,?\s*and from\s+/i).map(s => s.trim().toLowerCase()).filter(Boolean);
const calidadesProteccion = q => (caracteristicas(q).claves.get('protection') || []).flatMap(v => (v === true ? [] : partirCalidades(v)));
const CALIDAD_ES = { instants: 'instantáneos', instant: 'instantáneos', sorceries: 'conjuros', sorcery: 'conjuros', creatures: 'criaturas', creature: 'criaturas',
  artifacts: 'artefactos', artifact: 'artefactos', enchantments: 'encantamientos', enchantment: 'encantamientos', planeswalkers: 'planeswalkers', lands: 'tierras',
  everything: 'todo', white: 'blanco', blue: 'azul', black: 'negro', red: 'rojo', green: 'verde', multicolored: 'multicolor', monocolored: 'monocolor', colorless: 'incoloro' };
const calidadES = v => partirCalidades(v).map(w => CALIDAD_ES[w] || w).join(' y ');
const RE_CALIDAD_CONOCIDA = /^(everything|white|blue|black|red|green|multicolored|monocolored|colorless|artifacts?|creatures?|enchantments?|instants?|sorcery|sorceries|planeswalkers?|lands?)$/;
/** ¿Playmat entiende todas las cualidades de esta protección? */
const proteccionConocida = texto => { const m = String(texto).match(/protection from (.+)$/i); return !!m && partirCalidades(m[1].replace(/\.$/, '')).every(w => RE_CALIDAD_CONOCIDA.test(w)); };
const proteccionDudosa = q => calidadesProteccion(q).some(w => !RE_CALIDAD_CONOCIDA.test(w));
/** ¿La protección de q la cubre de esta fuente (una carta, un hechizo de la pila o un permanente)? La cualidad, o null. */
function protegidaDe(q, fuente) {
  if (!q || !fuente) return null;
  const qs = calidadesProteccion(q);
  if (!qs.length) return null;
  const enMesa = fuente.id != null && fuente.ctrl && typeof buscarPerm === 'function' ? buscarPerm(fuente.id) : null;
  const card = fuente.card || fuente;
  const Cf = enMesa ? caracteristicas(enMesa) : baseDe({ card }), obj = enMesa || { card };
  for (const w of qs) {
    if (w === 'everything') return w;   // CR 702.16j
    if (!RE_CALIDAD_CONOCIDA.test(w)) continue;
    if (descriptorEn(Cf, obj, w === 'sorceries' ? 'sorcery' : w.replace(/s$/, ''))) return w;
  }
  return null;
}
/** La fuente de un objeto de la pila: el permanente de una habilidad o la carta del hechizo. */
const fuenteDe = o => (o && o.kind !== 'spell' && o.srcPerm != null && typeof buscarPerm === 'function' && buscarPerm(o.srcPerm)) || (o && o.card) || null;
/** Quién le da una palabra clave («Lightning Greaves»), o «su texto» si la tiene impresa. */
function origenClave(q, kw) {
  const es = CLAVE_ES[String(kw).toLowerCase()] || kw;
  const o = caracteristicas(q).origen.find(x => x.texto.startsWith(es));
  return o ? o.fuente : 'su texto';
}
/** Poder/resistencia de ahora en texto, o null si no es criatura o no se sabe. */
function ptVivo(q) {
  const C = caracteristicas(q);
  return C.p != null && C.t != null ? `${C.p}/${C.t}` : null;
}
/** ¿Cambió respecto de lo impreso? */
const ptCambiado = q => { const v = ptVivo(q); return !!v && v !== `${q.card && q.card.p}/${q.card && q.card.t}`; };
/** Habilidades activadas de un permanente: las suyas (si no las perdió) y las que le dan otras cartas. */
function habilidadesDePerm(q) {
  const C = caracteristicas(q);
  const propias = C.anula ? [] : habilidadesActivadas(q.card).filter(h => !/\bthis card from your (?:graveyard|hand)\b|\bdiscard this card\b/i.test(h.texto));   // esas funcionan solo desde el cementerio o la mano (CR 113.6)
  const dadas = C.concedidas.flatMap(t => habilidadesActivadas(cartaDeTexto(t)).map(h => ({ ...h, dada: true })));
  return [...propias, ...dadas];
}
/** Para la hoja de la carta: «Ahora 15/14 (impresa 3/2): +2/+2 de Forsaken Monument… · Gana: arrolladora (Garruk's Uprising)…». */
function textoCaracteristicas(q) {
  const C = caracteristicas(q);
  if (!C.origen.length) return '';
  const partes = [], pt = C.origen.filter(o => /^[+-]\d/.test(o.texto)), resto = C.origen.filter(o => !/^[+-]\d/.test(o.texto));
  if (pt.length && ptVivo(q)) partes.push(`Ahora ${ptVivo(q)}${ptCambiado(q) ? ` (impresa ${q.card.p}/${q.card.t})` : ''}: ${pt.map(o => `${o.texto} ${o.fuente === 'contadores' ? 'por contadores' : 'de ' + o.fuente}`).join(', ')}`);
  const cambio = resto.filter(o => /^es una tierra/.test(o.texto)), gana = resto.filter(o => !/^es una tierra/.test(o.texto));
  cambio.forEach(o => partes.push(`Por ${o.fuente}: ${o.texto}`));
  if (gana.length) {
    const porTexto = new Map();
    for (const o of gana) { const t = /^«\{T\}: Add/.test(o.texto) ? 'girar para maná' : o.texto; porTexto.set(t, [...(porTexto.get(t) || []), o.fuente]); }
    const porFuente = new Map();   // mismas fuentes juntas: «arrolladora, prisa (Hideous Taskmaster, hasta el fin del turno)»
    for (const [t, f] of porTexto) { const k = [...new Set(f)].join('; '); porFuente.set(k, [...(porFuente.get(k) || []), t]); }
    partes.push(`Gana: ${[...porFuente].map(([f, ts]) => `${ts.join(', ')} (${f})`).join(', ')}`);
  }
  return partes.join(' · ');
}

/* ---------- auras y equipos (CR 303.4, 301.5) ---------- */
const esAura = q => !!q && /\baura\b/i.test(fullTypes(q.card));
const esEquipo = q => !!q && /\bequipment\b/i.test(fullTypes(q.card));
/** «Enchant creature, land, or planeswalker» → ['creature', 'land', 'planeswalker']. */
definirCampo('encanta', (card, x) => { const m = buscarEnFicha(x, /^enchant\s+(.+?)\.?$/i); return m ? m[1].split(/,\s*(?:or\s+)?|\s+or\s+/).map(s => s.trim().toLowerCase()).filter(Boolean) : []; });
const encantaA = q => fichaDe(q.card).encanta;
/** ¿Se puede unir a ese permanente? Devuelve el hallazgo de error, o null si sí. */
function faltaParaUnir(a, t) {
  if (!a || !t) return F('err', 'Ese permanente ya no está en el campo', '608.2b');
  if (a === t) return F('err', `${a.name} no se puede unir a sí mismo`, '301.5c');
  if (esAura(a)) {
    const tipos = encantaA(a);
    if (tipos.length && !tipos.some(x => descriptorVivo(t, x))) return F('err', `${a.name} solo encanta ${tipos.join(', ')}: ${t.name} no sirve`, '303.4a');
    return null;
  }
  if (esEquipo(a)) {
    if (!tipoVivo(t, 'creature')) return F('err', `${a.name} solo se puede equipar a una criatura`, '301.5a');
    if (t.ctrl !== a.ctrl) return F('err', `Solo se equipa a una criatura que controlas`, '702.6a');
    return null;
  }
  return F('err', `${a.name} no es un aura ni un equipo`, '301.5');
}
/** Une un aura o un equipo a un permanente (ajuste de la mesa o al resolverse). */
function unirA(aId, tId, { manual = false } = {}) {
  const a = buscarPerm(aId), t = buscarPerm(tId);
  const falta = faltaParaUnir(a, t);
  if (falta) return push(`Unir ${a ? a.name : ''}`, 'err', [falta]);
  a.adj = t.id;
  return push(`${a.name} queda unida a ${t.name}`, 'ok', [F('ok', `${a.name} ${esAura(a) ? 'encanta' : 'equipa'} a ${t.name}`, esAura(a) ? '303.4' : '301.5',
    manual ? 'Ajuste de la mesa: no usa la pila ni paga costes.' : '')]);
}
/** Coste de «Equip {N}» de un equipo, o null. */
definirCampo('equipar', (card, x) => { const m = buscarEnFicha(x, /^equip\s*((?:\{[^}]+\})+)/i); return m ? m[1] : null; });
const costeEquipar = q => fichaDe(q.card).equipar;
/** Activa «Equipar»: velocidad de conjuro, a una criatura tuya; usa la pila (CR 702.6a). */
function equipar(p, eqId, tId) {
  const a = buscarPerm(eqId), t = buscarPerm(tId);
  const coste = a && costeEquipar(a);
  if (!coste) return push('Equipar', 'err', [F('err', 'Este permanente no tiene «Equip»', '702.6a')]);
  const f = [...sorceryWindow(p, 'Equipar')];
  const falta = faltaParaUnir(a, t);
  if (falta) f.push(falta);
  const manto = a && t && noSePuedeApuntar(t, p, a);   // gramatica.js: equipar apunta (CR 702.6a)
  if (manto) f.push(F('err', `${t.name} ${manto}: no puede ser objetivo de equipar`, /manto/.test(manto) ? '702.18a' : '702.16b', 'Para mover un equipo que da manto, primero quítalo de ahí equipando a otra criatura.'));
  if (f.some(x => x.lvl === 'err')) return push(`${a.name}: equipar`, 'err', f);
  const h = { coste, efecto: 'Attach to target creature you control.', tipo: 'normal', texto: `Equip ${coste}`, gira: false, objetivoId: t.id };
  const e = activarHabilidad(p, a.id, h);
  if (e.lvl !== 'err') e.findings.push(F('ok', 'Equipar solo se activa cuando podrías lanzar un conjuro, y apunta a una criatura que controlas', '702.6a'));
  return e;
}
const RE_EQUIPAR = /^attach to target creature you control\.?$/i;
registrarFrase({ id: 'equipar', re: RE_EQUIPAR, en: ['ability'], hacer: o => resolverEquipar(o) });
/** Al resolverse «Equipar»: se une si la criatura sigue siendo un objetivo legal. */
function resolverEquipar(o) {
  const a = buscarPerm(o.srcPerm), t = buscarPerm(o.objetivoId);
  if (!a) return [F('note', 'El equipo ya no está en el campo: la habilidad no hace nada', '608.2b')];
  const falta = faltaParaUnir(a, t);
  if (falta) return [F('note', `El objetivo ya no es legal: no se equipa (${falta.msg})`, '608.2b')];
  a.adj = t.id;
  return [F('ok', `${a.name} queda equipada a ${t.name}`, '702.6a')];
}
/** Al salir del campo un permanente: sus auras van al cementerio y sus equipos quedan sueltos (CR 704.5m, 704.5n). */
function soltarAdjuntos(q, e) {
  for (const a of [...S.bf.you, ...S.bf.opp].filter(x => x.adj === q.id)) {
    if (esAura(a)) {
      e.findings.push(F('ok', `${a.name} ya no encanta nada: va al cementerio`, '704.5m'));
      e.destacar = true;   // el resumen muestra lo que pasó primero
      moverPermanente(a.id, 'gy');
    } else { a.adj = null; e.findings.push(F('ok', `${a.name} queda suelta en el campo`, '704.5n')); }
  }
}
